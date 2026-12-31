// Turns a heard or typed sentence into one of a few fixed actions.
// There is no action that runs text. Words that match nothing do nothing.

export const WAKE_WORDS = ["claudia", "hey claudia", "okay claudia"];

// Spoken phrase -> action. "pullUp" brings an open window forward and opens the
// app only when it is not running. "open" always starts a new one.
export const VERBS = {
  "open a new": "open",
  "open new": "open",
  "start a new": "open",
  "pull up": "pullUp",
  "bring up": "pullUp",
  "switch to": "pullUp",
  "go to": "pullUp",
  "show me": "pullUp",
  open: "pullUp",
  launch: "pullUp",
  start: "pullUp",
  show: "pullUp",
  close: "close",
};

// Whole sentences that take no target.
export const FIXED = {
  "show all windows": "overview",
  "show everything": "overview",
  "stop listening": "micOff",
  "turn the mic off": "micOff",
};

const VERB_PHRASES = Object.keys(VERBS).sort((a, b) => b.length - a.length);
const LEAD_FILLER = ["please", "can you", "could you", "would you"];
const TAIL_FILLER = ["please", "for me", "now"];
const TARGET_LEAD = ["the", "my", "a", "an"];
const TARGET_TAIL = ["app", "window", "desktop", "program"];

/** Lower case, letters and digits only, single spaces. */
export function normalize(text) {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()
    .replace(/\s+/g, " ");
}

function stripLead(text, phrases) {
  for (const phrase of phrases) {
    if (text === phrase) return "";
    if (text.startsWith(phrase + " ")) return text.slice(phrase.length + 1);
  }
  return text;
}

function stripTail(text, phrases) {
  for (const phrase of phrases) {
    if (text === phrase) return "";
    if (text.endsWith(" " + phrase)) return text.slice(0, -phrase.length - 1);
  }
  return text;
}

/**
 * @returns {{ok:true, action:string, target:string}|{ok:false, reason:string}}
 * reason is one of: empty, no-wake, unknown, no-target.
 */
export function parseCommand(text, { requireWake = true } = {}) {
  let rest = normalize(text);
  if (!rest) return { ok: false, reason: "empty" };

  const wakes = [...WAKE_WORDS].sort((a, b) => b.length - a.length);
  const afterWake = stripLead(rest, wakes);
  const hadWake = afterWake !== rest;
  if (requireWake && !hadWake) return { ok: false, reason: "no-wake" };
  rest = afterWake;

  rest = stripLead(rest, LEAD_FILLER);
  rest = stripTail(rest, TAIL_FILLER);
  if (!rest) return { ok: false, reason: "unknown" };

  if (Object.hasOwn(FIXED, rest)) return { ok: true, action: FIXED[rest], target: "" };

  for (const phrase of VERB_PHRASES) {
    if (rest === phrase) return { ok: false, reason: "no-target" };
    if (rest.startsWith(phrase + " ")) {
      const target = stripLead(rest.slice(phrase.length + 1), TARGET_LEAD);
      if (!target) return { ok: false, reason: "no-target" };
      return { ok: true, action: VERBS[phrase], target };
    }
  }
  return { ok: false, reason: "unknown" };
}

/**
 * Finds what a target phrase names. Only exact names match, so a mumble can
 * never pick a window by accident. "the Claude desktop" is tried whole first,
 * then without its last filler word.
 *
 * @param {string} target normalized target words
 * @param {{spoken:string, type:string, id:string|number, label:string}[]} names
 */
export function resolveTarget(target, names) {
  const tries = [target];
  const shorter = stripTail(target, TARGET_TAIL);
  if (shorter && shorter !== target) tries.push(shorter);

  for (const attempt of tries) {
    const seen = new Set();
    const matches = [];
    for (const name of names) {
      if (name.spoken !== attempt) continue;
      const key = `${name.type}:${name.id}`;
      if (seen.has(key)) continue;
      seen.add(key);
      matches.push(name);
    }
    if (matches.length) return matches;
  }
  return [];
}

/** The pieces the speech engine may listen for. Nothing else can be heard. */
export function grammarFor(names) {
  const spoken = [...new Set(names.map((name) => name.spoken))].filter(Boolean).sort();
  return {
    wake: WAKE_WORDS,
    verbs: Object.keys(VERBS),
    names: spoken,
    fixed: Object.keys(FIXED),
  };
}
