// The microphone sign's whole behaviour, apart from drawing it. Every answer
// from the helper passes through here, so an old answer can never repaint a
// newer one and the sign can never say OFF AIR on a guess.

import { signFor } from "./logic.js";

/** A turn-on is only taken from a sign that has read OFF AIR this long, so a flip under the finger cannot go live. */
export const STEADY_MS = 700;
const WHY_MAX = 60;

const answered = (reply) => (reply && typeof reply === "object" && !reply.refused ? reply : null);
const nothingThere = (reply) => Boolean(reply && reply.refused === true);

/**
 * @param {{ ask: (route: string, body?: object) => Promise<object|null>, emit: (sign: {key:string,word:string,hint:string}) => void, now?: () => number }} deps
 * `ask` resolves to the helper's answer, to `{ refused: true }` when nothing is listening there at all, or to null for any other failure.
 */
export function createMic({ ask, emit, now = Date.now, connected = true }) {
  if (!connected) {
    // Started with the microphone left out: the sign says so, and the helper is never called.
    const push = () => emit({ key: "none", word: "NO MIC", hint: "Mic not connected" });
    const nothing = async () => {};
    return { poll: nothing, press: nothing, shutOff: async () => true, forget: () => {}, push, shown: () => "none" };
  }
  let state = null;
  let turn = 0; // goes up whenever something newer than a running poll happens
  let polling = false;
  let busy = null; // a press or a shut-off under way
  let shownKey = "unknown";
  let shownSince = now();
  let note = "";
  let muteQueued = null;

  function push() {
    const sign = busy ? signFor({ mic: { on: false, changing: true } }) : signFor(state);
    let hint = sign.hint;
    if (note) hint = note;
    else if (!busy && state === null) hint = "Mission OS is not running";
    else if (sign.key === "off" && state?.mic?.available === false && typeof state.mic.why === "string") hint = state.mic.why.slice(0, WHY_MAX);
    if (sign.key !== shownKey) {
      shownKey = sign.key;
      shownSince = now();
    }
    emit({ key: sign.key, word: sign.word, hint });
  }

  /** One at a time. An answer that began before a press, a shut-off or a reset is thrown away. */
  async function poll() {
    if (polling || busy) return;
    polling = true;
    const mine = turn;
    let reply = null;
    try {
      reply = await ask("/state");
    } finally {
      polling = false;
    }
    if (mine !== turn || busy) return;
    state = answered(reply);
    push();
  }

  function during(work) {
    const run = (async () => {
      turn += 1;
      try {
        return await work();
      } finally {
        turn += 1;
      }
    })();
    busy = run;
    push();
    return run.finally(() => {
      if (busy === run) busy = null;
      push();
    });
  }

  /** `seenKey` is the word the person was looking at when they pressed. Anything but a steady OFF AIR mutes. */
  function press(seenKey) {
    // A press while something is under way can only mean "off": it waits its turn and then mutes, once.
    if (busy) {
      if (!muteQueued) {
        muteQueued = busy
          .catch(() => {})
          .then(() =>
            during(async () => {
              await ask("/mic", { on: false });
              state = answered(await ask("/state"));
            }),
          )
          .finally(() => {
            muteQueued = null;
          });
      }
      return muteQueued;
    }
    const goLive = seenKey === "off" && shownKey === "off" && now() - shownSince >= STEADY_MS;
    note = "";
    return during(async () => {
      await ask("/mic", { on: goLive });
      state = answered(await ask("/state"));
    });
  }

  /**
   * Turns the microphone off and reads it back. True only when the helper says off,
   * or when nothing is listening there at all, so there is no helper to hold a microphone.
   */
  async function shutOff() {
    while (busy || muteQueued) await (muteQueued ?? busy).catch(() => {});
    let confirmed = false;
    await during(async () => {
      const sent = await ask("/mic", { on: false });
      const read = await ask("/state");
      state = answered(read);
      confirmed = (nothingThere(sent) && nothingThere(read)) || signFor(state).key === "off";
      note = confirmed ? "" : "Mic not confirmed off. Close again to leave";
    });
    return confirmed;
  }

  /** The last answer is dropped, for when the page that shows the sign cannot be trusted to be showing it. */
  function forget() {
    turn += 1;
    state = null;
  }

  return { poll, press, shutOff, forget, push, shown: () => shownKey };
}
