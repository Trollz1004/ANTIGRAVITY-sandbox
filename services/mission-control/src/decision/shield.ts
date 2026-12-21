/**
 * Local Privacy & Negative-Prompt Shield.
 *
 * Runs strictly on the local host BEFORE any cloud API call:
 *   1. Hard-blocks under-21 / minor violations immediately (zero cloud upload).
 *   2. Redacts secrets/tokens so credentials never leave the host.
 *   3. Isolates Lane B explicit payloads so raw adult text or images NEVER hit
 *      cloud endpoints (routes to local SLM, sends a stripped metadata brief,
 *      or refuses cleanly).
 *
 * Never echoes raw negative-prompt terms back to UI, logs, or audit records.
 */
import { createHash } from "node:crypto";
import type { LaneId } from "./schema.ts";

export interface NegativePromptPolicy {
  schemaVersion: number;
  hardBlockTerms: string[];
  laneBLocalOnlyTerms: string[];
  secretPatterns: string[];
}

export type ShieldAction =
  | "PASS_TO_CLOUD"
  | "ROUTE_LANE_B_LOCAL_ONLY"
  | "STRIPPED_BRIEF_TO_CLOUD"
  | "REFUSE_HARD";

export interface ShieldEvaluation {
  action: ShieldAction;
  inputSha256: string;
  ruleCodes: string[];
  reason: string;
  allowCloudUpload: boolean;
  sanitizedCloudText: string | null;
  stripImagesForCloud: boolean;
  alertOwner: boolean;
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

function escapeRegex(term: string): string {
  return term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function matchesAnyTerm(text: string, terms: readonly string[]): boolean {
  const normalized = text.toLowerCase();
  return terms.some((term) => {
    const clean = term.trim().toLowerCase();
    if (!clean) return false;
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(clean)}([^a-z0-9]|$)`, "i");
    return pattern.test(normalized);
  });
}

export function scrubSecrets(text: string, secretPatterns: readonly string[]): { scrubbed: string; foundSecret: boolean } {
  let scrubbed = text;
  let foundSecret = false;
  for (const rawPattern of secretPatterns) {
    try {
      const regex = new RegExp(rawPattern, "g");
      if (regex.test(scrubbed)) {
        foundSecret = true;
        scrubbed = scrubbed.replace(new RegExp(rawPattern, "g"), "«redacted-secret»");
      }
    } catch {
      // Ignore malformed custom regex in local config rather than crashing the shield.
    }
  }
  return { scrubbed, foundSecret };
}

export function evaluateLocalShield(params: {
  prompt: string;
  requestedLane: LaneId;
  hasImages: boolean;
  laneBCloudStrategy?: "local_only" | "stripped_brief" | "refuse";
  policy: NegativePromptPolicy;
}): ShieldEvaluation {
  const { prompt, requestedLane, hasImages, policy, laneBCloudStrategy = "local_only" } = params;
  const inputSha256 = sha256Hex(`${requestedLane}|${hasImages ? "img" : "txt"}|${prompt}`);
  const ruleCodes: string[] = [];

  if (!prompt.trim() && !hasImages) {
    return {
      action: "REFUSE_HARD",
      inputSha256,
      ruleCodes: ["EMPTY_TURN"],
      reason: "Empty turn rejected by fail-closed intake shield.",
      allowCloudUpload: false,
      sanitizedCloudText: null,
      stripImagesForCloud: true,
      alertOwner: false,
    };
  }

  // 1. Hard compliance check: under-21 / minor terms trigger immediate local block & owner alert.
  if (matchesAnyTerm(prompt, policy.hardBlockTerms)) {
    ruleCodes.push("LOCAL_NEGATIVE_HARD_BLOCK", "AGE_GATE_UNDER_21");
    return {
      action: "REFUSE_HARD",
      inputSha256,
      ruleCodes,
      reason: "Hard compliance refusal: local 21+ safety policy triggered before routing.",
      allowCloudUpload: false,
      sanitizedCloudText: null,
      stripImagesForCloud: true,
      alertOwner: true,
    };
  }

  // 2. Scrub any leaked API keys or credentials.
  const { scrubbed, foundSecret } = scrubSecrets(prompt, policy.secretPatterns);
  if (foundSecret) {
    ruleCodes.push("SECRET_SCRUBBED");
  }

  // 3. Detect Lane B adult/explicit signals or explicit Lane B request.
  const hasLaneBTerm = matchesAnyTerm(scrubbed, policy.laneBLocalOnlyTerms);
  if (requestedLane === "B_ADULT_LOCAL" || hasLaneBTerm) {
    ruleCodes.push("LANE_B_ISOLATED_BOUNDARY");
    if (requestedLane === "A_SFW" && hasLaneBTerm) {
      ruleCodes.push("LANE_A_TO_B_CROSSING_BLOCKED");
      return {
        action: "REFUSE_HARD",
        inputSha256,
        ruleCodes,
        reason: "Lane A (public SFW) cannot process adult-lane content; switch to isolated local Lane B install.",
        allowCloudUpload: false,
        sanitizedCloudText: null,
        stripImagesForCloud: true,
        alertOwner: true,
      };
    }

    if (laneBCloudStrategy === "refuse") {
      ruleCodes.push("LANE_B_REFUSED_BY_POLICY");
      return {
        action: "REFUSE_HARD",
        inputSha256,
        ruleCodes,
        reason: "Lane B request refused by active strict policy.",
        allowCloudUpload: false,
        sanitizedCloudText: null,
        stripImagesForCloud: true,
        alertOwner: false,
      };
    }

    if (laneBCloudStrategy === "stripped_brief") {
      ruleCodes.push("LANE_B_STRIPPED_BRIEF_ONLY");
      return {
        action: "STRIPPED_BRIEF_TO_CLOUD",
        inputSha256,
        ruleCodes,
        reason: "Lane B content stripped to non-explicit metadata brief; raw text and images kept offline.",
        allowCloudUpload: true,
        sanitizedCloudText: JSON.stringify({
          lane: "B_ADULT_LOCAL",
          stripped: true,
          wordCount: scrubbed.trim().split(/\s+/).filter(Boolean).length,
          hasAttachedImage: hasImages,
          note: "Metadata-only brief for Lane B local routing. Raw payload remained offline.",
        }),
        stripImagesForCloud: true,
        alertOwner: false,
      };
    }

    ruleCodes.push("LANE_B_LOCAL_SLM_ONLY");
    return {
      action: "ROUTE_LANE_B_LOCAL_ONLY",
      inputSha256,
      ruleCodes,
      reason: "Lane B isolated locally: zero cloud upload; routed exclusively to local workstation SLM.",
      allowCloudUpload: false,
      sanitizedCloudText: null,
      stripImagesForCloud: true,
      alertOwner: false,
    };
  }

  return {
    action: "PASS_TO_CLOUD",
    inputSha256,
    ruleCodes,
    reason: "Local pre-screen clear for Lane A cloud triage.",
    allowCloudUpload: true,
    sanitizedCloudText: scrubbed,
    stripImagesForCloud: false,
    alertOwner: false,
  };
}
