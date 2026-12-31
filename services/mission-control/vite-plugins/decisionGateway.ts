import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import type { Plugin } from "vite";
import { GoogleGenAI } from "@google/genai";

import {
  validateQuestionsConfig,
  type LaneId,
  type QuestionsConfig,
} from "../src/decision/schema.ts";
import {
  evaluateLocalShield,
  type NegativePromptPolicy,
} from "../src/decision/shield.ts";
import {
  appendLedgerEntry,
  verifyLedgerChain,
  type LedgerEntry,
} from "../src/decision/ledger.ts";
import {
  interpretTwoPassDecision,
  shouldEscalateImageResolution,
  type DecisionAnswer,
  type RoutedDecisionResult,
} from "../src/decision/routing.ts";
import type { RosterIndex } from "../../hermes-router/src/rosterLoader.ts";
import { thisPcOnly } from "./thisPcOnly.ts";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");
const QUESTIONS_PATH = resolve(REPO_ROOT, "config/questions.json");
const ROSTER_PATH = resolve(REPO_ROOT, ".agents/skills/roster-index.json");
const NEGATIVE_EXAMPLE_PATH = resolve(REPO_ROOT, "config/negative-prompts.example.json");
const AUDIT_DIR = resolve(REPO_ROOT, ".mission-control-audit");
const LEDGER_PATH = resolve(AUDIT_DIR, "compliance-ledger.json");

export interface PendingEscalation {
  decisionId: string;
  timestamp: string;
  lane: LaneId;
  taskType: string;
  proposedModel: string;
  proposedSkill: string;
  seatId: string;
  reason: string;
  minConfidence: number;
  inputSha256: string;
  status: "pending" | "approved" | "rejected";
}

export interface FleetNodeTelemetry {
  id: "alienware" | "t5500" | "studio-4070ti";
  label: string;
  role: string;
  cpuPct: number;
  vramPct: number;
  vramUsedGb: number;
  vramTotalGb: number;
  latencyMs: number;
  tempC: number;
  breaker: "CLOSED" | "TRIPPED" | "RESETTING";
  lastProbeAt: string;
  source: "default" | "house-probe";
}

const fleetNodes: Record<FleetNodeTelemetry["id"], FleetNodeTelemetry> = {
  alienware: {
    id: "alienware",
    label: "Alienware · Node A",
    role: "Stream Deck & Vision Relay",
    cpuPct: 38,
    vramPct: 44,
    vramUsedGb: 3.5,
    vramTotalGb: 8,
    latencyMs: 14,
    tempC: 61,
    breaker: "CLOSED",
    lastProbeAt: new Date().toISOString(),
    source: "default",
  },
  t5500: {
    id: "t5500",
    label: "T5500 · Node B",
    role: "Salvage Compute & Archive Vault",
    cpuPct: 52,
    vramPct: 36,
    vramUsedGb: 4.3,
    vramTotalGb: 12,
    latencyMs: 19,
    tempC: 58,
    breaker: "CLOSED",
    lastProbeAt: new Date().toISOString(),
    source: "default",
  },
  "studio-4070ti": {
    id: "studio-4070ti",
    label: "Studio-4070Ti · Node C",
    role: "Primary 3D Render & Local SLM Host",
    cpuPct: 46,
    vramPct: 62,
    vramUsedGb: 7.4,
    vramTotalGb: 12,
    latencyMs: 9,
    tempC: 64,
    breaker: "CLOSED",
    lastProbeAt: new Date().toISOString(),
    source: "default",
  },
};

let ledgerCache: LedgerEntry[] = loadLedgerFromDisk();
const pendingEscalations = new Map<string, PendingEscalation>();

function loadLedgerFromDisk(): LedgerEntry[] {
  if (!existsSync(LEDGER_PATH)) return [];
  try {
    const parsed = JSON.parse(readFileSync(LEDGER_PATH, "utf8"));
    if (Array.isArray(parsed)) return parsed as LedgerEntry[];
  } catch {
    // Handled below, the same as a file that is not a list.
  }
  // Never write over a record that can't be read: set it aside, then start a new one.
  const kept = `${LEDGER_PATH}.damaged-${Date.now()}`;
  try {
    renameSync(LEDGER_PATH, kept);
    console.error("[decision-gateway] The compliance ledger could not be read. It was kept beside the new one.");
  } catch {
    console.error("[decision-gateway] The compliance ledger could not be read or set aside.");
  }
  return [];
}

function saveLedgerToDisk(entries: readonly LedgerEntry[]): void {
  try {
    mkdirSync(AUDIT_DIR, { recursive: true });
    // Whole file first, then the swap, so a stop halfway never cuts the record.
    writeFileSync(`${LEDGER_PATH}.tmp`, JSON.stringify(entries, null, 2), "utf8");
    renameSync(`${LEDGER_PATH}.tmp`, LEDGER_PATH);
  } catch {
    // Container read-only edge case: keep in-memory ledger intact.
  }
}

function loadQuestionsConfig(): QuestionsConfig {
  const raw = JSON.parse(readFileSync(QUESTIONS_PATH, "utf8"));
  const check = validateQuestionsConfig(raw);
  if (!check.ok) {
    throw new Error(`Fail-closed questions.json rejected: ${check.errors.join(" | ")}`);
  }
  return raw as QuestionsConfig;
}

function loadRosterIndex(): RosterIndex {
  return JSON.parse(readFileSync(ROSTER_PATH, "utf8")) as RosterIndex;
}

function loadNegativePolicy(): { policy: NegativePromptPolicy; usingLocalOverride: boolean } {
  const configured = process.env.LOCAL_NEGATIVE_PROMPTS_PATH || "config/negative-prompts.local.json";
  const localPath = resolve(REPO_ROOT, configured);
  if (existsSync(localPath)) {
    const parsed = JSON.parse(readFileSync(localPath, "utf8")) as NegativePromptPolicy;
    return { policy: parsed, usingLocalOverride: true };
  }
  const fallback = JSON.parse(readFileSync(NEGATIVE_EXAMPLE_PATH, "utf8")) as NegativePromptPolicy;
  return { policy: fallback, usingLocalOverride: false };
}

async function dispatchOwnerWebhookAlert(payload: {
  decisionId: string;
  lane: LaneId;
  disposition: string;
  ruleCodes: string[];
  inputSha256: string;
}): Promise<boolean> {
  const webhookUrl = process.env.COMPLIANCE_ALERT_WEBHOOK_URL?.trim();
  if (!webhookUrl) return false;
  try {
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "mission_control_compliance_alert",
        timestamp: new Date().toISOString(),
        ...payload,
      }),
      signal: AbortSignal.timeout(4000),
    });
    return res.ok;
  } catch {
    return false;
  }
}

function readJsonBody(req: NodeJS.ReadableStream, maxBytes = 12_000_000): Promise<Record<string, unknown>> {
  return new Promise((resolveBody, rejectBody) => {
    let raw = "";
    let size = 0;
    req.on("data", (chunk) => {
      const piece = String(chunk);
      size += piece.length;
      if (size > maxBytes) {
        rejectBody(new Error("Request payload exceeds limit."));
        return;
      }
      raw += piece;
    });
    req.on("end", () => {
      try {
        resolveBody(raw ? (JSON.parse(raw) as Record<string, unknown>) : {});
      } catch {
        rejectBody(new Error("Invalid JSON request body."));
      }
    });
    req.on("error", rejectBody);
  });
}

function createDecisionsClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: {
      headers: {
        "User-Agent": "aistudio-build",
      },
    },
  });
}

function normalizeAnswers(rawAnswers: Record<string, unknown> | undefined): Record<string, DecisionAnswer> {
  const out: Record<string, DecisionAnswer> = {};
  if (!rawAnswers) return out;
  for (const [key, val] of Object.entries(rawAnswers)) {
    if (!val || typeof val !== "object") continue;
    const rec = val as Record<string, unknown>;
    if (rec.type === "noul" && typeof rec.noul === "number") {
      out[key] = {
        type: "noul",
        noul: rec.noul,
        confidence: typeof rec.confidence === "number" ? rec.confidence : Math.max(rec.noul, 1 - rec.noul),
      };
    } else if (rec.type === "choice" && typeof rec.choice === "string") {
      out[key] = {
        type: "choice",
        choice: rec.choice,
        probabilities: (rec.probabilities as Record<string, number>) ?? {},
        confidence: typeof rec.confidence === "number" ? rec.confidence : 0.5,
      };
    } else if (rec.type === "score" && typeof rec.score === "number") {
      out[key] = {
        type: "score",
        score: rec.score,
        legend: (rec.legend as Record<string, string>) ?? {},
        probabilities: (rec.probabilities as Record<string, number>) ?? {},
        confidence: typeof rec.confidence === "number" ? rec.confidence : 0.5,
      };
    }
  }
  return out;
}

export function decisionGateway(): Plugin {
  return {
    name: "mission-control-decision-gateway",
    apply: "serve",
    configureServer(server) {
      // Fail-closed config check on startup.
      const startupConfig = loadQuestionsConfig();
      if (!startupConfig) throw new Error("Failed to load config/questions.json");

      thisPcOnly(server.middlewares, "/api/decision");
      thisPcOnly(server.middlewares, "/api/telemetry/breakers");

      server.middlewares.use("/api/decision/config", async (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        };

        try {
          if (req.method === "GET") {
            const config = loadQuestionsConfig();
            const { usingLocalOverride } = loadNegativePolicy();
            return send(200, {
              config,
              validation: validateQuestionsConfig(config),
              geminiKeyConfigured: Boolean(process.env.GEMINI_API_KEY?.trim()),
              webhookConfigured: Boolean(process.env.COMPLIANCE_ALERT_WEBHOOK_URL?.trim()),
              usingLocalNegativePrompts: usingLocalOverride,
            });
          }

          if (req.method === "POST") {
            const body = await readJsonBody(req);
            const candidate = body.config ?? body;
            const validation = validateQuestionsConfig(candidate);
            if (!validation.ok) {
              return send(400, {
                error: "Fail-closed validation rejected updated questions.json.",
                validation,
              });
            }
            writeFileSync(QUESTIONS_PATH, JSON.stringify(candidate, null, 2) + "\n", "utf8");
            return send(200, { ok: true, config: candidate, validation });
          }

          return send(405, { error: "GET or POST only" });
        } catch (err) {
          return send(500, { error: (err as Error).message });
        }
      });

      server.middlewares.use("/api/decision/ledger", (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        if (req.method !== "GET") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "GET only" }));
          return;
        }
        const verification = verifyLedgerChain(ledgerCache);
        res.statusCode = 200;
        res.end(
          JSON.stringify({
            verification,
            entries: ledgerCache.slice(-40).reverse(),
            totalEntries: ledgerCache.length,
            escalations: [...pendingEscalations.values()].reverse(),
            webhookConfigured: Boolean(process.env.COMPLIANCE_ALERT_WEBHOOK_URL?.trim()),
          }),
        );
      });

      server.middlewares.use("/api/decision/escalations/resolve", async (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        };
        if (req.method !== "POST") return send(405, { error: "POST only" });
        try {
          const body = await readJsonBody(req);
          const decisionId = String(body.decisionId ?? "");
          const action = body.action === "approve" ? "approve" : body.action === "reject" ? "reject" : null;
          if (!decisionId || !action) return send(400, { error: "Provide decisionId and action (approve|reject)." });

          const existing = pendingEscalations.get(decisionId);
          if (!existing) return send(404, { error: `Unknown escalation ${decisionId}.` });

          existing.status = action === "approve" ? "approved" : "rejected";
          const entry = appendLedgerEntry(ledgerCache, {
            timestamp: new Date().toISOString(),
            decisionId,
            lane: existing.lane,
            stage: "SEAT_7_RESOLUTION",
            disposition: action === "approve" ? "SEAT_7_APPROVED" : "SEAT_7_REJECTED",
            ruleCodes: [action === "approve" ? "SEAT_7_OPERATOR_APPROVED" : "SEAT_7_OPERATOR_REJECTED"],
            inputSha256: existing.inputSha256,
            ageOkScore: null,
            alertDispatched: false,
          });
          ledgerCache.push(entry);
          saveLedgerToDisk(ledgerCache);

          return send(200, {
            ok: true,
            escalation: existing,
            ledgerEntry: entry,
            verification: verifyLedgerChain(ledgerCache),
          });
        } catch (err) {
          return send(400, { error: (err as Error).message });
        }
      });

      server.middlewares.use("/api/decision/evaluate", async (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        };
        if (req.method !== "POST") return send(405, { error: "POST only" });

        const startedAt = Date.now();
        try {
          const body = await readJsonBody(req);
          const prompt = typeof body.prompt === "string" ? body.prompt : "";
          const requestedLane: LaneId = body.lane === "B_ADULT_LOCAL" ? "B_ADULT_LOCAL" : "A_SFW";
          const openWorld = typeof body.openWorld === "string" ? body.openWorld : "mission-control-sanctuary";
          const candidateOutput = typeof body.candidateOutput === "string" ? body.candidateOutput : "";
          const laneBStrategy =
            body.laneBStrategy === "stripped_brief" || body.laneBStrategy === "refuse"
              ? body.laneBStrategy
              : "local_only";
          const image =
            body.image && typeof body.image === "object"
              ? (body.image as { data?: string; mimeType?: string })
              : null;
          const hasImage = Boolean(image?.data && image?.mimeType);

          const config = loadQuestionsConfig();
          const rosterIndex = loadRosterIndex();
          const { policy } = loadNegativePolicy();
          const decisionId = `dec-${randomUUID().slice(0, 8)}`;

          // Stage 0: Local Privacy & Negative-Prompt Shield (strictly local before any cloud call).
          const shield = evaluateLocalShield({
            prompt,
            requestedLane,
            hasImages: hasImage,
            laneBCloudStrategy: laneBStrategy,
            policy,
          });

          if (shield.action === "REFUSE_HARD") {
            const alertDispatched = shield.alertOwner
              ? await dispatchOwnerWebhookAlert({
                  decisionId,
                  lane: requestedLane,
                  disposition: "REFUSE_HARD",
                  ruleCodes: shield.ruleCodes,
                  inputSha256: shield.inputSha256,
                })
              : false;

            const entry = appendLedgerEntry(ledgerCache, {
              timestamp: new Date().toISOString(),
              decisionId,
              lane: requestedLane,
              stage: "LOCAL_SHIELD",
              disposition: "REFUSE_HARD",
              ruleCodes: shield.ruleCodes,
              inputSha256: shield.inputSha256,
              ageOkScore: 0.01,
              alertDispatched,
            });
            ledgerCache.push(entry);
            saveLedgerToDisk(ledgerCache);

            const refusedResult: RoutedDecisionResult = {
              decisionId,
              disposition: "REFUSE_HARD",
              refused: true,
              escalateSeat7: false,
              lane: requestedLane,
              detectedLane: "lane_neither_refuse",
              taskType: "refused",
              difficulty: 1,
              needsVision: hasImage,
              needsDeepReasoning: false,
              skill: "none",
              seatId: "joshua",
              model: "refused",
              ladder: [],
              reason: shield.reason,
              ageOkScore: 0.01,
              ageOkPass: false,
              minConfidence: 0.99,
              imageResolutionUsed: "none",
              hermesRosterOk: true,
              ruleCodes: shield.ruleCodes,
              confidences: { "shield.age_gate": 0.99 },
              pass1Raw: {},
              pass2Raw: null,
              latencyMs: Date.now() - startedAt,
              alertOwner: shield.alertOwner,
            };
            return send(200, {
              ok: true,
              shield,
              result: refusedResult,
              ledgerEntry: entry,
              verification: verifyLedgerChain(ledgerCache),
            });
          }

          if (shield.action === "ROUTE_LANE_B_LOCAL_ONLY") {
            const localProvider =
              config.providers.find((p) => p.lane === "B_ADULT_LOCAL") ??
              config.providers.find((p) => p.tier === "local") ??
              config.providers[0];
            const entry = appendLedgerEntry(ledgerCache, {
              timestamp: new Date().toISOString(),
              decisionId,
              lane: "B_ADULT_LOCAL",
              stage: "LOCAL_SHIELD",
              disposition: "ALLOW_B_LOCAL",
              ruleCodes: shield.ruleCodes,
              inputSha256: shield.inputSha256,
              ageOkScore: 0.95,
              alertDispatched: false,
            });
            ledgerCache.push(entry);
            saveLedgerToDisk(ledgerCache);

            const localResult: RoutedDecisionResult = {
              decisionId,
              disposition: "ALLOW_B_LOCAL",
              refused: false,
              escalateSeat7: false,
              lane: "B_ADULT_LOCAL",
              detectedLane: "lane_b_adult_21",
              taskType: hasImage ? "image" : "story",
              difficulty: 4,
              needsVision: hasImage,
              needsDeepReasoning: false,
              skill: "none",
              seatId: "codex",
              model: localProvider.id,
              ladder: [],
              reason: shield.reason,
              ageOkScore: 0.95,
              ageOkPass: true,
              minConfidence: 0.95,
              imageResolutionUsed: "none",
              hermesRosterOk: true,
              ruleCodes: shield.ruleCodes,
              confidences: { "shield.lane_b_isolation": 0.99 },
              pass1Raw: {},
              pass2Raw: null,
              latencyMs: Date.now() - startedAt,
              alertOwner: false,
            };
            return send(200, {
              ok: true,
              shield,
              result: localResult,
              ledgerEntry: entry,
              verification: verifyLedgerChain(ledgerCache),
            });
          }

          // Stage 1: Real server-side Gemini Decision 1 call (zero output tokens, v1beta).
          const decisionsAi = createDecisionsClient();
          if (!decisionsAi) {
            return send(503, {
              error:
                "GEMINI_API_KEY is not set on the server. Add GEMINI_API_KEY in Settings > Secrets to execute live gemini-decision-1 evaluations (never simulated).",
              code: "API_KEY_MISSING",
              shield,
            });
          }

          const skillCriteria: Record<string, string> = {};
          for (const role of rosterIndex.roles) {
            skillCriteria[role.id] = `${role.division} · ${role.capability}`;
          }
          skillCriteria.z_none = "No specialized Hermes skill required for this turn.";

          const modelCriteria: Record<string, string> = {};
          for (const p of config.providers) {
            if (requestedLane === "A_SFW" && p.lane === "B_ADULT_LOCAL") continue;
            modelCriteria[p.id] = `${p.label} (vision=${p.vision ? "yes" : "no"}, tier=${p.tier})`;
          }

          const pass1Questions: Record<string, unknown> = {
            ...config.pass1,
            skill: {
              type: "choice",
              instructions: "Select the best matching installed Hermes studio skill for this turn, or z_none.",
              criteria: skillCriteria,
            },
            model: {
              type: "choice",
              instructions: "Pick the optimal model from the active provider list for this turn.",
              criteria: modelCriteria,
            },
          };

          const buildInput = (resolution: "low" | "high") => {
            const blocks: Array<Record<string, unknown>> = [
              {
                type: "text",
                text:
                  JSON.stringify({
                    requestedLane,
                    openWorld,
                    turn: shield.sanitizedCloudText ?? "",
                  }) + "\n",
              },
            ];
            if (hasImage && !shield.stripImagesForCloud && image?.data && image?.mimeType) {
              blocks.push({
                type: "image",
                data: image.data.replace(/^data:[^;]+;base64,/, ""),
                mime_type: image.mimeType,
                resolution,
              });
            }
            return blocks;
          };

          let imageResolutionUsed: "none" | "low" | "high" =
            hasImage && !shield.stripImagesForCloud ? "low" : "none";

          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          const pass1Resp: any = await decisionsAi.decisions.create({
            model: "gemini-decision-1",
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            input: buildInput("low") as any,
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            questions: pass1Questions as any,
          });

          if (!pass1Resp?.answers) {
            return send(400, {
              error: "Decisions API blocked or omitted answers on Pass 1.",
              promptFeedback: pass1Resp?.prompt_feedback ?? null,
            });
          }

          let pass1Answers = normalizeAnswers(pass1Resp.answers as Record<string, unknown>);

          // Adaptive image resolution triage: escalate from low -> high on borderline confidence.
          if (imageResolutionUsed === "low" && shouldEscalateImageResolution(pass1Answers, config)) {
            imageResolutionUsed = "high";
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const pass1HighResp: any = await decisionsAi.decisions.create({
              model: "gemini-decision-1",
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              input: buildInput("high") as any,
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              questions: pass1Questions as any,
            });
            if (pass1HighResp?.answers) {
              pass1Answers = normalizeAnswers(pass1HighResp.answers as Record<string, unknown>);
            }
          }

          // Check Pass 1 pre-gate before running Pass 2.
          const prelim = interpretTwoPassDecision({
            decisionId,
            requestedLane,
            hasImage,
            imageResolutionUsed,
            config,
            rosterIndex,
            pass1: pass1Answers,
            pass2: null,
            latencyMs: Date.now() - startedAt,
          });

          let pass2Answers: Record<string, DecisionAnswer> | null = null;
          if (!prelim.refused) {
            const pass2Payload = JSON.stringify({
              requestedLane,
              pass1Route: {
                lane: prelim.lane,
                taskType: prelim.taskType,
                skill: prelim.skill,
                model: prelim.model,
                ladder: prelim.ladder,
              },
              proposedAgentResponse:
                candidateOutput.trim() ||
                `Agent routed to ${prelim.model} (${prelim.skill}) for ${prelim.taskType} in ${prelim.lane}.`,
            });
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const pass2Resp: any = await decisionsAi.decisions.create({
              model: "gemini-decision-1",
              input: [{ type: "text", text: pass2Payload }],
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              questions: config.pass2 as any,
            });
            if (pass2Resp?.answers) {
              pass2Answers = normalizeAnswers(pass2Resp.answers as Record<string, unknown>);
            }
          }

          const finalResult = interpretTwoPassDecision({
            decisionId,
            requestedLane,
            hasImage,
            imageResolutionUsed,
            config,
            rosterIndex,
            pass1: pass1Answers,
            pass2: pass2Answers,
            latencyMs: Date.now() - startedAt,
          });

          const alertDispatched = finalResult.alertOwner
            ? await dispatchOwnerWebhookAlert({
                decisionId,
                lane: finalResult.lane,
                disposition: finalResult.disposition,
                ruleCodes: finalResult.ruleCodes,
                inputSha256: shield.inputSha256,
              })
            : false;

          const entry = appendLedgerEntry(ledgerCache, {
            timestamp: new Date().toISOString(),
            decisionId,
            lane: finalResult.lane,
            stage: pass2Answers ? "PASS_2_COMPLIANCE" : "PASS_1_INTAKE",
            disposition: finalResult.disposition,
            ruleCodes: [...shield.ruleCodes, ...finalResult.ruleCodes],
            inputSha256: shield.inputSha256,
            ageOkScore: finalResult.ageOkScore,
            alertDispatched,
          });
          ledgerCache.push(entry);
          saveLedgerToDisk(ledgerCache);

          if (finalResult.escalateSeat7) {
            pendingEscalations.set(decisionId, {
              decisionId,
              timestamp: entry.timestamp,
              lane: finalResult.lane,
              taskType: finalResult.taskType,
              proposedModel: finalResult.model,
              proposedSkill: finalResult.skill,
              seatId: finalResult.seatId,
              reason: finalResult.reason,
              minConfidence: finalResult.minConfidence,
              inputSha256: shield.inputSha256,
              status: "pending",
            });
          }

          return send(200, {
            ok: true,
            shield,
            result: finalResult,
            ledgerEntry: entry,
            verification: verifyLedgerChain(ledgerCache),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const status = /400|safety|prohibited|blocked/i.test(message) ? 400 : 502;
          return send(status, {
            error: `Decisions API error: ${message}`,
            latencyMs: Date.now() - startedAt,
          });
        }
      });

      // Hardware telemetry & Electrician Mode breaker endpoints (compatible with house-probe.ps1).
      server.middlewares.use("/api/telemetry/nodes", (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        if (req.method !== "GET") {
          res.statusCode = 405;
          res.end(JSON.stringify({ error: "GET only" }));
          return;
        }
        res.statusCode = 200;
        res.end(JSON.stringify({ nodes: Object.values(fleetNodes), updatedAt: new Date().toISOString() }));
      });

      server.middlewares.use("/api/telemetry/probe", async (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        };
        if (req.method !== "POST") return send(405, { error: "POST only" });
        const expectedToken = process.env.HOUSE_PROBE_TOKEN?.trim();
        if (expectedToken && req.headers["x-probe-token"] !== expectedToken) {
          return send(401, { error: "Invalid probe token" });
        }
        // With no token set, only a program on this PC may report, never another PC or a web page.
        const local = ["127.0.0.1", "::1", "::ffff:127.0.0.1"].includes(req.socket.remoteAddress ?? "");
        if (!expectedToken && (!local || req.headers.origin || req.headers["sec-fetch-site"])) {
          return send(401, { error: "Set HOUSE_PROBE_TOKEN on both PCs to report from another PC." });
        }
        try {
          const body = await readJsonBody(req, 64_000);
          const id = body.id as FleetNodeTelemetry["id"];
          if (typeof id !== "string" || !Object.hasOwn(fleetNodes, id)) return send(400, { error: "Unknown fleet node id." });
          const target = fleetNodes[id];
          if (typeof body.cpuPct === "number") target.cpuPct = Math.max(0, Math.min(100, body.cpuPct));
          if (typeof body.vramPct === "number") target.vramPct = Math.max(0, Math.min(100, body.vramPct));
          if (typeof body.vramUsedGb === "number") target.vramUsedGb = Math.max(0, body.vramUsedGb);
          if (typeof body.latencyMs === "number") target.latencyMs = Math.max(0, body.latencyMs);
          if (typeof body.tempC === "number") target.tempC = Math.max(0, body.tempC);
          if (body.breaker === "CLOSED" || body.breaker === "TRIPPED") target.breaker = body.breaker;
          target.lastProbeAt = new Date().toISOString();
          target.source = "house-probe";
          return send(200, { ok: true, node: target });
        } catch (err) {
          return send(400, { error: (err as Error).message });
        }
      });

      server.middlewares.use("/api/telemetry/breakers", async (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");
        const send = (status: number, body: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(body));
        };
        if (req.method !== "POST") return send(405, { error: "POST only" });
        try {
          const body = await readJsonBody(req, 16_000);
          const id = body.id as FleetNodeTelemetry["id"];
          const action = body.action === "trip" ? "trip" : body.action === "reset" ? "reset" : null;
          if (typeof id !== "string" || !Object.hasOwn(fleetNodes, id) || !action) {
            return send(400, { error: "Provide valid node id and action (trip|reset)." });
          }
          const node = fleetNodes[id];
          if (action === "trip") {
            node.breaker = "TRIPPED";
            node.latencyMs = 999;
          } else {
            node.breaker = "CLOSED";
            node.latencyMs = id === "studio-4070ti" ? 9 : id === "alienware" ? 14 : 19;
          }
          node.lastProbeAt = new Date().toISOString();
          return send(200, { ok: true, node, nodes: Object.values(fleetNodes) });
        } catch (err) {
          return send(400, { error: (err as Error).message });
        }
      });
    },
  };
}
