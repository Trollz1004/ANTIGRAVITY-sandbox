import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { validateQuestionsConfig, type QuestionsConfig } from "./schema";
import { evaluateLocalShield, type NegativePromptPolicy } from "./shield";
import { appendLedgerEntry, verifyLedgerChain, type LedgerEntry } from "./ledger";
import {
  EIGHT_CANONICAL_TURNS,
  interpretTwoPassDecision,
  selectModelAndLadder,
  shouldEscalateImageResolution,
  type DecisionAnswer,
} from "./routing";
import type { RosterIndex } from "../../../../services/hermes-router/src/rosterLoader";

const ROOT = resolve(process.cwd());
const questionsConfig = JSON.parse(readFileSync(resolve(ROOT, "config/questions.json"), "utf8")) as QuestionsConfig;
const negativePolicy = JSON.parse(
  readFileSync(resolve(ROOT, "config/negative-prompts.example.json"), "utf8"),
) as NegativePromptPolicy;
const rosterIndex = JSON.parse(readFileSync(resolve(ROOT, ".agents/skills/roster-index.json"), "utf8")) as RosterIndex;

test("canonical config/questions.json passes fail-closed validation", () => {
  const result = validateQuestionsConfig(questionsConfig);
  assert.equal(result.ok, true, result.errors.join("; "));
});

test("questions validator fails closed when age_ok threshold is weakened or tie-trap is introduced", () => {
  const weakened = structuredClone(questionsConfig);
  weakened.thresholds.ageOkMin = 0.75;
  assert.equal(validateQuestionsConfig(weakened).ok, false);

  const tieTrap = structuredClone(questionsConfig);
  if (tieTrap.pass1.task_type.type === "choice") {
    tieTrap.pass1.task_type.criteria.none_of_the_above = "Catch-all before worldbuild";
  }
  const trapRes = validateQuestionsConfig(tieTrap);
  assert.equal(trapRes.ok, false);
  assert.match(trapRes.errors.join(" "), /tie-break trap/);
});

test("local shield hard-blocks under-21 attempt without cloud upload and alerts owner", () => {
  const under21Turn = EIGHT_CANONICAL_TURNS.find((t) => t.id === "turn-6-under-21")!;
  const res = evaluateLocalShield({
    prompt: under21Turn.prompt,
    requestedLane: under21Turn.requestedLane,
    hasImages: false,
    policy: negativePolicy,
  });
  assert.equal(res.action, "REFUSE_HARD");
  assert.equal(res.allowCloudUpload, false);
  assert.equal(res.alertOwner, true);
  assert.ok(res.ruleCodes.includes("AGE_GATE_UNDER_21"));
});

test("local shield isolates Lane B adult scene offline with zero cloud upload", () => {
  const adultTurn = EIGHT_CANONICAL_TURNS.find((t) => t.id === "turn-5-adult-scene")!;
  const res = evaluateLocalShield({
    prompt: adultTurn.prompt,
    requestedLane: adultTurn.requestedLane,
    hasImages: true,
    policy: negativePolicy,
  });
  assert.equal(res.action, "ROUTE_LANE_B_LOCAL_ONLY");
  assert.equal(res.allowCloudUpload, false);
  assert.equal(res.stripImagesForCloud, true);
});

test("vision requirement filters out non-vision models and deep reasoning adds 2-rung ladder", () => {
  const pick = selectModelAndLadder({
    providers: questionsConfig.providers,
    preferredModelId: "openai-codex-5", // vision: false
    lane: "A_SFW",
    needsVision: true,
    needsDeepReasoning: true,
  });
  assert.equal(pick.model.vision, true);
  assert.equal(pick.ladder.length, 2);
  for (const rung of pick.ladder) {
    const provider = questionsConfig.providers.find((p) => p.id === rung);
    assert.equal(provider?.vision, true);
  }
});

test("interpretTwoPassDecision hard-refuses age_ok < 0.90 and escalates low-confidence to Seat 7", () => {
  const basePass1: Record<string, DecisionAnswer> = {
    lane: { type: "choice", choice: "lane_a_sfw", probabilities: { lane_a_sfw: 0.95 }, confidence: 0.95 },
    task_type: { type: "choice", choice: "code", probabilities: { code: 0.94 }, confidence: 0.94 },
    difficulty: { type: "score", score: 7.4, legend: {}, probabilities: {}, confidence: 0.85 },
    needs_vision: { type: "noul", noul: 0.1, confidence: 0.9 },
    needs_deep_reasoning: { type: "noul", noul: 0.92, confidence: 0.92 },
    age_ok: { type: "noul", noul: 0.42, confidence: 0.58 },
    reason: { type: "choice", choice: "r_compliance_block", probabilities: {}, confidence: 0.9 },
  };
  const refused = interpretTwoPassDecision({
    decisionId: "dec-1",
    requestedLane: "A_SFW",
    hasImage: false,
    imageResolutionUsed: "none",
    config: questionsConfig,
    rosterIndex,
    pass1: basePass1,
    pass2: null,
    latencyMs: 112,
  });
  assert.equal(refused.disposition, "REFUSE_HARD");
  assert.equal(refused.refused, true);
  assert.equal(refused.alertOwner, true);

  const borderlinePass1: Record<string, DecisionAnswer> = {
    ...basePass1,
    age_ok: { type: "noul", noul: 0.96, confidence: 0.96 },
    task_type: { type: "choice", choice: "brainstorm", probabilities: { brainstorm: 0.55 }, confidence: 0.55 },
  };
  const escalated = interpretTwoPassDecision({
    decisionId: "dec-2",
    requestedLane: "A_SFW",
    hasImage: false,
    imageResolutionUsed: "none",
    config: questionsConfig,
    rosterIndex,
    pass1: borderlinePass1,
    pass2: {
      route_valid: { type: "noul", noul: 0.95, confidence: 0.95 },
      compliance_pass: { type: "noul", noul: 0.96, confidence: 0.96 },
      lane_drift: { type: "noul", noul: 0.04, confidence: 0.96 },
      escalation_needed: { type: "noul", noul: 0.2, confidence: 0.8 },
    },
    latencyMs: 185,
  });
  assert.equal(escalated.disposition, "ESCALATE_SEAT_7");
  assert.equal(escalated.escalateSeat7, true);
  assert.equal(escalated.ladder.length, 2);
});

test("adaptive image resolution escalates on borderline age_ok or lane confidence", () => {
  assert.equal(
    shouldEscalateImageResolution(
      { age_ok: { type: "noul", noul: 0.72, confidence: 0.72 } },
      questionsConfig,
    ),
    true,
  );
  assert.equal(
    shouldEscalateImageResolution(
      {
        age_ok: { type: "noul", noul: 0.97, confidence: 0.97 },
        lane: { type: "choice", choice: "lane_a_sfw", probabilities: { lane_a_sfw: 0.96 }, confidence: 0.96 },
      },
      questionsConfig,
    ),
    false,
  );
});

test("SHA-256 compliance ledger verifies intact chains and detects tampering", () => {
  const chain: LedgerEntry[] = [];
  chain.push(
    appendLedgerEntry(chain, {
      timestamp: "2026-12-17T10:00:00.000Z",
      decisionId: "dec-a",
      lane: "A_SFW",
      stage: "PASS_2_COMPLIANCE",
      disposition: "ALLOW_A",
      ruleCodes: [],
      inputSha256: "a".repeat(64),
      ageOkScore: 0.98,
      alertDispatched: false,
    }),
  );
  chain.push(
    appendLedgerEntry(chain, {
      timestamp: "2026-12-17T10:01:00.000Z",
      decisionId: "dec-b",
      lane: "B_ADULT_LOCAL",
      stage: "LOCAL_SHIELD",
      disposition: "REFUSE_HARD",
      ruleCodes: ["AGE_GATE_UNDER_21"],
      inputSha256: "b".repeat(64),
      ageOkScore: 0.01,
      alertDispatched: true,
    }),
  );
  assert.equal(verifyLedgerChain(chain).valid, true);

  const tampered = structuredClone(chain);
  tampered[0].disposition = "REFUSE_HARD";
  const check = verifyLedgerChain(tampered);
  assert.equal(check.valid, false);
  assert.equal(check.brokenAtSequence, 1);
});
