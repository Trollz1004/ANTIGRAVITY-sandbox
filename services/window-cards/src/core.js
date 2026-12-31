// The one place that decides what happens. The page, the typed box and the
// microphone all come through here, and all three get the same four actions:
// list, open, switch and close. Close always waits for a click on the screen.

import { randomBytes } from "node:crypto";
import { appForWindow, processKey, spokenNames, windowLabel } from "./apps.js";
import { grammarFor, parseCommand, resolveTarget } from "./commands.js";

const LIST_FRESH_MS = 400;
const CONFIRM_MS = 30_000;
const OPEN_WAIT_MS = 4_000;
const OPEN_STEP_MS = 400;
// With the screen closed nobody can see that the microphone is on, so it turns off.
const UNSEEN_MIC_MS = 5 * 60_000;

// The screen sends at most this much of its title, to mark its own window.
const SELF_TITLE_MAX = 120;
/** Programs whose window can be this screen itself. */
const BROWSERS = /^(chrome|msedge|firefox|brave|opera|vivaldi|chromium|arc|comet|dia|zen|librewolf|waterfox|thorium)$/;

export function createCore({
  bridge,
  apps,
  problems = [],
  demo = false,
  minConfidence = 0.6,
  now = () => Date.now(),
  sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
}) {
  let windows = [];
  let listedAt = -Infinity;
  let heard = null;
  let grammarKey = "";
  let seenAt = now();
  // The title of the browser tab that shows this screen, so commands leave it alone.
  let selfTitle = "";
  const pending = new Map();
  // unsure: a stop was asked for and the helper never confirmed it.
  // changing: a start or a stop has been asked for and has not finished. Until it has, neither on nor off is known.
  const mic = { available: false, on: false, unsure: false, changing: false, why: "The microphone has not been checked yet." };

  const appById = (id) => apps.find((app) => app.id === id) ?? null;

  async function refresh(force = false) {
    if (!force && now() - listedAt < LIST_FRESH_MS) return windows;
    const reply = await bridge.request({ op: "list" });
    windows = (reply.windows ?? []).map((raw) => {
      const app = appForWindow(raw, apps);
      const title = String(raw.title ?? "");
      // The floating ON AIR sign is a small browser window of this screen, kept on top of everything.
      // Windows shows it under this screen's own title, with no browser name after it. It is never a window to act on.
      const sign = selfTitle !== "" && Boolean(raw.topmost) && title.trim().slice(0, SELF_TITLE_MAX) === selfTitle;
      return {
        id: raw.id,
        sign,
        // This screen's own window is a browser window whose title starts with the page's title.
        // A folder or a document that only has those words in its name is an ordinary window.
        self: sign || (selfTitle !== "" && BROWSERS.test(processKey(raw.process)) && title.trim().startsWith(selfTitle)),
        title,
        process: String(raw.process ?? ""),
        // Windows can hand a closed window's number to a new one; the program behind it tells them apart.
        pid: Number(raw.pid) || 0,
        minimized: Boolean(raw.minimized),
        front: Boolean(raw.front),
        appId: app ? app.id : null,
        label: app ? app.name : windowLabel(raw),
      };
    });
    // Windows that share a name get a number, so one can be told from another with titles hidden.
    const sameName = new Map();
    for (const win of windows) {
      if (win.self) continue;
      sameName.set(win.label, [...(sameName.get(win.label) ?? []), win]);
    }
    for (const win of windows) {
      const group = win.self ? [] : sameName.get(win.label);
      if (group.length < 2) win.name = win.label;
      else win.name = `${win.label} ${[...group].sort((a, b) => a.id - b.id).indexOf(win) + 1} of ${group.length}`;
    }
    listedAt = now();
    for (const [id, ask] of pending) {
      if (ask.expires <= now() || !windows.some((win) => sameWindow(win, ask))) pending.delete(id);
    }
    await syncGrammar();
    return windows;
  }

  /** The window a close question was asked about, not a newer one that took its number. */
  const sameWindow = (win, ask) => win.id === ask.windowId && win.pid === ask.pid;

  function names() {
    return spokenNames(apps, windows.filter((win) => !win.self));
  }

  async function syncGrammar(force = false) {
    if (!mic.on) return;
    const grammar = grammarFor(names());
    const key = JSON.stringify(grammar);
    if (!force && key === grammarKey) return;
    const lostBefore = micLost;
    let reply;
    try {
      reply = await bridge.request({ op: "listen", on: true, grammar });
    } catch (error) {
      // No answer says nothing about the microphone. Call it unsure; the timer then turns it off for certain.
      grammarKey = "";
      mic.on = false;
      mic.unsure = true;
      mic.why = `The microphone did not answer: ${plain(error)}`;
      return;
    }
    if (reply.listening) {
      if (micLost !== lostBefore) {
        // It stopped by itself while this was on its way, and this answer says it listens again.
        // Nobody asked for that: call it unsure, and the timer turns it off for certain.
        grammarKey = "";
        mic.on = false;
        mic.unsure = true;
        return;
      }
      grammarKey = key;
      return;
    }
    // The speech engine gave up. Say so, and let the next press start it again.
    grammarKey = "";
    mic.on = false;
    mic.why = reply.why || "The microphone stopped.";
  }

  // Microphone changes run one at a time, in the order asked, so the last press wins.
  let micQueue = Promise.resolve();
  // Counts every time the microphone stops by itself, so a late "started" answer cannot undo it.
  let micLost = 0;
  let micChanges = 0;
  function setMic(on) {
    micChanges += 1;
    mic.changing = true;
    const run = micQueue
      .then(() => setMicNow(on))
      .finally(() => {
        micChanges -= 1;
        mic.changing = micChanges > 0;
      });
    micQueue = run.catch(() => {});
    return run;
  }

  async function setMicNow(on) {
    if (!on) {
      mic.on = false;
      grammarKey = "";
      try {
        await bridge.request({ op: "listen", on: false });
      } catch (error) {
        if (bridge.stopped?.()) return { ok: true, message: "The microphone is off." };
        // No answer is not proof. Ending the helper program closes the microphone for certain.
        if (bridge.kill) {
          bridge.kill();
          mic.unsure = false;
          mic.why = "The microphone did not answer, so its helper was stopped to make sure it is off.";
          return { ok: true, message: mic.why };
        }
        mic.unsure = true;
        mic.why = `The microphone did not confirm it is off: ${plain(error)}`;
        return { ok: false, message: mic.why };
      }
      mic.unsure = false;
      mic.why = "";
      return { ok: true, message: "The microphone is off." };
    }
    await refresh(true);
    const lostBefore = micLost;
    let asked = false;
    try {
      const grammar = grammarFor(names());
      asked = true;
      const reply = await bridge.request({ op: "listen", on: true, grammar });
      if (!reply.listening) throw new Error(reply.why || "The microphone could not start.");
      if (micLost !== lostBefore) {
        // It stopped by itself before this answer was read, yet the answer says it listens.
        // Which came last is not known, so it is turned off for certain before saying so.
        mic.on = false;
        mic.unsure = true;
        const off = await setMicNow(false);
        return { ok: false, message: off.ok ? "The microphone stopped." : off.message };
      }
      grammarKey = JSON.stringify(grammar);
      mic.available = true;
      mic.on = true;
      mic.unsure = false;
      seenAt = now();
      mic.why = "";
      return { ok: true, message: 'Listening. Say "Claudia, pull up" and an app name.' };
    } catch (error) {
      const why = plain(error);
      mic.available = false;
      mic.on = false;
      if (asked && !bridge.stopped?.()) {
        // The start was sent and may still happen late. Not sure until an off is confirmed.
        mic.unsure = true;
        await setMicNow(false);
      }
      mic.why = mic.unsure ? `${why} ${mic.why}` : why;
      return { ok: false, message: mic.why };
    }
  }

  async function switchTo(id) {
    await refresh(true);
    const win = windows.find((item) => item.id === id);
    if (!win) return { ok: false, message: "That window is gone." };
    const reply = await bridge.request({ op: "focus", id });
    listedAt = -Infinity;
    if (reply.front) return { ok: true, message: `${win.label} is in front.`, windowId: id };
    return {
      ok: false,
      message: `Windows kept ${win.label} behind. Its taskbar button should be flashing.`,
      windowId: id,
    };
  }

  async function open(appId) {
    const app = appById(appId);
    if (!app) return { ok: false, message: "That app is not on your list." };
    const before = new Set((await refresh(true)).map((win) => win.id));
    await bridge.request({ op: "open", run: app.run });
    // A new app can open behind the one in use, so look for it and bring it forward.
    for (let waited = 0; waited < OPEN_WAIT_MS; waited += OPEN_STEP_MS) {
      await sleep(OPEN_STEP_MS);
      const fresh = (await refresh(true)).find((win) => win.appId === app.id && !before.has(win.id));
      if (fresh) {
        const result = await switchTo(fresh.id);
        return result.ok ? { ...result, message: `${app.name} is open and in front.` } : result;
      }
    }
    return { ok: true, message: `Asked Windows to open ${app.name}.` };
  }

  async function pullUp(appId) {
    const app = appById(appId);
    if (!app) return { ok: false, message: "That app is not on your list." };
    const mine = (await refresh(true)).filter((win) => win.appId === app.id);
    // The window that shows this screen is the last choice, never the first.
    // The browser showing this screen still counts, minimized or not. The floating sign never does:
    // with only the sign open, "pull up Chrome" starts Chrome.
    const running = mine.find((win) => !win.self) ?? mine.find((win) => !win.sign);
    return running ? switchTo(running.id) : open(app.id);
  }

  async function requestClose(id) {
    await refresh(true);
    const win = windows.find((item) => item.id === id);
    if (!win) return { ok: false, message: "That window is gone." };
    for (const [askId, ask] of pending) if (ask.windowId === id) pending.delete(askId);
    const askId = randomBytes(9).toString("base64url");
    pending.set(askId, { id: askId, kind: "close", windowId: id, pid: win.pid, label: win.name, title: win.title, expires: now() + CONFIRM_MS });
    return { ok: true, asks: true, message: `Close ${win.name}? Press Yes on the screen.`, askId };
  }

  async function confirm(askId) {
    const ask = pending.get(askId);
    pending.delete(askId);
    if (!ask || ask.expires <= now()) return { ok: false, message: "That question has timed out. Ask again." };
    await refresh(true);
    if (!windows.some((win) => sameWindow(win, ask))) return { ok: false, message: "That window is gone." };
    await bridge.request({ op: "close", id: ask.windowId });
    listedAt = -Infinity;
    return { ok: true, message: `Asked ${ask.label} to close. It may ask you about unsaved work.` };
  }

  function cancel(askId) {
    pending.delete(askId);
    return { ok: true, message: "Left it open." };
  }

  /** A typed or heard sentence. Voice must start with the name; typing need not. */
  async function say(text, { source = "typed", confidence = 1 } = {}) {
    const record = (result) => {
      heard = { text: String(text).slice(0, 200), source, at: now(), ...result };
      return heard;
    };
    if (source === "voice" && confidence < minConfidence) {
      return record({ ok: false, message: "I did not catch that. Say it again, or use the mouse." });
    }
    const command = parseCommand(text, { requireWake: source === "voice" });
    if (!command.ok) {
      const messages = {
        empty: "Nothing was said.",
        "no-wake": 'Start with my name: "Claudia, pull up Notepad".',
        "no-target": "Which app? Say its name after the command.",
        unknown: 'I can open, pull up or close an app. Try "Claudia, pull up Notepad".',
      };
      return record({ ok: false, message: messages[command.reason] });
    }
    if (command.action === "overview") return record({ ok: true, message: "Here is every open window.", overview: true });
    if (command.action === "micOff") return record(await setMic(false));

    await refresh(true);
    const matches = resolveTarget(command.targets ?? command.target, names());
    if (matches.length === 0) {
      return record({ ok: false, message: `I found nothing called "${command.target}" in your apps or open windows.` });
    }
    if (matches.length > 1) {
      return record({
        ok: false,
        message: "Two things have that name. Pick one.",
        // The action travels with each choice, so picking one after "close" still asks to close.
        choices: matches.map((match) => ({
          label: (match.type === "window" && windows.find((win) => win.id === match.id)?.name) || match.label,
          title: match.type === "window" ? windows.find((win) => win.id === match.id)?.title ?? "" : "",
          type: match.type,
          id: match.id,
          action: command.action,
        })),
      });
    }
    const [match] = matches;
    if (command.action === "close") {
      const open = windows.filter((item) => (match.type === "window" ? item.id === match.id : item.appId === match.id));
      const others = open.filter((item) => !item.self);
      if (open.length === 0) return record({ ok: false, message: `${match.label} is not open.` });
      if (others.length === 0) return record({ ok: false, message: "That is this screen. Close it with its own X." });
      if (others.length > 1) {
        return record({
          ok: false,
          message: `${match.label} has ${others.length} windows open. Pick the one to close.`,
          choices: others.map((item) => ({ label: item.name, title: item.title, type: "window", id: item.id, action: "close" })),
        });
      }
      return record(await requestClose(others[0].id));
    }
    if (match.type === "window") return record(await switchTo(match.id));
    if (command.action === "open") return record(await open(match.id));
    return record(await pullUp(match.id));
  }

  /** Called on a timer: silence must not keep the microphone on behind a closed screen. */
  async function tick() {
    // A change still on its way is left to finish: an off sent now would undo a start the person just asked for.
    if (mic.changing) return;
    if (mic.unsure || (mic.on && now() - seenAt > UNSEEN_MIC_MS)) await setMic(false);
  }

  bridge.onEvent?.((event) => {
    if (event.event === "heard" && mic.on) {
      if (now() - seenAt > UNSEEN_MIC_MS) {
        setMic(false).catch(() => {});
        return;
      }
      say(event.text, { source: "voice", confidence: Number(event.confidence) || 0 }).catch((error) => {
        heard = { text: "", source: "voice", at: now(), ok: false, message: plain(error) };
      });
    }
    if (event.event === "mic-lost") {
      micLost += 1;
      mic.on = false;
      grammarKey = "";
      mic.why = "The microphone stopped.";
    }
  });

  // The program ended: nothing is listening any more, and the screen must say so.
  bridge.onExit?.(() => {
    micLost += 1;
    mic.on = false;
    mic.unsure = false;
    grammarKey = "";
    mic.why = "The window helper stopped, so the microphone is off.";
  });

  /** @param {string} [self] the title of the browser tab showing this screen */
  async function getState(self) {
    seenAt = now();
    if (typeof self === "string" && self !== selfTitle) {
      selfTitle = self;
      listedAt = -Infinity;
    }
    let trouble = "";
    try {
      await refresh();
    } catch (error) {
      trouble = plain(error);
    }
    return {
      demo,
      trouble,
      problems,
      windows: windows.map(({ process: _process, ...shown }) => shown),
      apps: apps.map((app) => ({
        id: app.id,
        name: app.name,
        running: windows.some((win) => win.appId === app.id),
      })),
      mic: { ...mic },
      heard,
      asks: [...pending.values()].map(({ id, kind, label, title, windowId, expires }) => ({ id, kind, label, title, windowId, expires })),
    };
  }

  async function picture(kind, id, width) {
    await refresh();
    if (!windows.some((win) => win.id === id)) return null;
    const reply = await bridge.request(kind === "icon" ? { op: "icon", id } : { op: "thumb", id, width });
    if (!reply.data) return null;
    return { type: reply.type || "image/jpeg", data: Buffer.from(reply.data, "base64") };
  }

  return { getState, switchTo, open, pullUp, requestClose, confirm, cancel, say, setMic, picture, refresh, tick };
}

function plain(error) {
  return String(error?.message ?? error).slice(0, 200);
}
