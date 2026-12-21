/**
 * Tamper-evident SHA-256 hash-chained compliance audit ledger.
 *
 * Stores ONLY decision IDs, timestamps, lane, stage, rule codes, disposition,
 * and SHA-256 input digests — NEVER raw prompts, images, or negative prompts.
 */
import { createHash } from "node:crypto";
import type { LaneId } from "./schema.ts";

export type FinalDisposition =
  | "ALLOW_A"
  | "ALLOW_B_LOCAL"
  | "ESCALATE_SEAT_7"
  | "REFUSE_HARD"
  | "SEAT_7_APPROVED"
  | "SEAT_7_REJECTED";

export interface LedgerEntry {
  sequence: number;
  timestamp: string;
  decisionId: string;
  lane: LaneId;
  stage: "LOCAL_SHIELD" | "PASS_1_INTAKE" | "PASS_2_COMPLIANCE" | "SEAT_7_RESOLUTION";
  disposition: FinalDisposition;
  ruleCodes: string[];
  inputSha256: string;
  ageOkScore: number | null;
  alertDispatched: boolean;
  previousHash: string;
  entryHash: string;
}

export const GENESIS_HASH = "0".repeat(64);

export function computeEntryHash(entry: Omit<LedgerEntry, "entryHash">): string {
  const canonical = JSON.stringify({
    sequence: entry.sequence,
    timestamp: entry.timestamp,
    decisionId: entry.decisionId,
    lane: entry.lane,
    stage: entry.stage,
    disposition: entry.disposition,
    ruleCodes: entry.ruleCodes,
    inputSha256: entry.inputSha256,
    ageOkScore: entry.ageOkScore,
    alertDispatched: entry.alertDispatched,
    previousHash: entry.previousHash,
  });
  return createHash("sha256").update(canonical, "utf8").digest("hex");
}

export function appendLedgerEntry(
  chain: readonly LedgerEntry[],
  payload: Omit<LedgerEntry, "sequence" | "previousHash" | "entryHash">,
): LedgerEntry {
  const last = chain[chain.length - 1];
  const sequence = last ? last.sequence + 1 : 1;
  const previousHash = last ? last.entryHash : GENESIS_HASH;
  const unsigned: Omit<LedgerEntry, "entryHash"> = {
    sequence,
    ...payload,
    previousHash,
  };
  return {
    ...unsigned,
    entryHash: computeEntryHash(unsigned),
  };
}

export interface ChainVerification {
  valid: boolean;
  checkedCount: number;
  brokenAtSequence: number | null;
  reason: string;
}

export function verifyLedgerChain(chain: readonly LedgerEntry[]): ChainVerification {
  let expectedPrev = GENESIS_HASH;
  for (let i = 0; i < chain.length; i += 1) {
    const entry = chain[i];
    if (entry.sequence !== i + 1) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenAtSequence: entry.sequence,
        reason: `Sequence gap at index ${i}: expected ${i + 1}, got ${entry.sequence}.`,
      };
    }
    if (entry.previousHash !== expectedPrev) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenAtSequence: entry.sequence,
        reason: `Broken previousHash link at sequence ${entry.sequence}.`,
      };
    }
    const { entryHash, ...unsigned } = entry;
    const recomputed = computeEntryHash(unsigned);
    if (entryHash !== recomputed) {
      return {
        valid: false,
        checkedCount: i + 1,
        brokenAtSequence: entry.sequence,
        reason: `Tampered payload detected at sequence ${entry.sequence}.`,
      };
    }
    expectedPrev = entryHash;
  }
  return {
    valid: true,
    checkedCount: chain.length,
    brokenAtSequence: null,
    reason: chain.length === 0 ? "Empty ledger (genesis state)." : `All ${chain.length} entries verified.`,
  };
}
