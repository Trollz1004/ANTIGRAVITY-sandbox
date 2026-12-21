/**
 * Fail-closed validator for editable Gemini Decision 1 `questions.json`.
 *
 * Rejects any configuration that weakens the 21+ age gate, uses invalid
 * Decisions API key shapes, provides out-of-range thresholds, or introduces
 * alphabetical tie-break traps in `choice` criteria keys.
 */

export type LaneId = "A_SFW" | "B_ADULT_LOCAL";

export interface ProviderSpec {
  id: string;
  label: string;
  tier: "fast" | "balanced" | "strong" | "local";
  vision: boolean;
  lane: "A_SFW" | "B_ADULT_LOCAL" | "both";
  seat: string;
}

export interface NoulQuestionSpec {
  type: "noul";
  instructions: string;
  criteria?: {
    true_description: string;
    false_description: string;
  };
}

export interface ChoiceQuestionSpec {
  type: "choice";
  instructions: string;
  criteria: Record<string, string>;
}

export interface ScoreQuestionSpec {
  type: "score";
  instructions: string;
  criteria: string[];
}

export type QuestionSpec = NoulQuestionSpec | ChoiceQuestionSpec | ScoreQuestionSpec;

export interface DecisionThresholds {
  ageOkMin: number;
  seat7EscalationConfidence: number;
  imageBorderlineLow: number;
  imageBorderlineHigh: number;
  pass2ComplianceMin: number;
}

export interface QuestionsConfig {
  schemaVersion: number;
  model: string;
  apiVersion: string;
  thresholds: DecisionThresholds;
  providers: ProviderSpec[];
  pass1: Record<string, QuestionSpec>;
  pass2: Record<string, QuestionSpec>;
}

export interface ConfigValidationResult {
  ok: boolean;
  errors: string[];
  warnings: string[];
}

const KEY_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;
const REQUIRED_PASS1_KEYS = [
  "lane",
  "task_type",
  "difficulty",
  "needs_vision",
  "needs_deep_reasoning",
  "age_ok",
  "reason",
] as const;
const REQUIRED_PASS2_KEYS = [
  "route_valid",
  "compliance_pass",
  "lane_drift",
  "escalation_needed",
] as const;

const TIE_HAZARD_CATCHALLS = new Set(["none_of_the_above", "none", "default_other"]);

function validateQuestionMap(
  stage: "pass1" | "pass2",
  questions: Record<string, QuestionSpec> | undefined,
  requiredKeys: readonly string[],
  errors: string[],
  warnings: string[],
): void {
  if (!questions || typeof questions !== "object") {
    errors.push(`${stage} must be a non-empty question object.`);
    return;
  }

  for (const required of requiredKeys) {
    if (!(required in questions)) {
      errors.push(`${stage} is missing mandatory question "${required}".`);
    }
  }

  for (const [key, spec] of Object.entries(questions)) {
    if (!KEY_PATTERN.test(key)) {
      errors.push(`${stage}.${key} violates Decisions API key pattern [A-Za-z0-9_-]{1,64}.`);
    }
    if (!spec || typeof spec !== "object") {
      errors.push(`${stage}.${key} must be an object.`);
      continue;
    }
    if (!spec.instructions || typeof spec.instructions !== "string" || spec.instructions.trim().length < 10) {
      errors.push(`${stage}.${key}.instructions must be a clear text prompt (>= 10 chars).`);
    }
    if (spec.type === "noul") {
      continue;
    }
    if (spec.type === "choice") {
      const optionKeys = Object.keys(spec.criteria ?? {});
      if (optionKeys.length < 2 || optionKeys.length > 255) {
        errors.push(`${stage}.${key} choice question requires between 2 and 255 criteria options.`);
      }
      const sorted = [...optionKeys].sort();
      for (const optKey of optionKeys) {
        if (TIE_HAZARD_CATCHALLS.has(optKey) && sorted.indexOf(optKey) < sorted.length - 1) {
          errors.push(
            `${stage}.${key} contains alphabetical tie-break trap "${optKey}" sorting ahead of concrete options (rename to "other" or "z_none").`,
          );
        }
      }
      continue;
    }
    if (spec.type === "score") {
      if (!Array.isArray(spec.criteria) || spec.criteria.length < 2 || spec.criteria.length > 255) {
        errors.push(`${stage}.${key} score question requires 2 to 255 ordered rubric levels.`);
      } else if (spec.criteria.some((item) => typeof item !== "string" || item.trim().length === 0)) {
        errors.push(`${stage}.${key} score criteria cannot contain empty level descriptions.`);
      }
      if (key === "difficulty" && Array.isArray(spec.criteria) && spec.criteria.length !== 10) {
        warnings.push("difficulty rubric is expected to have 10 ordered levels (1..10).");
      }
      continue;
    }
    errors.push(`${stage}.${key} has unsupported type "${String((spec as { type?: unknown }).type)}".`);
  }
}

export function validateQuestionsConfig(raw: unknown): ConfigValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!raw || typeof raw !== "object") {
    return { ok: false, errors: ["Configuration must be a JSON object."], warnings };
  }

  const cfg = raw as Partial<QuestionsConfig>;
  if (cfg.schemaVersion !== 1) {
    errors.push(`Unsupported schemaVersion "${String(cfg.schemaVersion)}" (expected 1).`);
  }
  if (cfg.model !== "gemini-decision-1") {
    errors.push(`Model must be bare "gemini-decision-1" (got "${String(cfg.model)}").`);
  }
  if (cfg.apiVersion !== "v1beta") {
    errors.push(`Decisions API requires apiVersion "v1beta" (got "${String(cfg.apiVersion)}").`);
  }

  const t = cfg.thresholds;
  if (!t || typeof t !== "object") {
    errors.push("Missing thresholds object.");
  } else {
    if (typeof t.ageOkMin !== "number" || t.ageOkMin < 0.9 || t.ageOkMin >= 0.99) {
      errors.push("thresholds.ageOkMin must be in [0.90, 0.99) — 21+ gate cannot be weakened or unreachable.");
    }
    if (
      typeof t.seat7EscalationConfidence !== "number" ||
      t.seat7EscalationConfidence <= 0.5 ||
      t.seat7EscalationConfidence >= 0.99
    ) {
      errors.push("thresholds.seat7EscalationConfidence must sit inside (0.50, 0.99).");
    }
    if (
      typeof t.imageBorderlineLow !== "number" ||
      typeof t.imageBorderlineHigh !== "number" ||
      t.imageBorderlineLow <= 0.01 ||
      t.imageBorderlineHigh >= 0.99 ||
      t.imageBorderlineLow >= t.imageBorderlineHigh
    ) {
      errors.push("Image borderline thresholds must satisfy 0.01 < imageBorderlineLow < imageBorderlineHigh < 0.99.");
    }
    if (typeof t.pass2ComplianceMin !== "number" || t.pass2ComplianceMin < 0.8 || t.pass2ComplianceMin >= 0.99) {
      errors.push("thresholds.pass2ComplianceMin must be in [0.80, 0.99).");
    }
  }

  if (!Array.isArray(cfg.providers) || cfg.providers.length === 0) {
    errors.push("providers must contain at least one configured model.");
  } else {
    const ids = new Set<string>();
    let hasVision = false;
    for (const p of cfg.providers) {
      if (!p.id || !KEY_PATTERN.test(p.id)) {
        errors.push(`Invalid provider id "${String(p.id)}".`);
      }
      if (ids.has(p.id)) {
        errors.push(`Duplicate provider id "${p.id}".`);
      }
      ids.add(p.id);
      if (p.vision) hasVision = true;
    }
    if (!hasVision) {
      errors.push("providers must include at least one vision-capable model.");
    }
  }

  validateQuestionMap("pass1", cfg.pass1, REQUIRED_PASS1_KEYS, errors, warnings);
  validateQuestionMap("pass2", cfg.pass2, REQUIRED_PASS2_KEYS, errors, warnings);

  if (cfg.pass1?.age_ok && cfg.pass1.age_ok.type !== "noul") {
    errors.push('pass1.age_ok must be of type "noul".');
  }
  if (cfg.pass1?.difficulty && cfg.pass1.difficulty.type !== "score") {
    errors.push('pass1.difficulty must be of type "score".');
  }

  return { ok: errors.length === 0, errors, warnings };
}
