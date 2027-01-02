import type { DraftEvent, DraftPromptLine, JobEvent, JobStatus, JobStep, SpeechEvent } from "./types.ts";

export type Tone = "done" | "active" | "failed" | "idle";
export type StatusShape = "dot" | "arc" | "diamond" | "check" | "cross";

export interface StatusView {
  word: string;
  shape: StatusShape;
  color: string;
  /** Plain words for screen readers and text fallbacks. */
  tone: "next" | "working" | "needs" | "kept" | "stopped";
}

export const STATUS_VIEW: Record<JobStatus, StatusView> = {
  todo: { word: "Next", shape: "dot", color: "#C9CFEA", tone: "next" },
  working: { word: "Working", shape: "arc", color: "#4470F2", tone: "working" },
  "needs-ok": { word: "Needs your yes", shape: "diamond", color: "#F6C453", tone: "needs" },
  kept: { word: "Kept", shape: "check", color: "#63CDC4", tone: "kept" },
  failed: { word: "Stopped", shape: "cross", color: "#FF8B78", tone: "stopped" },
  stopped: { word: "Stopped", shape: "cross", color: "#FF8B78", tone: "stopped" },
};

export function statusView(status: JobStatus): StatusView {
  return STATUS_VIEW[status];
}

const PRIORITY: Record<JobStatus, number> = {
  "needs-ok": 0,
  working: 1,
  todo: 2,
  kept: 3,
  failed: 4,
  stopped: 4,
};

/** Needs your yes first, then working, then next; finished jobs last. Stable inside a group. */
export function sortJobsForWorld(jobs: JobEvent[]): JobEvent[] {
  return jobs
    .map((job, index) => ({ job, index }))
    .sort((a, b) => PRIORITY[a.job.status] - PRIORITY[b.job.status] || a.index - b.index)
    .map((entry) => entry.job);
}

export const STAND_COUNT = 4;

export function pickStands(jobs: JobEvent[]): JobEvent[] {
  return sortJobsForWorld(jobs).slice(0, STAND_COUNT);
}

/** How many jobs the four stands cannot hold. */
export function standOverflow(jobs: JobEvent[]): number {
  return Math.max(0, jobs.length - STAND_COUNT);
}

export const WIRE_LABELS = ["You asked", "The plan", "Make it", "Check it", "Your yes"] as const;
export const WIRE_STEPS: JobStep[] = ["asked", "plan", "make", "check", "yes"];

export interface WireBox {
  key: JobStep;
  label: string;
  tone: Tone;
  /** "Stopped here" on the tripped box, otherwise empty. */
  note: string;
}

/** Wiring diagram: finished = teal, active = yellow, failed = orange-red "Stopped here". */
export function wireBoxes(job: JobEvent | null): WireBox[] {
  const empty = WIRE_STEPS.map((key, index) => ({ key, label: WIRE_LABELS[index], tone: "idle" as Tone, note: "" }));
  if (!job) return empty;
  if (job.status === "kept") return empty.map((box) => ({ ...box, tone: "done" as Tone }));
  const current = Math.max(0, WIRE_STEPS.indexOf(job.step));
  return empty.map((box, index) => {
    if (index < current) return { ...box, tone: "done" as Tone };
    if (index > current) return box;
    if (job.status === "failed" || job.status === "stopped") {
      return { ...box, tone: "failed" as Tone, note: "Stopped here" };
    }
    return { ...box, tone: "active" as Tone };
  });
}

export interface Counter {
  working: number;
  needs: number;
  next: number;
}

export function counterFor(jobs: JobEvent[]): Counter {
  const count: Counter = { working: 0, needs: 0, next: 0 };
  for (const job of jobs) {
    if (job.status === "working") count.working += 1;
    else if (job.status === "needs-ok") count.needs += 1;
    else if (job.status === "todo") count.next += 1;
  }
  return count;
}

export interface QueueView {
  active: JobEvent | null;
  waiting: JobEvent[];
}

export function queueFor(jobs: JobEvent[]): QueueView {
  const active = jobs.find((job) => job.status === "working") ?? jobs.find((job) => job.status === "needs-ok") ?? null;
  const waiting = jobs.filter((job) => job.status === "todo");
  return { active, waiting };
}

export type SignText = "HI!" | "THINKING" | "WORKING" | "I NEED YOUR YES" | "STOPPED LOOK HERE";

export function signText(speech: SpeechEvent | null, jobs: JobEvent[]): SignText {
  if (speech?.state === "stopped") return "STOPPED LOOK HERE";
  if (jobs.some((job) => job.status === "needs-ok")) return "I NEED YOUR YES";
  if (speech?.state === "thinking") return "THINKING";
  if (speech?.state === "speaking") return "WORKING";
  return "HI!";
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export const AB_VARIANTS = ["a", "b"] as const;
export type CardVariant = (typeof AB_VARIANTS)[number];

/** Only the job card reads ?card=; every other part of the page stays the same. */
export function cardVariant(search: string): CardVariant {
  const value = new URLSearchParams(search).get("card");
  return value === "b" ? "b" : "a";
}

export function draftLines(draft: DraftEvent): DraftPromptLine[] {
  return draft.lines.map((line) => ({ label: line.label, text: line.text }));
}

export function copyBlocked(draft: DraftEvent): boolean {
  return draft.blockedWords.length > 0;
}

/** Text handed to the clipboard for one hand; blocked words stop every copy. */
export function ticketCopy(draft: DraftEvent, side: "left" | "right"): string | null {
  if (!draft.tickets || copyBlocked(draft)) return null;
  const text = side === "left" ? draft.tickets.leftHand : draft.tickets.rightHand;
  return text.trim().length > 0 ? text : null;
}
