/**
 * Shared reactive store bridging Tab 11 (3D Command Sanctuary) and
 * Tab 12 (Gemini Decision 1 Dual-Lane & Compliance Gate).
 */
import { reactive } from "vue";
import {
  AVATAR_VARIANTS,
  evaluateGovernanceVotes,
  SANCTUARY_SEATS,
  TROLLZ_BRB_LINES,
  type AvatarAnimState,
  type ConsolePropKind,
  type GovernanceProposal,
  type GovernanceVote,
  type SanctuarySeatId,
} from "./seats.ts";
import {
  createInitialFleetNodes,
  getMountPlymouthHour,
  resetNodeBreaker,
  tripNodeBreaker,
  type FleetNodeId,
  type FleetNodeState,
} from "./telemetry.ts";
import type { SwarmAgentCard } from "./swarm148.ts";

export type CameraPresetId = "overview" | "dais" | "actor" | "breakers" | "governance";
export type LoomTone = "nominal" | "escalation" | "refusal";

export interface MmoScrollEvent {
  id: string;
  time: string;
  stage: string;
  message: string;
  tone: LoomTone;
}

export interface BroadcastThought {
  id: string;
  seatId: SanctuarySeatId;
  speaker: string;
  time: string;
  text: string;
}

export interface ActiveLoomArc {
  id: string;
  targetSeat: Exclude<SanctuarySeatId, "joshua">;
  tone: LoomTone;
  createdAt: number;
}

const nowTime = () =>
  new Date().toLocaleTimeString("en-US", {
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });

const INITIAL_PROPOSALS: GovernanceProposal[] = [
  {
    id: "prop-sanctuary-v2",
    title: "Deploy Two-Pass Gemini Decision 1 Gate on Stream Feed",
    summary: "Require Pass 1 intake + Pass 2 compliance verification with Seat 7 escalation on borderline turns.",
    createdAt: "2026-12-17 09:40",
    votes: {
      muse: "approve",
      "claude-opus": "approve",
      gemini: "approve",
      perplexity: "reject",
      grok: "reject",
      codex: "reject",
      joshua: "pending",
    },
  },
  {
    id: "prop-blender-lod",
    title: "Lock 20k / 8k / 2k LOD Budgets Across 7-Seat Cast",
    summary: "Keep every co-founder GLB under 5 MB and total sanctuary scene under 100 draw calls.",
    createdAt: "2026-12-17 09:15",
    decidedAt: "2026-12-17 09:19",
    votes: {
      muse: "approve",
      "claude-opus": "approve",
      gemini: "approve",
      perplexity: "approve",
      grok: "approve",
      codex: "approve",
      joshua: "pending",
    },
  },
];

export const sanctuaryStore = reactive({
  cameraPreset: "overview" as CameraPresetId,
  focusedSeat: "gemini" as SanctuarySeatId,
  electricianMode: false,
  broadcastMode: false,
  brbMode: false,
  brbLineIndex: 0,
  audioEnabled: false,
  gesturesActive: false,
  gestureStatus: "Ready · Flick to route, Gavel Slam to approve Seat 7, Swipe to cycle camera",
  solarHourOverride: null as number | null,
  currentSolarHour: getMountPlymouthHour(),
  skyFlareIntensity: 0,
  seat7EscalationActive: false,
  fleetNodes: createInitialFleetNodes() as FleetNodeState[],
  seatAnims: {
    muse: "idle",
    "claude-opus": "typing",
    gemini: "typing",
    perplexity: "idle",
    grok: "idle",
    codex: "typing",
    joshua: "idle",
  } as Record<SanctuarySeatId, AvatarAnimState>,
  seatProps: {
    muse: "shield",
    "claude-opus": "vault",
    gemini: "vision",
    perplexity: "scroll",
    grok: "vault",
    codex: "code",
    joshua: "idle",
  } as Record<SanctuarySeatId, ConsolePropKind>,
  seatVariants: {
    muse: AVATAR_VARIANTS[0].id,
    "claude-opus": AVATAR_VARIANTS[0].id,
    gemini: AVATAR_VARIANTS[0].id,
    perplexity: AVATAR_VARIANTS[0].id,
    grok: AVATAR_VARIANTS[0].id,
    codex: AVATAR_VARIANTS[0].id,
    joshua: AVATAR_VARIANTS[1].id,
  } as Record<SanctuarySeatId, string>,
  deployedSwarm: ["game-designer", "backend-architect", "prompt-engineer", "mcp-builder"] as string[],
  activeProposalId: INITIAL_PROPOSALS[0].id,
  proposals: INITIAL_PROPOSALS as GovernanceProposal[],
  loomArcs: [] as ActiveLoomArc[],
  mmoScroll: [
    {
      id: "ev-1",
      time: nowTime(),
      stage: "Intake Pass 1",
      message: "Triage ──► Google Gemini [0.96 Conf | 240ms]",
      tone: "nominal",
    },
    {
      id: "ev-2",
      time: nowTime(),
      stage: "Pass 2",
      message: "Compliance ──► Route Clear [ALLOW_A]",
      tone: "nominal",
    },
    {
      id: "ev-3",
      time: nowTime(),
      stage: "Seat 7",
      message: "3–3 Governance Deadlock ──► Human Tiebreaker Ready",
      tone: "escalation",
    },
  ] as MmoScrollEvent[],
  broadcastThoughts: [
    {
      id: "th-1",
      seatId: "gemini",
      speaker: "Gemini · Agentic Ops",
      time: nowTime(),
      text: "Decisions API Pass 1 calibrated at 0.96 confidence with zero output tokens; adaptive image triage standing by.",
    },
    {
      id: "th-2",
      seatId: "claude-opus",
      speaker: "Claude / Opus · CTO",
      time: nowTime(),
      text: "Public repo hygiene verified: zero LAN IPs, zero committed keys, Lane B negative prompts stay strictly gitignored.",
    },
    {
      id: "th-3",
      seatId: "muse",
      speaker: "Muse · Legacy Guardian",
      time: nowTime(),
      text: "Holo-shield active on Seat #1. All 7 rigged VRM humanoids verified under 5 MB budget.",
    },
  ] as BroadcastThought[],
  sceneStats: {
    fps: 0,
    triangles: 0,
    drawCalls: 0,
    avatarsLoaded: 0,
  },
});

let eventCounter = 10;

export function pushMmoEvent(stage: string, message: string, tone: LoomTone = "nominal") {
  eventCounter += 1;
  sanctuaryStore.mmoScroll.unshift({
    id: `ev-${eventCounter}`,
    time: nowTime(),
    stage,
    message,
    tone,
  });
  if (sanctuaryStore.mmoScroll.length > 24) {
    sanctuaryStore.mmoScroll.length = 24;
  }
}

export function pushBroadcastThought(seatId: SanctuarySeatId, text: string) {
  const seat = SANCTUARY_SEATS.find((s) => s.id === seatId);
  eventCounter += 1;
  sanctuaryStore.broadcastThoughts.unshift({
    id: `th-${eventCounter}`,
    seatId,
    speaker: seat ? `${seat.shortName} · ${seat.role}` : seatId,
    time: nowTime(),
    text,
  });
  if (sanctuaryStore.broadcastThoughts.length > 20) {
    sanctuaryStore.broadcastThoughts.length = 20;
  }
}

export function fireLoomDispatch(params: {
  seatId: SanctuarySeatId;
  tone: LoomTone;
  prop?: ConsolePropKind;
  anim?: AvatarAnimState;
  stageLabel: string;
  summary: string;
  thought?: string;
}) {
  const { seatId, tone, prop, anim = "speaking", stageLabel, summary, thought } = params;
  pushMmoEvent(stageLabel, summary, tone);
  if (thought) pushBroadcastThought(seatId, thought);

  if (seatId !== "joshua") {
    sanctuaryStore.seatAnims[seatId] = anim;
    if (prop) sanctuaryStore.seatProps[seatId] = prop;
    sanctuaryStore.loomArcs.push({
      id: `arc-${++eventCounter}`,
      targetSeat: seatId,
      tone,
      createdAt: performance.now(),
    });
    if (sanctuaryStore.loomArcs.length > 12) sanctuaryStore.loomArcs.shift();
  }

  if (tone === "refusal") {
    sanctuaryStore.skyFlareIntensity = 1.0;
    sanctuaryStore.seatAnims.joshua = "alert";
  } else if (tone === "escalation") {
    sanctuaryStore.seat7EscalationActive = true;
    sanctuaryStore.seatAnims.joshua = "gesturing";
  } else {
    sanctuaryStore.seat7EscalationActive = false;
  }
}

export function deploySwarmAgent(agent: SwarmAgentCard) {
  if (!sanctuaryStore.deployedSwarm.includes(agent.id)) {
    sanctuaryStore.deployedSwarm.unshift(agent.id);
    if (sanctuaryStore.deployedSwarm.length > 12) sanctuaryStore.deployedSwarm.pop();
  }
  sanctuaryStore.focusedSeat = agent.seatId;
  fireLoomDispatch({
    seatId: agent.seatId,
    tone: "nominal",
    prop: agent.prop,
    anim: "typing",
    stageLabel: "Swarm Engine",
    summary: `Deployed ${agent.id} ──► ${agent.seatId} [${agent.division}]`,
    thought: `Swarm specialist "${agent.name}" mounted on console: ${agent.specialty}.`,
  });
}

export function castGovernanceVote(proposalId: string, seatId: SanctuarySeatId, vote: GovernanceVote) {
  const prop = sanctuaryStore.proposals.find((p) => p.id === proposalId);
  if (!prop) return;
  prop.votes[seatId] = vote;
  const tally = evaluateGovernanceVotes(prop.votes);
  if (tally.outcome === "APPROVED" || tally.outcome === "REJECTED") {
    prop.decidedAt = nowTime();
  }
  sanctuaryStore.seat7EscalationActive = tally.tieBreakRequired;

  const tone: LoomTone =
    tally.outcome === "APPROVED" ? "nominal" : tally.outcome === "REJECTED" ? "refusal" : "escalation";
  fireLoomDispatch({
    seatId,
    tone,
    anim: seatId === "joshua" ? "gesturing" : "speaking",
    stageLabel: "Governance 4/7",
    summary: `${seatId} voted ${vote.toUpperCase()} · ${tally.summary}`,
    thought: `Recorded ${vote.toUpperCase()} ballot on "${prop.title}" (${tally.approve} Approve / ${tally.reject} Reject).`,
  });
}

export async function refreshFleetTelemetry(): Promise<void> {
  try {
    const res = await fetch("/api/telemetry/nodes", { cache: "no-store" });
    if (!res.ok) return;
    const data = (await res.json()) as { nodes?: FleetNodeState[] };
    if (Array.isArray(data.nodes) && data.nodes.length === 3) {
      sanctuaryStore.fleetNodes = data.nodes;
    }
  } catch {
    // Keep local default state if server middleware is unavailable in static preview.
  }
}

export async function toggleFleetBreaker(nodeId: FleetNodeId, action: "trip" | "reset"): Promise<void> {
  const idx = sanctuaryStore.fleetNodes.findIndex((n) => n.id === nodeId);
  if (idx === -1) return;
  sanctuaryStore.fleetNodes[idx] =
    action === "trip" ? tripNodeBreaker(sanctuaryStore.fleetNodes[idx]) : resetNodeBreaker(sanctuaryStore.fleetNodes[idx]);

  const node = sanctuaryStore.fleetNodes[idx];
  pushMmoEvent(
    "Electrician Mode",
    action === "trip"
      ? `BREAKER TRIPPED ──► ${node.label} (conduit amber fault)`
      : `BREAKER RESET ──► ${node.label} restored [${node.latencyMs}ms]`,
    action === "trip" ? "escalation" : "nominal",
  );
  pushBroadcastThought(
    "codex",
    action === "trip"
      ? `${node.label} service heartbeat dropped — breaker tripped to protect busbar.`
      : `${node.label} breaker closed cleanly; compute pulse stream resumed.`,
  );

  try {
    await fetch("/api/telemetry/breakers", {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Mission-OS": "window-cards" },
      body: JSON.stringify({ id: nodeId, action }),
    });
  } catch {
    // Local optimistic update remains consistent even in static preview.
  }
}

export function cycleBrbLine() {
  sanctuaryStore.brbLineIndex = (sanctuaryStore.brbLineIndex + 1) % TROLLZ_BRB_LINES.length;
}
