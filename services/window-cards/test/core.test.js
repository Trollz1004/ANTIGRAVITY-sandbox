import assert from "node:assert/strict";
import { test } from "node:test";
import { checkApps, DEFAULT_APPS } from "../src/apps.js";
import { createCore } from "../src/core.js";
import { createDemoBridge } from "../src/demo-bridge.js";

const { apps } = checkApps(DEFAULT_APPS);

/** A demo bridge that records every request and can be told to misbehave. */
function setup(overrides = {}) {
  const demo = createDemoBridge();
  const calls = [];
  let listener = () => {};
  let clock = 1_000_000;
  const bridge = {
    onEvent: (fn) => (listener = fn),
    async request(message) {
      calls.push(message);
      if (overrides[message.op]) return overrides[message.op](message, demo);
      return demo.request(message);
    },
  };
  const core = createCore({ bridge, apps, now: () => clock, sleep: async () => {} });
  return { core, calls, emit: (event) => listener(event), tick: (ms) => (clock += ms), ops: () => calls.map((c) => c.op) };
}

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("the state lists windows with plain names and never the program path", async () => {
  const { core } = setup();
  const state = await core.getState();
  assert.equal(state.windows.length, 5);
  assert.equal(state.windows[0].label, "Claude");
  assert.ok(state.windows.every((win) => !("process" in win)));
  assert.equal(state.apps.find((app) => app.id === "claude").running, true);
  assert.equal(state.apps.find((app) => app.id === "paint").running, false);
});

test("pull up switches to an open app and does not start a second one", async () => {
  const { core, ops } = setup();
  const result = await core.say("Claudia, pull up PowerShell", { source: "voice", confidence: 0.9 });
  assert.equal(result.ok, true);
  assert.equal(result.message, "PowerShell is in front.");
  assert.ok(ops().includes("focus"));
  assert.ok(!ops().includes("open"));
});

test("pull up opens an app that is not running, then brings it forward", async () => {
  const { core, calls } = setup();
  const result = await core.say("pull up paint");
  assert.equal(result.message, "Paint is open and in front.");
  const opened = calls.find((call) => call.op === "open");
  assert.deepEqual(opened.run, { kind: "exe", file: "mspaint.exe", args: [] });
});

test("what is run comes from the list, never from the words", async () => {
  const { core, calls } = setup();
  for (const said of [
    "open cmd.exe /c calc",
    "open notepad.exe c:\\secrets.txt",
    "pull up https://example.com",
    "open powershell -command whoami",
  ]) {
    const result = await core.say(said);
    assert.equal(result.ok, false, said);
  }
  assert.ok(!calls.some((call) => call.op === "open"));
});

test("close asks first and only a confirm closes", async () => {
  const { core, ops } = setup();
  const asked = await core.say("Claudia, close Claude", { source: "voice", confidence: 0.95 });
  assert.equal(asked.asks, true);
  assert.ok(!ops().includes("close"));
  const state = await core.getState();
  assert.equal(state.asks.length, 1);
  const done = await core.confirm(state.asks[0].id);
  assert.equal(done.ok, true);
  assert.ok(ops().includes("close"));
  assert.equal((await core.confirm(state.asks[0].id)).ok, false, "an answer works once");
});

test("a close question times out", async () => {
  const { core, ops, tick } = setup();
  const state0 = await core.getState();
  const asked = await core.requestClose(state0.windows[0].id);
  tick(31_000);
  assert.equal((await core.confirm(asked.askId)).ok, false);
  assert.ok(!ops().includes("close"));
});

test("an unknown window id is refused before the bridge is asked to act", async () => {
  const { core, ops } = setup();
  assert.equal((await core.switchTo(424242)).ok, false);
  assert.equal((await core.requestClose(424242)).ok, false);
  assert.equal(await core.picture("thumb", 424242, 640), null);
  assert.deepEqual([...new Set(ops())], ["list"]);
});

test("the truth is told when Windows keeps a window behind", async () => {
  const { core } = setup({ focus: async () => ({ front: false }) });
  const state = await core.getState();
  const result = await core.switchTo(state.windows[1].id);
  assert.equal(result.ok, false);
  assert.match(result.message, /kept PowerShell behind/);
});

test("the microphone is off until switched on, and unsure hearing does nothing", async () => {
  const listening = { listen: async (message) => ({ listening: message.on }) };
  const { core, calls, emit, ops } = setup(listening);
  emit({ event: "heard", text: "claudia close claude", confidence: 0.99 });
  await settle();
  assert.equal((await core.getState()).heard, null, "ignored while the mic is off");

  assert.equal((await core.setMic(true)).ok, true);
  const grammar = calls.find((call) => call.op === "listen").grammar;
  assert.ok(grammar.names.includes("claude"));

  emit({ event: "heard", text: "claudia pull up notepad", confidence: 0.3 });
  await settle();
  await settle();
  assert.equal((await core.getState()).heard.ok, false);
  assert.ok(!ops().includes("focus"));

  emit({ event: "heard", text: "claudia pull up notepad", confidence: 0.9 });
  for (let i = 0; i < 10; i += 1) await settle();
  assert.equal((await core.getState()).heard.message, "Notepad is in front.");
});

test("practice mode says plainly that it has no microphone", async () => {
  const { core } = setup();
  const result = await core.setMic(true);
  assert.equal(result.ok, false);
  assert.match(result.message, /no microphone/);
  assert.equal((await core.getState()).mic.on, false);
});

test("the microphone turns itself off when the screen has been closed for a while", async () => {
  const { core, emit, ops, tick } = setup({ listen: async (message) => ({ listening: message.on }) });
  await core.setMic(true);
  tick(6 * 60_000);
  emit({ event: "heard", text: "claudia pull up notepad", confidence: 0.95 });
  for (let i = 0; i < 10; i += 1) await settle();
  assert.ok(!ops().includes("focus"));
  assert.equal((await core.getState()).mic.on, false);
});

test("the microphone turns itself off when the screen has not asked for five minutes, even in silence", async () => {
  const { core, calls, tick } = setup({ listen: (message) => ({ listening: message.on }) });
  await core.setMic(true);
  tick(4 * 60_000);
  await core.tick();
  assert.equal((await core.getState()).mic.on, true);
  tick(6 * 60_000);
  await core.tick();
  assert.deepEqual(calls.at(-1), { op: "listen", on: false });
});

test("a microphone stop that gets no answer is not reported as off, and is tried again", async () => {
  let fail = true;
  const { core, ops } = setup({
    listen: (message) => {
      if (!message.on && fail) throw new Error("The window bridge took too long.");
      return { listening: message.on };
    },
  });
  await core.setMic(true);
  const off = await core.setMic(false);
  assert.equal(off.ok, false);
  assert.equal((await core.getState()).mic.unsure, true);
  fail = false;
  const before = ops().filter((op) => op === "listen").length;
  await core.tick();
  assert.equal(ops().filter((op) => op === "listen").length, before + 1);
  assert.equal((await core.getState()).mic.unsure, false);
});

test("a stop with no answer ends the helper program when it can", async () => {
  let killed = 0;
  const demo = createDemoBridge();
  const bridge = {
    onEvent() {},
    kill: () => killed++,
    stopped: () => false,
    async request(message) {
      if (message.op !== "listen") return demo.request(message);
      if (!message.on) throw new Error("The window bridge took too long.");
      return { listening: true };
    },
  };
  const core = createCore({ bridge, apps, sleep: async () => {} });
  await core.setMic(true);
  const off = await core.setMic(false);
  assert.equal(killed, 1);
  assert.equal(off.ok, true);
  assert.match(off.message, /stopped to make sure/);
});

test("microphone presses run in order, so a late off beats an earlier on", async () => {
  const { core, calls } = setup({ listen: (message) => ({ listening: message.on }) });
  const on = core.setMic(true);
  const off = core.setMic(false);
  await Promise.all([on, off]);
  const listens = calls.filter((call) => call.op === "listen").map((call) => call.on);
  assert.deepEqual(listens, [true, false]);
  assert.equal((await core.getState()).mic.on, false);
});

test("a name update the speech engine refuses turns the microphone off in the state", async () => {
  let refuse = false;
  const extra = { id: 9, title: "x", process: "blender", description: "Blender", minimized: false, front: false };
  const { core, tick } = setup({
    listen: (message) => (refuse && message.on ? { listening: false, why: "The microphone could not start: unplugged" } : { listening: message.on }),
    list: async (message, demo) => {
      const reply = await demo.request(message);
      return refuse ? { windows: [...reply.windows, extra] } : reply;
    },
  });
  await core.setMic(true);
  refuse = true; // a new window changes the names, so the grammar is sent again
  tick(1000);
  const state = await core.getState();
  assert.equal(state.mic.on, false);
  assert.match(state.mic.why, /unplugged/);
});

test("choices after close carry the close, and an app named with a filler word is found whole", async () => {
  const two = [
    { id: 1, title: "a", process: "editor", description: "Editor", minimized: false, front: true },
    { id: 2, title: "b", process: "editor", description: "Editor", minimized: false, front: false },
  ];
  const { core } = setup({ list: () => ({ windows: two }) });
  const result = await core.say("close editor");
  assert.equal(result.choices.length, 2);
  assert.ok(result.choices.every((choice) => choice.action === "close"));
});

test("commands leave the browser tab that shows this screen alone, and say which window closes", async () => {
  const wins = [
    { id: 1, title: "Mission Control - Google Chrome", process: "chrome", description: "Google Chrome", minimized: false, front: true },
    { id: 2, title: "Mail - Google Chrome", process: "chrome", description: "Google Chrome", minimized: false, front: false },
    { id: 3, title: "News - Google Chrome", process: "chrome", description: "Google Chrome", minimized: false, front: false },
  ];
  const { core, calls } = setup({ list: () => ({ windows: wins }), focus: () => ({ front: true }) });
  await core.getState("Mission Control");
  await core.say("pull up chrome");
  assert.equal(calls.find((call) => call.op === "focus").id, 2);

  const many = await core.say("close chrome");
  assert.deepEqual(many.choices.map((choice) => [choice.id, choice.title, choice.action]), [
    [2, "Mail - Google Chrome", "close"],
    [3, "News - Google Chrome", "close"],
  ]);
  const ask = await core.requestClose(3);
  assert.equal((await core.getState("Mission Control")).asks[0].title, "News - Google Chrome");
  core.cancel(ask.askId);

  wins.length = 1;
  const only = await core.say("close chrome");
  assert.match(only.message, /this screen/);
});

test("when the helper program ends the screen stops saying she is listening", async () => {
  let ended = () => {};
  const demo = createDemoBridge();
  const bridge = {
    onEvent() {},
    onExit: (fn) => (ended = fn),
    request: async (message) => (message.op === "listen" ? { listening: message.on } : demo.request(message)),
  };
  const core = createCore({ bridge, apps, sleep: async () => {} });
  await core.setMic(true);
  ended();
  const state = await core.getState();
  assert.equal(state.mic.on, false);
  assert.match(state.mic.why, /stopped/);
});

test("windows that share a name are numbered, so one can be told from another with titles hidden", async () => {
  const twins = [
    { id: 20, title: "Inbox - Chrome", process: "chrome", minimized: false, front: true },
    { id: 10, title: "Docs - Chrome", process: "chrome", minimized: false, front: false },
    { id: 30, title: "Untitled - Notepad", process: "notepad", minimized: false, front: false },
  ];
  const { core } = setup({ list: () => ({ windows: twins }) });
  const state = await core.getState();
  const names = Object.fromEntries(state.windows.map((win) => [win.id, win.name]));
  assert.equal(names[10], "Chrome 1 of 2");
  assert.equal(names[20], "Chrome 2 of 2");
  assert.equal(names[30], "Notepad");
  const reply = await core.say("close chrome");
  assert.deepEqual(reply.choices.map((choice) => choice.label).sort(), ["Chrome 1 of 2", "Chrome 2 of 2"]);
  const asked = await core.requestClose(20);
  assert.match(asked.message, /Close Chrome 2 of 2\?/);
  assert.equal((await core.getState()).asks[0].label, "Chrome 2 of 2");
});

test("a microphone start that gets no answer is stopped for certain, not just called off", async () => {
  const sent = [];
  const { core } = setup({
    listen: (message) => {
      sent.push(message.on);
      if (message.on) throw new Error("The window bridge took too long.");
      return { listening: false };
    },
  });
  const on = await core.setMic(true);
  assert.equal(on.ok, false);
  assert.deepEqual(sent, [true, false]);
  const { mic } = await core.getState();
  assert.equal(mic.on, false);
  assert.equal(mic.unsure, false);
});

test("a start with no answer, then a stop with no answer, stays unsure until a stop is confirmed", async () => {
  let fail = true;
  const { core } = setup({
    listen: (message) => {
      if (fail) throw new Error("The window bridge took too long.");
      return { listening: message.on };
    },
  });
  const on = await core.setMic(true);
  assert.equal(on.ok, false);
  assert.equal((await core.getState()).mic.unsure, true);
  fail = false;
  await core.tick();
  const { mic } = await core.getState();
  assert.equal(mic.unsure, false);
  assert.equal(mic.on, false);
});

test("a late 'started' answer does not undo a microphone that stopped by itself meanwhile", async () => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const { core, emit, calls } = setup({
    listen: async (message) => {
      if (message.on) await held;
      return { listening: message.on };
    },
  });
  const pressing = core.setMic(true);
  await settle();
  emit({ event: "mic-lost" });
  release();
  const result = await pressing;
  assert.equal(result.ok, false);
  // The answer said it listens, so an off is sent and confirmed before the screen says off.
  assert.deepEqual(calls.filter((call) => call.op === "listen").map((call) => call.on), [true, false]);
  const { mic } = await core.getState();
  assert.equal(mic.on, false);
  assert.equal(mic.unsure, false);
});

test("a word-list update answered 'listening' after the microphone stopped by itself is turned off for certain", async () => {
  let grown = false;
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const extra = { id: 9, title: "x", process: "blender", description: "Blender", minimized: false, front: false };
  const { core, emit, tick, calls } = setup({
    listen: async (message) => {
      if (grown && message.on) await held;
      return { listening: message.on };
    },
    list: async (message, demo) => {
      const reply = await demo.request(message);
      return grown ? { windows: [...reply.windows, extra] } : reply;
    },
  });
  await core.setMic(true);
  grown = true; // a new window changes the names, so the word list is sent again
  tick(1000);
  const reading = core.getState();
  await settle();
  emit({ event: "mic-lost" });
  release();
  const state = await reading;
  assert.equal(state.mic.on, false);
  assert.equal(state.mic.unsure, true);
  await core.tick();
  assert.deepEqual(calls.filter((call) => call.op === "listen").map((call) => call.on), [true, true, false]);
  const { mic } = await core.getState();
  assert.equal(mic.on, false);
  assert.equal(mic.unsure, false);
});

test("a Yes for a closed window is not spent on a new window that took its number", async () => {
  let swapped = false;
  const { core, ops } = setup({
    list: async (message, demo) => {
      const reply = await demo.request(message);
      const windows = reply.windows.map((win) => ({ ...win, pid: swapped && win.process === "notepad" ? 9002 : 4000 }));
      return { ...reply, windows };
    },
  });
  const state = await core.getState();
  const notepad = state.windows.find((win) => win.label === "Notepad");
  const asked = await core.requestClose(notepad.id);
  assert.ok(asked.askId);
  swapped = true;
  const result = await core.confirm(asked.askId);
  assert.equal(result.ok, false);
  assert.equal(result.message, "That window is gone.");
  assert.ok(!ops().includes("close"));
});

test("while a stop is waiting for its answer the state says changing, not off", async () => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const { core } = setup({
    listen: async (message) => {
      if (!message.on) await held;
      return { listening: message.on };
    },
  });
  await core.setMic(true);
  assert.equal((await core.getState()).mic.changing, false);
  const stopping = core.setMic(false);
  await settle();
  assert.equal((await core.getState()).mic.changing, true);
  release();
  await stopping;
  const { mic } = await core.getState();
  assert.equal(mic.changing, false);
  assert.equal(mic.on, false);
  assert.equal(mic.unsure, false);
});

test("while a start is waiting the state says changing, and the timer does not turn it off again", async () => {
  let release;
  const held = new Promise((resolve) => (release = resolve));
  const sent = [];
  const { core } = setup({
    listen: async (message) => {
      sent.push(message.on);
      if (message.on) await held;
      return { listening: message.on };
    },
  });
  const starting = core.setMic(true);
  await settle();
  assert.equal((await core.getState()).mic.changing, true);
  await core.tick();
  release();
  assert.equal((await starting).ok, true);
  await settle();
  assert.deepEqual(sent, [true]);
  const { mic } = await core.getState();
  assert.equal(mic.on, true);
  assert.equal(mic.changing, false);
});

/** A demo bridge whose window list has extra windows put first, as an always-on-top window is. */
const PAGE = "Mission OS control room";
const withWindows = (extra) => ({
  list: async (message, demo) => {
    const reply = await demo.request(message);
    return { ...reply, windows: [...extra, ...reply.windows] };
  },
  focus: async () => ({ front: true }),
});
// Windows shows the floating sign under the page's own title, with no browser name, and always on top.
const sign = (process, description) => ({ id: 9001, process, title: PAGE, description, topmost: true, minimized: false, front: false });
const browser = (process, description, title, more = {}) => ({ id: 9002, process, title, description, topmost: false, minimized: true, front: false, ...more });

for (const [process, description, word, ending] of [
  ["chrome", "Google Chrome", "Chrome", " - Google Chrome"],
  ["msedge", "Microsoft Edge", "Edge", " - Microsoft​ Edge"],
]) {
  test(`pull up ${word} brings the browser forward, not the floating ON AIR sign, even when the browser shows this screen`, async () => {
    const real = browser(process, description, PAGE + ending);
    const { core, calls } = setup(withWindows([sign(process, description), real]));
    await core.getState(PAGE);
    const result = await core.say(`Claudia, pull up ${word}`, { source: "voice", confidence: 0.9 });
    assert.equal(result.ok, true);
    assert.deepEqual(calls.filter((call) => call.op === "focus").map((call) => call.id), [real.id]);
  });

  test(`pull up ${word} goes to another ${word} window before the one showing this screen, and never the sign`, async () => {
    const mine = browser(process, description, PAGE + ending);
    const other = browser(process, description, "News" + ending, { id: 9003 });
    const { core, calls } = setup(withWindows([sign(process, description), mine, other]));
    await core.getState(PAGE);
    await core.say(`pull up ${word}`);
    assert.deepEqual(calls.filter((call) => call.op === "focus").map((call) => call.id), [other.id]);
  });
}

test("the floating sign is never a card and never the window to close", async () => {
  const other = browser("chrome", "Google Chrome", "News - Google Chrome", { id: 9003 });
  const { core, ops } = setup(withWindows([sign("chrome", "Google Chrome"), other]));
  const state = await core.getState(PAGE);
  assert.equal(state.windows.find((win) => win.id === 9001).self, true);
  assert.equal(state.windows.find((win) => win.id === 9003).label, "Chrome", "one real window is not numbered with the sign");
  await core.say("close Chrome");
  const asks = (await core.getState(PAGE)).asks;
  assert.deepEqual(asks.map((ask) => ask.windowId), [9003]);
  assert.ok(!ops().includes("close"));
});

test("with only the sign open, pull up starts the app", async () => {
  const { core, ops } = setup({ list: async () => ({ windows: [sign("chrome", "Google Chrome")] }) });
  await core.getState(PAGE);
  await core.say("pull up chrome");
  assert.ok(ops().includes("open"));
  assert.ok(!ops().includes("focus"));
});

test("a browser window kept on top by the person is still a browser window", async () => {
  const pinned = browser("chrome", "Google Chrome", PAGE + " - Google Chrome", { topmost: true });
  const { core, calls } = setup(withWindows([pinned]));
  await core.getState(PAGE);
  await core.say("pull up chrome");
  assert.deepEqual(calls.filter((call) => call.op === "focus").map((call) => call.id), [pinned.id]);
});

test("only a browser window whose title starts with the page title is this screen", async () => {
  const PAGE = "Mission OS";
  const rows = [
    { id: 1, pid: 1, title: "Mission OS - Google Chrome", process: "chrome", description: "Google Chrome", minimized: false, front: true },
    { id: 2, pid: 2, title: "Mission OS notes", process: "explorer", description: "File Explorer", minimized: false, front: false },
    { id: 3, pid: 3, title: "plan for Mission OS.txt - Notepad", process: "notepad", description: "Notepad", minimized: false, front: false },
    { id: 4, pid: 4, title: "News about Mission OS - Google Chrome", process: "chrome", description: "Google Chrome", minimized: false, front: false },
  ];
  const { core } = setup({ list: () => ({ windows: rows }) });
  const state = await core.getState(PAGE);
  assert.deepEqual(state.windows.map((win) => [win.id, win.self]), [[1, true], [2, false], [3, false], [4, false]]);
});
