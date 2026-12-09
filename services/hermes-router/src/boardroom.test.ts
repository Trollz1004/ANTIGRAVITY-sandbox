import { test } from "node:test";
import assert from "node:assert/strict";

import {
  AdapterNotWiredError,
  BOARDROOM_SEATS,
  DEMO_PROPOSALS,
  HumanSeatError,
  assertSeatSet,
  createDemoAdapter,
  decide,
  findSeat,
  humanTieBreakBallot,
  redactStream,
  seatAdapter,
  tally,
} from "./boardroom.ts";
import type { SeatBallot, SeatId, VoteContext } from "./boardroom.ts";

const ctx = (proposalId: string): VoteContext => ({
  proposal: DEMO_PROPOSALS.find((entry) => entry.id === proposalId)!,
  motion: false,
});

async function runDemo(proposalId: string): Promise<SeatBallot[]> {
  const aiSeats = BOARDROOM_SEATS.filter((seat) => seat.kind === "ai");
  return Promise.all(aiSeats.map((seat) => seatAdapter(seat.id, "demo", proposalId).vote(ctx(proposalId))));
}

test("the deck seats exactly 7: six AI lanes and seat 7 as sole human authority", () => {
  assertSeatSet();
  assert.equal(BOARDROOM_SEATS.length, 7);
  const human = BOARDROOM_SEATS.filter((seat) => seat.kind === "human");
  assert.equal(human.length, 1);
  assert.equal(human[0].id, "joshua-human");
  assert.equal(human[0].seat, 7);
  assert.equal(human[0].authority, "sole-human-authority");
  assert.equal(human[0].lane.envVar, null, "seat 7 has no credential");
});

test("every seat owns a distinct official lane, and Muse replaced Manus", () => {
  const lanes = BOARDROOM_SEATS.map((seat) => seat.lane.id);
  assert.equal(new Set(lanes).size, 7, "lanes are unique");
  const providers = BOARDROOM_SEATS.map((seat) => seat.lane.provider);
  assert.equal(new Set(providers).size, 7, "providers are unique");
  assert.deepEqual(providers, ["anthropic", "google", "perplexity", "xai", "openai", "muse", "human"]);
  assert.match(findSeat("muse").modelLabel, /replaces Manus/);
});

test("assertSeatSet refuses a duplicated lane and a missing human seat", () => {
  const duplicated = BOARDROOM_SEATS.map((seat) =>
    seat.id === "muse" ? { ...seat, lane: findSeat("grok").lane } : seat,
  );
  assert.throws(() => assertSeatSet(duplicated), /share one lane/);
  assert.throws(() => assertSeatSet(BOARDROOM_SEATS.slice(0, 6)), /needs 7 seats/);
});

test("a live seat has no adapter and its error names only the env var, never a key", async () => {
  const adapter = seatAdapter("claude-fable", "live", "mission-os-sprint");
  assert.equal(adapter.transport, "live");
  assert.equal(adapter.laneId, "anthropic-claude");
  await assert.rejects(
    () => adapter.vote(ctx("mission-os-sprint")),
    (error: unknown) => {
      assert.ok(error instanceof AdapterNotWiredError);
      assert.match(error.message, /ANTHROPIC_API_KEY/);
      assert.doesNotMatch(error.message, /sk-[A-Za-z0-9]{16,}/);
      return true;
    },
  );
});

test("a demo adapter is labelled demo and never claims to be live", async () => {
  for (const seat of BOARDROOM_SEATS.filter((entry) => entry.kind === "ai")) {
    const adapter = createDemoAdapter(seat.id, "mission-os-sprint");
    assert.equal(adapter.transport, "demo");
    const ballot = await adapter.vote(ctx("mission-os-sprint"));
    assert.equal(ballot.transport, "demo");
    assert.equal(ballot.humanConfirmed, false);
    assert.equal(ballot.seatId, seat.id);
    assert.ok(ballot.rationale.length > 10);
  }
});

test("seat 7 can never be automated by a demo adapter", () => {
  assert.throws(() => createDemoAdapter("joshua-human", "mission-os-sprint"), HumanSeatError);
  assert.throws(() => seatAdapter("joshua-human", "live", "mission-os-sprint"), /no automated adapter/);
});

test("demo ballots are deterministic across calls", async () => {
  const first = await runDemo("ewaste-intake-pilot");
  const second = await runDemo("ewaste-intake-pilot");
  assert.deepEqual(first.map((b) => [b.seatId, b.vote]), second.map((b) => [b.seatId, b.vote]));
  assert.equal(first.filter((b) => b.vote === "green").length, 3);
  assert.equal(first.filter((b) => b.vote === "red").length, 3);
});

test("a clear majority passes without seat 7, and seat 7 cannot override it", async () => {
  const counted = tally(await runDemo("mission-os-sprint"));
  assert.deepEqual(counted, { green: 3, red: 2, abstain: 1, cast: 6, complete: true });
  assert.equal(decide(counted).status, "green");
  const override = decide(counted, { seatId: "joshua-human", vote: "red", operatorConfirmed: true });
  assert.equal(override.status, "rejected");
  assert.match(override.reason, /clear majority/);
});

test("a 3/3 tie waits for seat 7 and needs an operator confirmation", async () => {
  const counted = tally(await runDemo("ewaste-intake-pilot"));
  assert.equal(counted.green, counted.red);
  const waiting = decide(counted);
  assert.equal(waiting.status, "awaiting-human");
  assert.equal(waiting.humanTieBreakRequired, true);

  const unconfirmed = decide(counted, { seatId: "joshua-human", vote: "green", operatorConfirmed: false });
  assert.equal(unconfirmed.status, "rejected");

  const confirmed = decide(counted, { seatId: "joshua-human", vote: "green", operatorConfirmed: true });
  assert.equal(confirmed.status, "green");
  assert.equal(confirmed.tieBreakUsed, true);
  assert.equal(confirmed.humanTieBreakRequired, true);
});

test("an incomplete board is rejected instead of decided", async () => {
  const ballots = await runDemo("mission-os-sprint");
  const counted = tally(ballots.slice(0, 5));
  assert.equal(counted.complete, false);
  const decision = decide(counted);
  assert.equal(decision.status, "rejected");
  assert.match(decision.reason, /incomplete board: 5\/6/);
});

test("the tie-break ballot is only valid for seat 7 and records its confirmation", () => {
  const ballot = humanTieBreakBallot("red", true);
  assert.equal(ballot.seatId, "joshua-human");
  assert.equal(ballot.vote, "red");
  assert.equal(ballot.humanConfirmed, true);
  assert.equal(ballot.transport, "demo");
  assert.match(humanTieBreakBallot("green", false).rationale, /simulation only/);
});

test("redaction strips credential shapes from anything a seat returns", () => {
  const dirty =
    "try ghp_" + "a".repeat(24) + " or Bearer " + "b".repeat(20) + " or sk-" + "c".repeat(24);
  const clean = redactStream(dirty);
  assert.doesNotMatch(clean, /ghp_[A-Za-z0-9]{16,}/);
  assert.doesNotMatch(clean, /Bearer\s+[A-Za-z0-9._-]{12,}/);
  assert.doesNotMatch(clean, /sk-[A-Za-z0-9]{16,}/);
  assert.match(clean, /«redacted»/);
});

test("every demo rationale shown on the deck is already redacted", async () => {
  for (const proposal of DEMO_PROPOSALS) {
    const ballots = await runDemo(proposal.id);
    for (const ballot of ballots) {
      assert.equal(ballot.rationale, redactStream(ballot.rationale));
    }
  }
});

test("the undone Manus seat id is not accepted as a seat", () => {
  assert.throws(() => findSeat("manus" as SeatId), /unknown seat/);
});
