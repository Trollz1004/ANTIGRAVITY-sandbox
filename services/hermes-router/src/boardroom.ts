/**
 * boardroom — typed seat adapters for the ClawX 7-seat boardroom.
 *
 * ClawX has exactly seven seats. Six are AI seats and each one owns its own
 * provider lane: no seat shares another seat's adapter, credential or model.
 * Seat 7 is the sole human authority and the only tie-breaker.
 *
 * Nothing in this module is wired to a provider. A live adapter must implement
 * `SeatAdapter` and be registered explicitly; the factory throws instead of
 * silently falling back to a demo adapter or to a neighbouring lane. The
 * deterministic demo adapter exists only for the workbench's simulation, and
 * every ballot it returns is labelled `transport: "demo"`.
 */

export type SeatId =
  | "claude-fable"
  | "gemini-carbon"
  | "perplexity"
  | "grok"
  | "openai-codex"
  | "muse"
  | "joshua-human";

export type Vote = "green" | "red" | "abstain";

export type SeatKind = "ai" | "human";

/** Seat ids that may hold an AI ballot; seat 7 is never one of them. */
export type AiSeatId = Exclude<SeatId, "joshua-human">;

export type LaneProvider = "anthropic" | "google" | "perplexity" | "xai" | "openai" | "muse" | "human";

export type LaneApi =
  | "anthropic-messages"
  | "google-generateContent"
  | "openai-chat-completions"
  | "human-console";

export interface SeatLane {
  /** Stable id of the official lane this seat is allowed to use. */
  id: string;
  provider: LaneProvider;
  /** Official product name of the lane. */
  product: string;
  api: LaneApi;
  model: string;
  /** Name of the credential environment variable only; never a value. */
  envVar: string | null;
  baseUrl: string | null;
}

export type SeatAuthority = "voter" | "sole-human-authority";

export interface BoardroomSeat {
  id: SeatId;
  seat: number;
  name: string;
  /** What the seat is shown as on the deck, e.g. "Claude (Fable)". */
  modelLabel: string;
  kind: SeatKind;
  authority: SeatAuthority;
  lane: SeatLane;
}

export interface Proposal {
  id: string;
  title: string;
  question: string;
  /** Non-secret context handed to every seat; redacted before display. */
  context: string;
}

export type SeatTransport = "live" | "demo";

export interface SeatBallot {
  seatId: SeatId;
  vote: Vote;
  rationale: string;
  transport: SeatTransport;
  /** True only for the human seat's explicitly confirmed tie-break ballot. */
  humanConfirmed: boolean;
}

export interface VoteContext {
  proposal: Proposal;
  /** Mirrors the workbench Reduced Motion switch; adapters must not animate. */
  motion: boolean;
}

export interface SeatAdapter {
  readonly seatId: SeatId;
  readonly laneId: string;
  readonly transport: SeatTransport;
  vote(context: VoteContext): Promise<SeatBallot>;
}

export class AdapterNotWiredError extends Error {
  constructor(seatId: SeatId, lane: string, envVar: string | null) {
    super(
      `seat ${seatId} lane ${lane} has no live adapter` +
        (envVar ? ` (credential name ${envVar} is never read by the workbench)` : ""),
    );
    this.name = "AdapterNotWiredError";
  }
}

export class LaneMismatchError extends Error {
  constructor(seatId: SeatId, laneId: string) {
    super(`seat ${seatId} may only vote through its own lane, not ${laneId}`);
    this.name = "LaneMismatchError";
  }
}

export class HumanSeatError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "HumanSeatError";
  }
}

const LANES: Record<LaneProvider, SeatLane> = {
  anthropic: {
    id: "anthropic-claude",
    provider: "anthropic",
    product: "Anthropic Claude",
    api: "anthropic-messages",
    model: "claude-sonnet-4-5",
    envVar: "ANTHROPIC_API_KEY",
    baseUrl: "https://api.anthropic.com/v1/messages",
  },
  google: {
    id: "google-gemini",
    provider: "google",
    product: "Google Gemini",
    api: "google-generateContent",
    model: "gemini-2.5-pro",
    envVar: "GEMINI_API_KEY",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/models",
  },
  perplexity: {
    id: "perplexity-sonar",
    provider: "perplexity",
    product: "Perplexity",
    api: "openai-chat-completions",
    model: "sonar-pro",
    envVar: "PERPLEXITY_API_KEY",
    baseUrl: "https://api.perplexity.ai/chat/completions",
  },
  xai: {
    id: "xai-grok",
    provider: "xai",
    product: "xAI Grok",
    api: "openai-chat-completions",
    model: "grok-4",
    envVar: "XAI_API_KEY",
    baseUrl: "https://api.x.ai/v1/chat/completions",
  },
  openai: {
    id: "openai-codex",
    provider: "openai",
    product: "OpenAI Codex",
    api: "openai-chat-completions",
    model: "gpt-5-codex",
    envVar: "OPENAI_API_KEY",
    baseUrl: "https://api.openai.com/v1/chat/completions",
  },
  muse: {
    id: "muse-reasoning",
    provider: "muse",
    product: "Muse",
    api: "openai-chat-completions",
    model: "muse-2",
    envVar: "MUSE_API_KEY",
    baseUrl: "https://api.muse.ai/v1/chat/completions",
  },
  human: {
    id: "human-joshua",
    provider: "human",
    product: "Seat 7 human console",
    api: "human-console",
    model: "none — human operator",
    envVar: null,
    baseUrl: null,
  },
};

/** The seven official seats, in seating order. */
export const BOARDROOM_SEATS: readonly BoardroomSeat[] = [
  {
    id: "claude-fable",
    seat: 1,
    name: "Claude",
    modelLabel: "Claude (Fable)",
    kind: "ai",
    authority: "voter",
    lane: LANES.anthropic,
  },
  {
    id: "gemini-carbon",
    seat: 2,
    name: "Google Gemini",
    modelLabel: "Google Gemini (Carbon)",
    kind: "ai",
    authority: "voter",
    lane: LANES.google,
  },
  {
    id: "perplexity",
    seat: 3,
    name: "Perplexity",
    modelLabel: "Perplexity",
    kind: "ai",
    authority: "voter",
    lane: LANES.perplexity,
  },
  {
    id: "grok",
    seat: 4,
    name: "Grok",
    modelLabel: "Grok",
    kind: "ai",
    authority: "voter",
    lane: LANES.xai,
  },
  {
    id: "openai-codex",
    seat: 5,
    name: "OpenAI Codex",
    modelLabel: "OpenAI Codex",
    kind: "ai",
    authority: "voter",
    lane: LANES.openai,
  },
  {
    id: "muse",
    seat: 6,
    name: "Muse",
    modelLabel: "Muse (replaces Manus)",
    kind: "ai",
    authority: "voter",
    lane: LANES.muse,
  },
  {
    id: "joshua-human",
    seat: 7,
    name: "Joshua Coleman",
    modelLabel: "Joshua Coleman — Seat 7",
    kind: "human",
    authority: "sole-human-authority",
    lane: LANES.human,
  },
];

/** Proposals used by the demo deck. No provider sees these. */
export const DEMO_PROPOSALS: readonly Proposal[] = [
  {
    id: "mission-os-sprint",
    title: "Sprint 1 of the 3D Mission OS",
    question: "Approve sprint 1 of the 3D Mission OS with the plan lock and branch protection in place?",
    context: "Hermes plan mode holds mutating tools; the roster caps each task at 1 primary + 2 companions.",
  },
  {
    id: "ewaste-intake-pilot",
    title: "E-waste intake pilot",
    question: "Approve the e-waste intake pilot with a single tracked intake lane?",
    context: "Intake stays inside the SFW mission scope; no third-party platform data is ingested.",
  },
  {
    id: "lightx2v-avatar-mount",
    title: "Mount the LightX2V avatar",
    question: "Mount the LightX2V holographic avatar in the pedestal today?",
    context: "Gate reports mounted 0 / blocked 1: no SHA-256 and no Fable sign-off recorded.",
  },
];

const DEMO_SCRIPTS: Record<string, Record<AiSeatId, { vote: Vote; rationale: string }>> = {
  "mission-os-sprint": {
    "claude-fable": {
      vote: "green",
      rationale: "Plan lock plus one primary role per task is the review shape I can sign.",
    },
    "gemini-carbon": {
      vote: "green",
      rationale: "Scope is bounded and the roster evidence is reproducible from the captured reports.",
    },
    perplexity: {
      vote: "red",
      rationale: "I could not find a published runtime trace for the tablet view, so I abstain from approval.",
    },
    grok: {
      vote: "green",
      rationale: "Two-command reproduction on a clean machine is a real bar, and the handoff meets it.",
    },
    "openai-codex": {
      vote: "red",
      rationale: "The 3D core has no host-side test yet; wire one before calling the sprint green.",
    },
    muse: {
      vote: "abstain",
      rationale: "No position: the seat joined after this sprint's scope was frozen.",
    },
  },
  "ewaste-intake-pilot": {
    "claude-fable": {
      vote: "green",
      rationale: "Single intake lane keeps the custody chain auditable.",
    },
    "gemini-carbon": {
      vote: "green",
      rationale: "The pilot stays inside the mission scope and stores no third-party platform data.",
    },
    perplexity: {
      vote: "green",
      rationale: "Intake volume assumptions are conservative and cited.",
    },
    grok: {
      vote: "red",
      rationale: "No dry-run evidence for the intake form itself; show one before piloting.",
    },
    "openai-codex": {
      vote: "red",
      rationale: "The importer has no failure-path test, so a bad row could stall the lane.",
    },
    muse: {
      vote: "red",
      rationale: "Custody is documented but the rollback path is not.",
    },
  },
  "lightx2v-avatar-mount": {
    "claude-fable": {
      vote: "red",
      rationale: "The gate is closed on purpose: no SHA-256 and no sign-off are recorded.",
    },
    "gemini-carbon": {
      vote: "red",
      rationale: "Mounted 0 / blocked 1 is the honest state; mounting now would fake a green.",
    },
    perplexity: {
      vote: "red",
      rationale: "Licence is MIT, not the Apache-2.0 the order assumed; that needs a decision first.",
    },
    grok: {
      vote: "red",
      rationale: "An unsigned avatar is an unverified asset, so it stays off the pedestal.",
    },
    "openai-codex": {
      vote: "red",
      rationale: "The gate tests pass 8/8, which is exactly why bypassing the gate would be wrong.",
    },
    muse: {
      vote: "green",
      rationale: "Staging art in a closed gate is harmless; the gate, not the seat, decides the mount.",
    },
  },
};

export function findSeat(seatId: SeatId): BoardroomSeat {
  const seat = BOARDROOM_SEATS.find((entry) => entry.id === seatId);
  if (!seat) throw new HumanSeatError(`unknown seat: ${seatId}`);
  return seat;
}

/** Structural invariants of the board. Throws instead of returning a bad board. */
export function assertSeatSet(seats: readonly BoardroomSeat[] = BOARDROOM_SEATS): void {
  if (seats.length !== 7) throw new HumanSeatError(`boardroom needs 7 seats, got ${seats.length}`);
  const ai = seats.filter((seat) => seat.kind === "ai");
  const human = seats.filter((seat) => seat.kind === "human");
  if (ai.length !== 6 || human.length !== 1) {
    throw new HumanSeatError(`boardroom needs 6 AI seats and 1 human seat, got ${ai.length}/${human.length}`);
  }
  if (human[0].seat !== 7 || human[0].authority !== "sole-human-authority") {
    throw new HumanSeatError("seat 7 must be the sole human authority");
  }
  const laneIds = new Set(seats.map((seat) => seat.lane.id));
  if (laneIds.size !== seats.length) throw new LaneMismatchError("joshua-human", "two seats share one lane");
  const providers = new Set(seats.map((seat) => seat.lane.provider));
  if (providers.size !== seats.length) throw new LaneMismatchError("joshua-human", "two seats share one provider");
  for (const seat of seats) {
    if (seat.kind === "ai" && !seat.lane.envVar) {
      throw new LaneMismatchError(seat.id, "an AI seat without a credential name");
    }
    if (seat.kind === "ai" && seat.lane.envVar && !/^[A-Z][A-Z0-9_]*$/.test(seat.lane.envVar)) {
      throw new LaneMismatchError(seat.id, "credential names are env-var names only");
    }
  }
}

/** A lane that has no adapter yet: every call is refused, never faked. */
export function createNotWiredAdapter(seatId: SeatId): SeatAdapter {
  const seat = findSeat(seatId);
  return {
    seatId: seat.id,
    laneId: seat.lane.id,
    transport: "live",
    async vote() {
      throw new AdapterNotWiredError(seat.id, seat.lane.id, seat.lane.envVar);
    },
  };
}

/**
 * Deterministic demo adapter. It never reads a credential, never performs I/O
 * and never returns a ballot whose `transport` is anything but "demo".
 */
export function createDemoAdapter(seatId: SeatId, proposalId: string): SeatAdapter {
  const seat = findSeat(seatId);
  if (seat.kind === "human") {
    throw new HumanSeatError("seat 7 is human: only an operator-confirmed tie-break can be cast, never a demo adapter");
  }
  const script = DEMO_SCRIPTS[proposalId];
  if (!script) throw new HumanSeatError(`no demo script for proposal ${proposalId}`);
  return {
    seatId: seat.id,
    laneId: seat.lane.id,
    transport: "demo",
    async vote() {
      const entry = script[seat.id as AiSeatId];
      return {
        seatId: seat.id,
        vote: entry.vote,
        rationale: redactStream(entry.rationale),
        transport: "demo",
        humanConfirmed: false,
      };
    },
  };
}

/** The public factory. A live seat has no adapter, so asking for one throws. */
export function seatAdapter(seatId: SeatId, transport: SeatTransport, proposalId: string): SeatAdapter {
  const seat = findSeat(seatId);
  if (transport === "demo") return createDemoAdapter(seat.id, proposalId);
  if (seat.kind === "human") {
    throw new HumanSeatError("seat 7 has no automated adapter; use an operator-confirmed tie-break");
  }
  return createNotWiredAdapter(seat.id);
}

export interface TieBreak {
  seatId: "joshua-human";
  vote: "green" | "red";
  /** A human must confirm; the demo deck sets this only in simulation. */
  operatorConfirmed: boolean;
}

export interface Tally {
  green: number;
  red: number;
  abstain: number;
  /** AI seats that produced a ballot. */
  cast: number;
  /** Ballots are counted only when all six AI seats voted. */
  complete: boolean;
}

export type DecisionStatus = "green" | "red" | "awaiting-human" | "rejected";

export interface Decision {
  status: DecisionStatus;
  reason: string;
  humanTieBreakRequired: boolean;
  tieBreakUsed: boolean;
}

export function tally(ballots: readonly SeatBallot[]): Tally {
  const aiBallots = ballots.filter((ballot) => findSeat(ballot.seatId).kind === "ai");
  const green = aiBallots.filter((ballot) => ballot.vote === "green").length;
  const red = aiBallots.filter((ballot) => ballot.vote === "red").length;
  const abstain = aiBallots.filter((ballot) => ballot.vote === "abstain").length;
  return { green, red, abstain, cast: aiBallots.length, complete: aiBallots.length === 6 };
}

export function decide(counted: Tally, tieBreak?: TieBreak): Decision {
  const base = { humanTieBreakRequired: false, tieBreakUsed: false };
  if (!counted.complete) {
    return { ...base, status: "rejected", reason: `incomplete board: ${counted.cast}/6 AI ballots` };
  }
  if (counted.green > counted.red) {
    if (tieBreak) {
      return { ...base, status: "rejected", reason: "seat 7 cannot vote on a proposal with a clear majority" };
    }
    return { ...base, status: "green", reason: `${counted.green} green to ${counted.red} red` };
  }
  if (counted.red > counted.green) {
    if (tieBreak) {
      return { ...base, status: "rejected", reason: "seat 7 cannot vote on a proposal with a clear majority" };
    }
    return { ...base, status: "red", reason: `${counted.red} red to ${counted.green} green` };
  }
  if (!tieBreak) {
    return {
      ...base,
      status: "awaiting-human",
      humanTieBreakRequired: true,
      reason: `${counted.green}/${counted.red} tie — only seat 7 may break it`,
    };
  }
  if (tieBreak.seatId !== "joshua-human" || !tieBreak.operatorConfirmed) {
    return { ...base, status: "rejected", reason: "the tie-break needs seat 7 and an operator confirmation" };
  }
  return {
    humanTieBreakRequired: true,
    tieBreakUsed: true,
    status: tieBreak.vote,
    reason: `${counted.green}/${counted.red} tie broken by seat 7 (${tieBreak.vote})`,
  };
}

const SECRET_SHAPES: ReadonlyArray<readonly [RegExp, string]> = [
  [/gh[pousr]_[A-Za-z0-9]{16,}/g, "gh*_«redacted»"],
  [/github_pat_[A-Za-z0-9_]{20,}/g, "github_pat_«redacted»"],
  [/apikey_[A-Za-z0-9_-]{8,}/g, "apikey_«redacted»"],
  [/Bearer\s+[A-Za-z0-9._-]{12,}/g, "Bearer «redacted»"],
  [/sk-[A-Za-z0-9]{16,}/g, "sk-«redacted»"],
];

/**
 * Stream-safe redaction for anything a seat returns. Applied on the adapter
 * boundary so a rationale can never carry a credential into the deck or logs.
 */
export function redactStream(text: string): string {
  return SECRET_SHAPES.reduce((acc, [pattern, replacement]) => acc.replace(pattern, replacement), text);
}

/** The exact ballot a human tie-break produces; only the deck may call this. */
export function humanTieBreakBallot(vote: "green" | "red", operatorConfirmed: boolean): SeatBallot {
  return {
    seatId: "joshua-human",
    vote,
    rationale: operatorConfirmed
      ? "Seat 7 tie-break confirmed by the operator on the record."
      : "Unconfirmed seat 7 tie-break (simulation only).",
    transport: "demo",
    humanConfirmed: operatorConfirmed,
  };
}
