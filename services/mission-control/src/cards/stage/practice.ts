import type { DraftEvent, JobEvent, SpeechEvent, VisemeShape } from "./types.ts";
import { VISEMES_15 } from "./looks/params.ts";

/**
 * Practice fixtures. They are shown, clearly labeled "Practice", only while
 * src/cards/work/WorkPanel.vue does not exist yet. Once WorkPanel lands, real
 * props replace them and no fixture in this file is used.
 */
export type FixtureName = "default" | "states" | "empty";

export function fixtureName(search: string): FixtureName {
  const value = new URLSearchParams(search).get("fixture");
  if (value === "states" || value === "empty") return value;
  return "default";
}

const JOB = (job: JobEvent): JobEvent => job;

export function practiceJobs(name: FixtureName = "default"): JobEvent[] {
  if (name === "empty") return [];
  if (name === "states") {
    return [
      JOB({
        id: "p-poster",
        title: "Poster for the night market",
        status: "needs-ok",
        step: "yes",
        progress: 1,
        started: "2027-01-02T18:02:00.000Z",
        finished: null,
        result: "/world/cards/approve.jpg",
        proof: "Rendered a 960 px preview and opened it to check the picture is whole.",
        error: null,
        message: "Ready for your yes.",
      }),
      JOB({
        id: "p-photos",
        title: "Sort the photo folder",
        status: "working",
        step: "make",
        progress: 0.62,
        started: "2027-01-02T18:05:00.000Z",
        finished: null,
        result: null,
        proof: "Copied 15 of 24 photos so far and compared each name.",
        error: null,
        message: "Making a clean copy of 24 photos.",
      }),
      JOB({
        id: "p-banner",
        title: "Night sky banner",
        status: "kept",
        step: "yes",
        progress: 1,
        started: "2027-01-02T17:20:00.000Z",
        finished: "2027-01-02T17:48:00.000Z",
        result: "/world/cards/pictures.jpg",
        proof: "You kept it. The file was saved in its folder.",
        error: null,
        message: "Kept.",
      }),
      JOB({
        id: "p-deck",
        title: "Fix the broken slide deck",
        status: "failed",
        step: "check",
        progress: 0.7,
        started: "2027-01-02T17:10:00.000Z",
        finished: "2027-01-02T17:14:00.000Z",
        result: null,
        proof: "Checked that the file opens.",
        error: "The file is locked by another app.",
        message: "Stopped at Check it.",
      }),
      JOB({
        id: "p-music",
        title: "Sort the music list",
        status: "stopped",
        step: "plan",
        progress: 0.2,
        started: "2027-01-02T17:00:00.000Z",
        finished: "2027-01-02T17:01:00.000Z",
        result: null,
        proof: "",
        error: null,
        message: "You stopped this job.",
      }),
      JOB({
        id: "p-reading",
        title: "Tidy the reading list",
        status: "todo",
        step: "asked",
        progress: 0,
        started: null,
        finished: null,
        result: null,
        proof: "",
        error: null,
        message: "Waiting in the Queue.",
      }),
    ];
  }
  return [
    JOB({
      id: "p-poster",
      title: "Poster for the night market",
      status: "needs-ok",
      step: "yes",
      progress: 1,
      started: "2027-01-02T18:02:00.000Z",
      finished: null,
      result: "/world/cards/approve.jpg",
      proof: "Rendered a 960 px preview and opened it to check the picture is whole.",
      error: null,
      message: "Ready for your yes.",
    }),
    JOB({
      id: "p-cover",
      title: "Cover picture for the stream",
      status: "needs-ok",
      step: "yes",
      progress: 1,
      started: "2027-01-02T18:00:00.000Z",
      finished: null,
      result: "/world/cards/stream.jpg",
      proof: "Checked the picture opens at 960 px and reads well from across the room.",
      error: null,
      message: "Ready for your yes.",
    }),
    JOB({
      id: "p-photos",
      title: "Sort the photo folder",
      status: "working",
      step: "make",
      progress: 0.62,
      started: "2027-01-02T18:05:00.000Z",
      finished: null,
      result: null,
      proof: "Copied 15 of 24 photos so far and compared each name.",
      error: null,
      message: "Making a clean copy of 24 photos.",
    }),
    JOB({
      id: "p-reading",
      title: "Tidy the reading list",
      status: "todo",
      step: "asked",
      progress: 0,
      started: null,
      finished: null,
      result: null,
      proof: "",
      error: null,
      message: "Waiting in the Queue.",
    }),
    JOB({
      id: "p-note",
      title: "Draft the welcome note",
      status: "todo",
      step: "asked",
      progress: 0,
      started: null,
      finished: null,
      result: null,
      proof: "",
      error: null,
      message: "Waiting in the Queue.",
    }),
    JOB({
      id: "p-banner",
      title: "Night sky banner",
      status: "kept",
      step: "yes",
      progress: 1,
      started: "2027-01-02T17:20:00.000Z",
      finished: "2027-01-02T17:48:00.000Z",
      result: "/world/cards/pictures.jpg",
      proof: "You kept it. The file was saved in its folder.",
      error: null,
      message: "Kept.",
    }),
    JOB({
      id: "p-deck",
      title: "Fix the broken slide deck",
      status: "failed",
      step: "check",
      progress: 0.7,
      started: "2027-01-02T17:10:00.000Z",
      finished: "2027-01-02T17:14:00.000Z",
      result: null,
      proof: "Checked that the file opens.",
      error: "The file is locked by another app.",
      message: "Stopped at Check it.",
    }),
    JOB({
      id: "p-music",
      title: "Sort the music list",
      status: "stopped",
      step: "plan",
      progress: 0.2,
      started: "2027-01-02T17:00:00.000Z",
      finished: "2027-01-02T17:01:00.000Z",
      result: null,
      proof: "",
      error: null,
      message: "You stopped this job.",
    }),
  ];
}

/** One mouth shape at a time on the real clock, using the 15 HeadTTS visemes. */
export function practiceMouth(nowMs: number): { shape: VisemeShape; weight: number } {
  const t = nowMs / 1000;
  const hold = 0.19;
  const index = Math.floor(t / hold) % VISEMES_15.length;
  const frac = (t % hold) / hold;
  const envelope = Math.sin(frac * Math.PI);
  return { shape: VISEMES_15[index], weight: Math.min(1, Math.max(0.15, envelope * 1.25)) };
}

export function practiceSpeech(mood: "work" | "stream" = "work"): SpeechEvent {
  return {
    state: "speaking",
    caption:
      mood === "stream"
        ? "Welcome back, chat. Tonight we are painting a night market poster, and you get to pick the colours."
        : "I found two jobs that need your yes. The poster is ready, and the stream cover is ready too.",
    mood,
    face: mood === "stream" ? "smug" : "calm",
    plain: false,
    getMouth: (nowMs?: number) => practiceMouth(nowMs ?? performance.now()),
  };
}

export function practiceDraft(): DraftEvent {
  return {
    exactWords:
      "Make me a poster for the night market with a big moon, keep my photo folder alone, and show me a picture before you finish.",
    lines: [
      { label: "Goal", text: "A poster for the night market." },
      { label: "Show or Make", text: "Make a poster picture." },
      { label: "Easy to see", text: "Show the poster at full size before it is kept." },
      { label: "Leave alone", text: "The photo folder." },
      { label: "Done when", text: "A finished poster picture is shown and I say yes." },
      { label: "I guessed", text: "The poster size. I chose a tall poster that fits a phone screen." },
    ],
    question: "Should the poster say Saturday 7 pm?",
    tickets: {
      leftHand:
        "Make a poster for the night market with a big moon. Leave the photo folder alone. Show the finished poster picture before keeping it. Done when I say yes.",
      rightHand:
        "Check that the poster picture opens at full size and that the photo folder was not changed. Report what you checked in plain words.",
    },
    blockedWords: [],
  };
}
