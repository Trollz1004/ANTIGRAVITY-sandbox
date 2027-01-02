import { test } from "node:test";
import assert from "node:assert/strict";
import {
  STATUS_VIEW,
  statusView,
  pickStands,
  standOverflow,
  WIRE_LABELS,
  wireBoxes,
  counterFor,
  queueFor,
  signText,
  clampProgress,
  cardVariant,
  draftLines,
  copyBlocked,
  ticketCopy,
  AB_VARIANTS,
  sortJobsForWorld,
} from "./rules.ts";
import type { DraftEvent, JobEvent, SpeechEvent } from "./types.ts";

function job(partial: Partial<JobEvent> & Pick<JobEvent, "id" | "status">): JobEvent {
  return {
    title: `Job ${partial.id}`,
    step: "asked",
    progress: 0,
    started: null,
    finished: null,
    result: null,
    proof: "",
    error: null,
    message: "",
    ...partial,
  };
}

test("status words, shapes and colors are fixed for every job state", () => {
  assert.equal(statusView("todo").word, "Next");
  assert.equal(statusView("working").word, "Working");
  assert.equal(statusView("needs-ok").word, "Needs your yes");
  assert.equal(statusView("kept").word, "Kept");
  assert.equal(statusView("failed").word, "Stopped");
  assert.equal(statusView("stopped").word, "Stopped");
  assert.equal(statusView("working").color, "#4470F2");
  assert.equal(statusView("needs-ok").color, "#F6C453");
  assert.equal(statusView("kept").color, "#63CDC4");
  assert.equal(statusView("failed").color, "#FF8B78");
  assert.equal(statusView("stopped").color, "#FF8B78");
  for (const key of Object.keys(STATUS_VIEW)) {
    const view = statusView(key as JobEvent["status"]);
    assert.ok(view.word.length > 0, "word");
    assert.ok(view.shape.length > 0, "shape");
    assert.ok(view.color.startsWith("#"), "color");
  }
  const shapes = new Set(["todo", "working", "needs-ok", "kept", "failed"].map((k) => statusView(k as JobEvent["status"]).shape));
  assert.equal(shapes.size, 5, "each state has its own shape");
});

test("the world stands take needs-ok, then working, then next, and keep list order", () => {
  const jobs = [
    job({ id: "t1", status: "todo" }),
    job({ id: "k1", status: "kept" }),
    job({ id: "n1", status: "needs-ok" }),
    job({ id: "w1", status: "working" }),
    job({ id: "t2", status: "todo" }),
    job({ id: "f1", status: "failed" }),
    job({ id: "n2", status: "needs-ok" }),
  ];
  const sorted = sortJobsForWorld(jobs);
  assert.deepEqual(sorted.map((j) => j.id), ["n1", "n2", "w1", "t1", "t2", "k1", "f1"]);
  assert.deepEqual(pickStands(jobs).map((j) => j.id), ["n1", "n2", "w1", "t1"]);
  assert.equal(standOverflow(jobs), 3);
});

test("stand overflow is counted in words and empty list gives zero", () => {
  assert.equal(standOverflow([]), 0);
  assert.equal(standOverflow([job({ id: "a", status: "todo" })]), 0);
  assert.equal(standOverflow([1, 2, 3, 4].map((n) => job({ id: `j${n}`, status: "todo" }))), 0);
  assert.equal(standOverflow([1, 2, 3, 4, 5].map((n) => job({ id: `j${n}`, status: "todo" }))), 1);
});

test("wire boxes use the five fixed labels and the exact tones per job event", () => {
  assert.deepEqual(WIRE_LABELS, ["You asked", "The plan", "Make it", "Check it", "Your yes"]);
  assert.deepEqual(wireBoxes(null).map((b) => b.tone), ["idle", "idle", "idle", "idle", "idle"]);

  const working = wireBoxes(job({ id: "w", status: "working", step: "make" }));
  assert.deepEqual(working.map((b) => b.tone), ["done", "done", "active", "idle", "idle"]);
  assert.equal(working[2].note, "");

  const needs = wireBoxes(job({ id: "n", status: "needs-ok", step: "yes", progress: 1 }));
  assert.deepEqual(needs.map((b) => b.tone), ["done", "done", "done", "done", "active"]);

  const kept = wireBoxes(job({ id: "k", status: "kept", step: "yes", progress: 1 }));
  assert.deepEqual(kept.map((b) => b.tone), ["done", "done", "done", "done", "done"]);

  const failed = wireBoxes(job({ id: "f", status: "failed", step: "check", error: "boom" }));
  assert.deepEqual(failed.map((b) => b.tone), ["done", "done", "done", "failed", "idle"]);
  assert.equal(failed[3].note, "Stopped here");

  const stopped = wireBoxes(job({ id: "s", status: "stopped", step: "make" }));
  assert.deepEqual(stopped.map((b) => b.tone), ["done", "done", "failed", "idle", "idle"]);
  assert.equal(stopped[2].note, "Stopped here");

  const todo = wireBoxes(job({ id: "t", status: "todo", step: "asked" }));
  assert.deepEqual(todo.map((b) => b.tone), ["active", "idle", "idle", "idle", "idle"]);
});

test("the live counter counts only what the job events report", () => {
  const jobs = [
    job({ id: "a", status: "working" }),
    job({ id: "b", status: "working" }),
    job({ id: "c", status: "needs-ok" }),
    job({ id: "d", status: "todo" }),
    job({ id: "e", status: "todo" }),
    job({ id: "f", status: "todo" }),
    job({ id: "g", status: "kept" }),
    job({ id: "h", status: "failed" }),
  ];
  assert.deepEqual(counterFor(jobs), { working: 2, needs: 1, next: 3 });
  assert.deepEqual(counterFor([]), { working: 0, needs: 0, next: 0 });
});

test("the queue shows the active job and waiting jobs marked Next", () => {
  const jobs = [
    job({ id: "t1", status: "todo" }),
    job({ id: "w1", status: "working", progress: 0.4 }),
    job({ id: "w2", status: "working", progress: 0.1 }),
    job({ id: "t2", status: "todo" }),
    job({ id: "n1", status: "needs-ok", progress: 1 }),
  ];
  const queue = queueFor(jobs);
  assert.equal(queue.active?.id, "w1");
  assert.deepEqual(queue.waiting.map((j) => j.id), ["t1", "t2"]);
  const noWorking = queueFor([job({ id: "n", status: "needs-ok", progress: 1 }), job({ id: "t", status: "todo" })]);
  assert.equal(noWorking.active?.id, "n");
  assert.equal(queueFor([]).active, null);
});

test("progress is clamped to the reported number, never invented", () => {
  assert.equal(clampProgress(0.42), 0.42);
  assert.equal(clampProgress(0), 0);
  assert.equal(clampProgress(1), 1);
  assert.equal(clampProgress(-0.3), 0);
  assert.equal(clampProgress(1.8), 1);
  assert.equal(clampProgress(Number.NaN), 0);
});

test("the red-haired sign follows speech and the waiting yes", () => {
  const speech = (state: SpeechEvent["state"]): SpeechEvent => ({
    state,
    caption: "",
    mood: "work",
    face: "calm",
    plain: true,
    getMouth: () => ({ shape: "rest", weight: 0 }),
  });
  assert.equal(signText(speech("idle"), []), "HI!");
  assert.equal(signText(speech("thinking"), []), "THINKING");
  assert.equal(signText(speech("speaking"), []), "WORKING");
  assert.equal(signText(speech("idle"), [job({ id: "n", status: "needs-ok" })]), "I NEED YOUR YES");
  assert.equal(signText(speech("stopped"), [job({ id: "n", status: "needs-ok" })]), "STOPPED LOOK HERE");
  assert.equal(signText(null, [job({ id: "n", status: "needs-ok" })]), "I NEED YOUR YES");
  assert.equal(signText(null, []), "HI!");
});

test("the job card A/B switch reads only ?card=", () => {
  assert.deepEqual(AB_VARIANTS, ["a", "b"]);
  assert.equal(cardVariant(""), "a");
  assert.equal(cardVariant("?card=a"), "a");
  assert.equal(cardVariant("?card=b"), "b");
  assert.equal(cardVariant("?card=B"), "a");
  assert.equal(cardVariant("?view=stream&card=b"), "b");
});

test("the approve card keeps the exact words and line order", () => {
  const draft: DraftEvent = {
    exactWords: "Make the  picture card\nshow my own art.  ",
    lines: [
      { label: "Goal", text: "A picture card" },
      { label: "Show or Make", text: "Make it" },
      { label: "Easy to see", text: "Open Home" },
      { label: "Leave alone", text: "Other pages" },
      { label: "Done when", text: "Cards show" },
      { label: "I guessed", text: "Which picture" },
    ],
    question: "Which picture?",
    tickets: { leftHand: "left ticket words", rightHand: "right ticket words" },
    blockedWords: [],
  };
  assert.equal(draftLines(draft)[0].label, "Goal");
  assert.deepEqual(draftLines(draft).map((l) => l.label), [
    "Goal",
    "Show or Make",
    "Easy to see",
    "Leave alone",
    "Done when",
    "I guessed",
  ]);
  assert.equal(draft.exactWords, "Make the  picture card\nshow my own art.  ");
  assert.equal(copyBlocked(draft), false);
  assert.equal(ticketCopy(draft, "left"), "left ticket words");
  assert.equal(ticketCopy({ ...draft, tickets: null }, "left"), null);
  const blocked = { ...draft, blockedWords: ["secret"] };
  assert.equal(copyBlocked(blocked), true);
  assert.equal(ticketCopy(blocked, "right"), null, "flagged words stop the copy");
});
