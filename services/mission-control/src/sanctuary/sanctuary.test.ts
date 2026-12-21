import test from "node:test";
import assert from "node:assert/strict";
import { statSync } from "node:fs";
import { resolve } from "node:path";

import {
  AVATAR_VARIANTS,
  evaluateGovernanceVotes,
  SANCTUARY_SEATS,
  TROLLZ_BRB_LINES,
  type GovernanceVote,
  type SanctuarySeatId,
} from "./seats";
import { filterSwarmAgents, SWARM_148_AGENTS } from "./swarm148";
import {
  checkSceneBudget,
  computeBusbarLoad,
  computeMountPlymouthAurora,
  computeSpatialGain,
  createInitialFleetNodes,
  resetNodeBreaker,
  tripNodeBreaker,
} from "./telemetry";

test("Sanctuary defines exactly 7 seats (6 AI + 1 Human Seat 7 Joshua)", () => {
  assert.equal(SANCTUARY_SEATS.length, 7);
  assert.equal(SANCTUARY_SEATS.filter((s) => s.kind === "ai").length, 6);
  const seat7 = SANCTUARY_SEATS.find((s) => s.seatNumber === 7);
  assert.equal(seat7?.id, "joshua");
  assert.equal(seat7?.kind, "human");
  assert.ok(AVATAR_VARIANTS.some((v) => v.id === "stream-rage-baiter"));
  assert.equal(TROLLZ_BRB_LINES.length, 3);
});

test("7-Seat Governance enforces 4/7 majority and reserves 3-3 tie-breaks for Seat 7", () => {
  const tieVotes: Record<SanctuarySeatId, GovernanceVote> = {
    muse: "approve",
    "claude-opus": "approve",
    gemini: "approve",
    perplexity: "reject",
    grok: "reject",
    codex: "reject",
    joshua: "pending",
  };
  const tie = evaluateGovernanceVotes(tieVotes);
  assert.equal(tie.outcome, "AWAITING_SEAT_7");
  assert.equal(tie.tieBreakRequired, true);

  const broken = evaluateGovernanceVotes({ ...tieVotes, joshua: "approve" });
  assert.equal(broken.outcome, "APPROVED");
  assert.equal(broken.approve, 4);
});

test("Swarm Engine catalog contains exactly 148 unique specialized agents including requested core cards", () => {
  assert.equal(SWARM_148_AGENTS.length, 148);
  const uniqueIds = new Set(SWARM_148_AGENTS.map((a) => a.id));
  assert.equal(uniqueIds.size, 148);

  for (const mustHave of ["game-designer", "backend-architect", "prompt-engineer", "mcp-builder"]) {
    assert.ok(uniqueIds.has(mustHave), `Missing required specialist ${mustHave}`);
  }

  const filtered = filterSwarmAgents("mcp-builder");
  assert.equal(filtered.length, 1);
  assert.equal(filtered[0].id, "mcp-builder");
});

test("Electrician Mode breaker trip/reset updates latency and busbar load cleanly", () => {
  const nodes = createInitialFleetNodes();
  assert.equal(nodes.length, 3);
  const studio = nodes.find((n) => n.id === "studio-4070ti")!;
  const tripped = tripNodeBreaker(studio);
  assert.equal(tripped.breaker, "TRIPPED");
  assert.equal(computeBusbarLoad(tripped), 0.12);

  const recovered = resetNodeBreaker(tripped);
  assert.equal(recovered.breaker, "CLOSED");
  assert.ok(computeBusbarLoad(recovered) > 0.3);
});

test("Mount Plymouth aurora shifts from emerald daylight to indigo/violet-amber twilight", () => {
  const day = computeMountPlymouthAurora(13.0);
  const dusk = computeMountPlymouthAurora(19.5);
  const night = computeMountPlymouthAurora(1.0);
  assert.equal(day.phase, "day");
  assert.ok(day.primaryRgb[1] > day.primaryRgb[0]); // emerald green dominant in day
  assert.equal(dusk.phase, "twilight");
  assert.equal(night.phase, "night");
  assert.ok(night.secondaryRgb[0] > 0.8); // warm amber secondary in night/twilight
});

test("Positional audio attenuation stays strictly bounded [0, 1] and studio GLB stays under 5 MB budget", () => {
  assert.equal(computeSpatialGain(0), 1);
  assert.equal(computeSpatialGain(3), 1);
  assert.ok(computeSpatialGain(10) > 0 && computeSpatialGain(10) < 1);
  assert.equal(computeSpatialGain(30), 0);
  assert.equal(computeSpatialGain(Number.NaN), 0);

  const glbBytes = statSync(resolve(process.cwd(), "assets/studio/mannequin/mannequin-lod0.glb")).size;
  const budget = checkSceneBudget({ assetBytes: glbBytes, drawCalls: 64 });
  assert.equal(budget.ok, true, budget.violations.join("; "));
  assert.equal(checkSceneBudget({ assetBytes: 6 * 1024 * 1024, drawCalls: 120 }).ok, false);
});
