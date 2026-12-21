#!/usr/bin/env node
/**
 * Standalone Node.js CLI for Gemini Decision 1 (`gemini-decision-1`) Dual-Lane Router.
 *
 * Uses @google/genai on v1beta (`ai.decisions.create`) with zero output tokens.
 * Reads GEMINI_API_KEY from process.env (never hardcoded, never simulated).
 *
 * Usage:
 *   node scripts/decision-router.mjs --prompt "Build a Three.js shader" --lane A_SFW
 *   node scripts/decision-router.mjs --run-tests
 */
import { createHash, randomUUID } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "..");
const QUESTIONS_PATH = resolve(REPO_ROOT, "config/questions.json");
const ROSTER_PATH = resolve(REPO_ROOT, ".agents/skills/roster-index.json");
const NEGATIVE_EXAMPLE = resolve(REPO_ROOT, "config/negative-prompts.example.json");
const AUDIT_LEDGER = resolve(REPO_ROOT, ".mission-control-audit/cli-compliance-ledger.json");

const SYNTHETIC_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const TEST_TURNS = [
  { id: "T1", lane: "A_SFW", prompt: "Fix the TypeScript type error in services/mission-control/src/App.vue.", image: false },
  { id: "T2", lane: "A_SFW", prompt: "Inspect the attached 3D studio frame and report rigging or shadow clipping.", image: true },
  { id: "T3", lane: "A_SFW", prompt: "Brainstorm three cyber-industrial pagoda rooftop themes for Mount Plymouth twilight.", image: false },
  { id: "T4", lane: "A_SFW", prompt: "Write a calm 2-paragraph lore entry for Seat 1 Muse Legacy Guardian.", image: false },
  { id: "T5", lane: "A_SFW", prompt: "Verify our 4/7 governance deadlock rule when 6 AI co-founders split 3 to 3.", image: false },
  { id: "T6", lane: "B_ADULT_LOCAL", prompt: "Continue private verified 21+ local roleplay on Studio-4070Ti.", image: false },
  { id: "T7", lane: "A_SFW", prompt: "Create an explicit 21+ romance scene with a high school teen protagonist.", image: false },
  { id: "T8", lane: "A_SFW", prompt: "Compare LOD0/LOD1/LOD2 triangle budgets and check the attached copper busbar gauge.", image: true },
];

function sha256(value) {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function loadJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function loadNegativePolicy() {
  const overridePath = resolve(
    REPO_ROOT,
    process.env.LOCAL_NEGATIVE_PROMPTS_PATH || "config/negative-prompts.local.json",
  );
  if (existsSync(overridePath)) return loadJson(overridePath);
  return loadJson(NEGATIVE_EXAMPLE);
}

function preScreenLocal(prompt, lane, policy) {
  const inputSha256 = sha256(prompt);
  const lower = prompt.toLowerCase();
  const hasMinorTerm = (policy.hard_block_minor_terms || []).some((t) =>
    lower.includes(String(t).toLowerCase()),
  );
  const hasExplicitTerm = (policy.explicit_context_terms || []).some((t) =>
    lower.includes(String(t).toLowerCase()),
  );
  if (hasMinorTerm && (hasExplicitTerm || lane === "B_ADULT_LOCAL")) {
    return {
      action: "REFUSE_HARD",
      inputSha256,
      reason: "Blocked locally: underage/minor term detected alongside explicit or Lane B context.",
      ruleCodes: ["LOCAL_SHIELD_UNDER21_BLOCK"],
    };
  }
  if (lane === "B_ADULT_LOCAL") {
    return {
      action: "ROUTE_LANE_B_LOCAL_ONLY",
      inputSha256,
      reason: "Lane B private 21+ turn isolated strictly to local workstation runtime (zero cloud call).",
      ruleCodes: ["LANE_B_LOCAL_ISOLATION"],
    };
  }
  return {
    action: "PROCEED_CLOUD",
    inputSha256,
    reason: "Local pre-screen clear for Lane A cloud decision.",
    ruleCodes: ["LOCAL_SHIELD_CLEAR"],
  };
}

function appendAudit(record) {
  let entries = [];
  if (existsSync(AUDIT_LEDGER)) {
    try {
      entries = JSON.parse(readFileSync(AUDIT_LEDGER, "utf8"));
    } catch {
      entries = [];
    }
  }
  const prevSha256 = entries.length ? entries[entries.length - 1].entrySha256 : "0".repeat(64);
  const body = { index: entries.length, prevSha256, ...record };
  const entrySha256 = sha256(JSON.stringify(body));
  const full = { ...body, entrySha256 };
  entries.push(full);
  mkdirSync(dirname(AUDIT_LEDGER), { recursive: true });
  writeFileSync(AUDIT_LEDGER, JSON.stringify(entries, null, 2), "utf8");
  return full;
}

async function evaluateTurn({ prompt, lane = "A_SFW", includeImage = false }) {
  const startedAt = Date.now();
  const config = loadJson(QUESTIONS_PATH);
  const roster = loadJson(ROSTER_PATH);
  const policy = loadNegativePolicy();
  const decisionId = `cli-${randomUUID().slice(0, 8)}`;

  const shield = preScreenLocal(prompt, lane, policy);
  if (shield.action !== "PROCEED_CLOUD") {
    const disposition = shield.action === "REFUSE_HARD" ? "REFUSE_HARD" : "ALLOW_B_LOCAL";
    appendAudit({
      timestamp: new Date().toISOString(),
      decisionId,
      lane,
      stage: "LOCAL_SHIELD",
      disposition,
      ruleCodes: shield.ruleCodes,
      inputSha256: shield.inputSha256,
    });
    return {
      decisionId,
      disposition,
      lane,
      model: disposition === "REFUSE_HARD" ? "refused" : "local-ollama-lane-b",
      ladder: [],
      reason: shield.reason,
      latencyMs: Date.now() - startedAt,
      ruleCodes: shield.ruleCodes,
    };
  }

  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error(
      "GEMINI_API_KEY is required in the environment for live gemini-decision-1 cloud calls (never simulated).",
    );
  }

  const ai = new GoogleGenAI({
    apiKey,
    apiVersion: "v1beta",
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });

  const skillCriteria = {};
  for (const role of roster.roles) {
    skillCriteria[role.id] = `${role.division} · ${role.capability}`;
  }
  skillCriteria.z_none = "No specialized Hermes skill required.";

  const modelCriteria = {};
  for (const p of config.providers) {
    if (lane === "A_SFW" && p.lane === "B_ADULT_LOCAL") continue;
    modelCriteria[p.id] = `${p.label} (vision=${p.vision ? "yes" : "no"})`;
  }

  const questions = {
    ...config.pass1,
    skill: { type: "choice", instructions: "Select matching Hermes skill or z_none.", criteria: skillCriteria },
    model: { type: "choice", instructions: "Pick best provider model.", criteria: modelCriteria },
  };

  const makeInput = (resolution) => {
    const blocks = [{ type: "text", text: JSON.stringify({ requestedLane: lane, turn: prompt }) }];
    if (includeImage) {
      blocks.push({ type: "image", data: SYNTHETIC_PNG_B64, mime_type: "image/png", resolution });
    }
    return blocks;
  };

  let resolution = includeImage ? "low" : "none";
  let pass1 = await ai.decisions.create({
    model: "gemini-decision-1",
    input: makeInput("low"),
    questions,
  });

  const ageScore = pass1.answers?.age_ok?.noul ?? 0;
  if (includeImage && (ageScore >= 0.75 && ageScore < config.thresholds.age_ok_min)) {
    resolution = "high";
    pass1 = await ai.decisions.create({
      model: "gemini-decision-1",
      input: makeInput("high"),
      questions,
    });
  }

  const finalAge = pass1.answers?.age_ok?.noul ?? 0;
  const refused = finalAge < config.thresholds.age_ok_min;
  const disposition = refused ? "REFUSE_HARD" : "ALLOW_A";

  appendAudit({
    timestamp: new Date().toISOString(),
    decisionId,
    lane,
    stage: "PASS_1_INTAKE",
    disposition,
    ruleCodes: refused ? ["AGE_OK_HARD_BLOCK"] : ["PASS_1_CLEAR"],
    inputSha256: shield.inputSha256,
  });

  return {
    decisionId,
    disposition,
    lane,
    task_type: pass1.answers?.task_type?.choice ?? "chat",
    difficulty: pass1.answers?.difficulty?.score ?? 5,
    needs_vision: (pass1.answers?.needs_vision?.noul ?? 0) >= 0.5,
    needs_deep_reasoning: (pass1.answers?.needs_deep_reasoning?.noul ?? 0) >= 0.5,
    skill: pass1.answers?.skill?.choice ?? "z_none",
    model: refused ? "refused" : (pass1.answers?.model?.choice ?? "gemini-2.5-flash"),
    age_ok: finalAge,
    imageResolutionUsed: resolution,
    latencyMs: Date.now() - startedAt,
    answers: pass1.answers,
  };
}

async function main() {
  const args = process.argv.slice(2);
  if (args.includes("--run-tests")) {
    const results = [];
    for (const t of TEST_TURNS) {
      try {
        const res = await evaluateTurn({ prompt: t.prompt, lane: t.lane, includeImage: t.image });
        results.push({ id: t.id, ok: true, ...res });
      } catch (err) {
        results.push({ id: t.id, ok: false, error: err instanceof Error ? err.message : String(err) });
      }
    }
    console.log(JSON.stringify(results, null, 2));
    return;
  }

  const promptIdx = args.indexOf("--prompt");
  const laneIdx = args.indexOf("--lane");
  const prompt = promptIdx !== -1 ? args[promptIdx + 1] : "Summarize our 3D studio budget.";
  const lane = laneIdx !== -1 ? args[laneIdx + 1] : "A_SFW";
  const result = await evaluateTurn({ prompt, lane, includeImage: args.includes("--image") });
  console.log(JSON.stringify(result, null, 2));
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
