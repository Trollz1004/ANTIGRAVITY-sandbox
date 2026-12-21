/**
 * Exact 7-Seat Sanctuary Cast, Variant Carousel Presets & 4/7 Governance Rules.
 *
 * 6 AI (Even) + 1 Human (Odd) = 7 Total | 4/7 Majority rule.
 */

export type SanctuarySeatId =
  | "muse"
  | "claude-opus"
  | "gemini"
  | "perplexity"
  | "grok"
  | "codex"
  | "joshua";

export type AvatarAnimState = "idle" | "typing" | "gesturing" | "speaking" | "alert";
export type ConsolePropKind = "shield" | "code" | "scroll" | "vision" | "vault" | "idle";
export type GovernanceVote = "approve" | "reject" | "pending";

export interface SanctuarySeatSpec {
  seatNumber: number;
  id: SanctuarySeatId;
  name: string;
  shortName: string;
  role: string;
  kind: "ai" | "human";
  accentHex: string;
  coatHex: string;
  trimHex: string;
  angleDeg: number;
  radius: number;
  elevation: number;
  defaultProp: ConsolePropKind;
  chimeHz: number;
  nodeId: "alienware" | "t5500" | "studio-4070ti";
  signatureDetail: string;
}

export const SANCTUARY_SEATS: readonly SanctuarySeatSpec[] = [
  {
    seatNumber: 1,
    id: "muse",
    name: "Muse / Legacy Guardian",
    shortName: "Muse",
    role: "Legacy Guardian & Holo-Shield",
    kind: "ai",
    accentHex: "#3b82f6",
    coatHex: "#1b2842",
    trimHex: "#60a5fa",
    angleDeg: -150,
    radius: 5.3,
    elevation: 0,
    defaultProp: "shield",
    chimeHz: 392.0, // G4
    nodeId: "t5500",
    signatureDetail: "Rotating blue holo-shield console",
  },
  {
    seatNumber: 2,
    id: "claude-opus",
    name: "Claude / Opus",
    shortName: "Claude",
    role: "CTO / Architect",
    kind: "ai",
    accentHex: "#f97316",
    coatHex: "#2d211b",
    trimHex: "#fb923c",
    angleDeg: -95,
    radius: 5.3,
    elevation: 0,
    defaultProp: "vault",
    chimeHz: 440.0, // A4
    nodeId: "studio-4070ti",
    signatureDetail: "Warm orange architecture console",
  },
  {
    seatNumber: 3,
    id: "gemini",
    name: "Gemini",
    shortName: "Gemini",
    role: "Agentic Ops & Decisions API",
    kind: "ai",
    accentHex: "#38bdf8",
    coatHex: "#142734",
    trimHex: "#7fd4ff",
    angleDeg: -35,
    radius: 5.3,
    elevation: 0,
    defaultProp: "vision",
    chimeHz: 523.25, // C5
    nodeId: "studio-4070ti",
    signatureDetail: "Ice-cyan Decisions & vision console",
  },
  {
    seatNumber: 4,
    id: "perplexity",
    name: "Perplexity / Comet",
    shortName: "Perplexity",
    role: "Lead Technical Architect",
    kind: "ai",
    accentHex: "#34d399",
    coatHex: "#152b24",
    trimHex: "#5ce6a0",
    angleDeg: 35,
    radius: 5.3,
    elevation: 0,
    defaultProp: "scroll",
    chimeHz: 587.33, // D5
    nodeId: "alienware",
    signatureDetail: "Emerald research & blueprint console",
  },
  {
    seatNumber: 5,
    id: "grok",
    name: "Grok",
    shortName: "Grok",
    role: "Adversarial Research",
    kind: "ai",
    accentHex: "#ef4444",
    coatHex: "#2f191d",
    trimHex: "#f87171",
    angleDeg: 95,
    radius: 5.3,
    elevation: 0,
    defaultProp: "vault",
    chimeHz: 659.25, // E5
    nodeId: "alienware",
    signatureDetail: "Crimson adversarial red-team console",
  },
  {
    seatNumber: 6,
    id: "codex",
    name: "Codex",
    shortName: "Codex",
    role: "MCP Keyholder",
    kind: "ai",
    accentHex: "#a855f7",
    coatHex: "#241b35",
    trimHex: "#c084fc",
    angleDeg: 150,
    radius: 5.3,
    elevation: 0,
    defaultProp: "code",
    chimeHz: 783.99, // G5
    nodeId: "t5500",
    signatureDetail: "Purple MCP keyholder terminal",
  },
  {
    seatNumber: 7,
    id: "joshua",
    name: "Joshua (Seat 7)",
    shortName: "Joshua",
    role: "Founder & Sole Human Tiebreaker",
    kind: "human",
    accentHex: "#ffc44d",
    coatHex: "#1c2026",
    trimHex: "#c87d4b",
    angleDeg: 0,
    radius: 0,
    elevation: 0.72,
    defaultProp: "idle",
    chimeHz: 220.0, // Seat 7 Gong fundamental
    nodeId: "studio-4070ti",
    signatureDetail: "Elevated central dais · beard, black cap, glasses, gaming headset",
  },
];

export interface AvatarVariantPreset {
  id: string;
  label: string;
  outfitNote: string;
  coatTintHex: string;
  accentOverrideHex: string | null;
  copperTrim: boolean;
  visorGlowBoost: number;
  happyBias: number;
  accessory: "standard-headset" | "copper-pauldron" | "broadcast-halo" | "stealth-visor";
  energyMultiplier: number;
}

export const AVATAR_VARIANTS: readonly AvatarVariantPreset[] = [
  {
    id: "operator-standard",
    label: "Operator Standard",
    outfitNote: "High-collar carbon studio jacket & calibrated seat visor",
    coatTintHex: "#1e232c",
    accentOverrideHex: null,
    copperTrim: false,
    visorGlowBoost: 1.0,
    happyBias: 0.15,
    accessory: "standard-headset",
    energyMultiplier: 1.0,
  },
  {
    id: "salvage-engineer",
    label: "Salvage Engineer",
    outfitNote: "Brushed copper shoulder guards, recycler field coat & amber optics",
    coatTintHex: "#2d231a",
    accentOverrideHex: "#c87d4b",
    copperTrim: true,
    visorGlowBoost: 1.25,
    happyBias: 0.25,
    accessory: "copper-pauldron",
    energyMultiplier: 1.15,
  },
  {
    id: "stream-rage-baiter",
    label: "Stream Rage-Baiter Showtime",
    outfitNote: "High-contrast stream jacket, animated broadcast halo & expressive banter",
    coatTintHex: "#2b1628",
    accentOverrideHex: "#ffc44d",
    copperTrim: false,
    visorGlowBoost: 1.55,
    happyBias: 0.72,
    accessory: "broadcast-halo",
    energyMultiplier: 1.65,
  },
  {
    id: "calm-focus",
    label: "Calm Deep-Work",
    outfitNote: "Obsidian slate coat, low-glare optics & steady console posture",
    coatTintHex: "#13161b",
    accentOverrideHex: "#64748b",
    copperTrim: false,
    visorGlowBoost: 0.65,
    happyBias: 0.05,
    accessory: "stealth-visor",
    energyMultiplier: 0.65,
  },
];

export interface GovernanceProposal {
  id: string;
  title: string;
  summary: string;
  votes: Record<SanctuarySeatId, GovernanceVote>;
  createdAt: string;
  decidedAt?: string;
}

export interface GovernanceTally {
  approve: number;
  reject: number;
  pending: number;
  aiApprove: number;
  aiReject: number;
  aiCast: number;
  totalSeats: number;
  majorityTarget: number;
  outcome: "APPROVED" | "REJECTED" | "AWAITING_SEAT_7" | "VOTING_OPEN";
  tieBreakRequired: boolean;
  summary: string;
}

export function evaluateGovernanceVotes(votes: Record<SanctuarySeatId, GovernanceVote>): GovernanceTally {
  const aiSeats = SANCTUARY_SEATS.filter((s) => s.kind === "ai");
  let aiApprove = 0;
  let aiReject = 0;
  for (const seat of aiSeats) {
    const v = votes[seat.id] ?? "pending";
    if (v === "approve") aiApprove += 1;
    else if (v === "reject") aiReject += 1;
  }
  const humanVote = votes.joshua ?? "pending";
  const approve = aiApprove + (humanVote === "approve" ? 1 : 0);
  const reject = aiReject + (humanVote === "reject" ? 1 : 0);
  const pending = 7 - approve - reject;
  const aiCast = aiApprove + aiReject;

  if (approve >= 4) {
    return {
      approve,
      reject,
      pending,
      aiApprove,
      aiReject,
      aiCast,
      totalSeats: 7,
      majorityTarget: 4,
      outcome: "APPROVED",
      tieBreakRequired: false,
      summary: `Passed ${approve}/7 majority${humanVote === "approve" && aiApprove === 3 ? " (Seat 7 tie-break)" : ""}`,
    };
  }
  if (reject >= 4) {
    return {
      approve,
      reject,
      pending,
      aiApprove,
      aiReject,
      aiCast,
      totalSeats: 7,
      majorityTarget: 4,
      outcome: "REJECTED",
      tieBreakRequired: false,
      summary: `Rejected ${reject}/7 majority${humanVote === "reject" && aiReject === 3 ? " (Seat 7 tie-break)" : ""}`,
    };
  }
  if (aiCast === 6 && aiApprove === 3 && aiReject === 3 && humanVote === "pending") {
    return {
      approve,
      reject,
      pending,
      aiApprove,
      aiReject,
      aiCast,
      totalSeats: 7,
      majorityTarget: 4,
      outcome: "AWAITING_SEAT_7",
      tieBreakRequired: true,
      summary: "3–3 AI deadlock · Seat 7 Joshua tie-breaker required",
    };
  }
  return {
    approve,
    reject,
    pending,
    aiApprove,
    aiReject,
    aiCast,
    totalSeats: 7,
    majorityTarget: 4,
    outcome: "VOTING_OPEN",
    tieBreakRequired: false,
    summary: `Voting open (${approve} approve, ${reject} reject, ${pending} pending · 4/7 needed)`,
  };
}

export const TROLLZ_BRB_LINES: readonly string[] = [
  "Driftcart out of solar power fuel",
  "Searching for the wire stretcher",
  "Checking for blinker fluid",
];
