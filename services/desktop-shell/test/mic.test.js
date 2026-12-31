import test from "node:test";
import assert from "node:assert/strict";
import { createMic, STEADY_MS } from "../src/mic.js";

const OFF = { mic: { on: false, unsure: false, changing: false } };
const ON = { mic: { on: true, unsure: false, changing: false } };

/** A stand-in helper whose answers are released by hand, so the order of answers is the test's to choose. */
function rig({ mic = false, connected = true } = {}) {
  const r = { mic, waiting: [], sent: [], signs: [], clock: 0 };
  r.ask = (route, body) =>
    new Promise((resolve) => {
      if (body) r.sent.push(body.on);
      const snapshot = r.mic ? ON : OFF;
      r.waiting.push({ route, body, answer: (value) => {
        if (value !== undefined) return resolve(value);
        if (body) { r.mic = body.on; return resolve({ ok: true }); }
        resolve(body ? { ok: true } : snapshot);
      }, fresh: () => resolve(r.mic ? ON : OFF) });
    });
  r.m = createMic({ ask: r.ask, emit: (sign) => r.signs.push(sign), now: () => r.clock, connected });
  r.word = () => r.signs.at(-1)?.word;
  r.next = async (value) => { r.waiting.shift().answer(value); await tick(); };
  r.nextFresh = async () => { r.waiting.shift().fresh(); await tick(); };
  return r;
}
const tick = () => new Promise((resolve) => setImmediate(resolve));

async function settle(r) {
  const p = r.m.poll();
  await tick();
  await r.nextFresh();
  await p;
}

test("only one question is out at a time", async () => {
  const r = rig();
  void r.m.poll();
  void r.m.poll();
  void r.m.poll();
  await tick();
  assert.equal(r.waiting.length, 1);
});

test("an answer that began before a press never repaints the sign", async () => {
  const r = rig();
  await settle(r);
  assert.equal(r.word(), "OFF AIR");
  r.clock += STEADY_MS;
  void r.m.poll(); // this question leaves while the mic is still off
  await tick();
  const old = r.waiting.shift();
  const pressed = r.m.press("off");
  await tick();
  await r.next(); // the helper turns the mic on
  await r.nextFresh(); // and says so
  await pressed;
  assert.equal(r.word(), "ON AIR");
  old.answer(); // the old "off" arrives last
  await tick();
  assert.equal(r.word(), "ON AIR");
  assert.ok(!r.signs.slice(r.signs.findIndex((s) => s.word === "ON AIR")).some((s) => s.word === "OFF AIR"));
});

test("a press mutes unless a steady OFF AIR was on the sign", async () => {
  const r = rig({ mic: true });
  await settle(r);
  assert.equal(r.word(), "ON AIR");
  r.mic = false; // the mic goes off by itself and the sign flips under the finger
  await settle(r);
  assert.equal(r.word(), "OFF AIR");
  let p = r.m.press("on"); // the person saw ON AIR
  await tick(); await r.next(); await r.nextFresh(); await p;
  assert.deepEqual(r.sent, [false]);
  p = r.m.press("off"); // too soon after the flip to mean "go live"
  await tick(); await r.next(); await r.nextFresh(); await p;
  assert.deepEqual(r.sent, [false, false]);
  r.clock += STEADY_MS;
  p = r.m.press("off");
  await tick(); await r.next(); await r.nextFresh(); await p;
  assert.deepEqual(r.sent, [false, false, true]);
  assert.equal(r.word(), "ON AIR");
});

test("closing sends off and reads it back, even when the last answer said off", async () => {
  const r = rig();
  await settle(r);
  const shut = r.m.shutOff();
  await tick(); await r.next(); await r.nextFresh();
  assert.equal(await shut, true);
  assert.deepEqual(r.sent, [false]);
});

test("closing during a start waits for it and then turns the microphone off", async () => {
  const r = rig();
  await settle(r);
  r.clock += STEADY_MS;
  const pressed = r.m.press("off");
  await tick();
  const shut = r.m.shutOff();
  await tick();
  assert.deepEqual(r.sent, [true]); // off is not sent ahead of the start
  await r.next(); await r.nextFresh(); await pressed; await tick();
  await r.next(); await r.nextFresh();
  assert.equal(await shut, true);
  assert.deepEqual(r.sent, [true, false]);
  assert.equal(r.mic, false);
});

test("an unconfirmed off keeps the app open and says so", async () => {
  const r = rig({ mic: true });
  await settle(r);
  const shut = r.m.shutOff();
  await tick(); await r.next(null); await r.next(null);
  assert.equal(await shut, false);
  assert.equal(r.word(), "CHECK MIC");
  assert.match(r.signs.at(-1).hint, /Close again/);
});

test("a helper that answers but still says on is not counted as off", async () => {
  const r = rig({ mic: true });
  await settle(r);
  const shut = r.m.shutOff();
  await tick(); await r.next({ ok: false }); await r.next(ON);
  assert.equal(await shut, false);
});

test("with nothing listening at all there is no microphone to leave on", async () => {
  const r = rig();
  const shut = r.m.shutOff();
  await tick(); await r.next({ refused: true }); await r.next({ refused: true });
  assert.equal(await shut, true);
  assert.equal(r.word(), "CHECK MIC");
});

test("no answer never reads as OFF AIR", async () => {
  const r = rig();
  await settle(r);
  const p = r.m.poll();
  await tick(); await r.next(null); await p;
  assert.equal(r.word(), "CHECK MIC");
  r.m.forget();
  r.m.push();
  assert.equal(r.word(), "CHECK MIC");
});

test("started without the microphone, the helper is never called", async () => {
  const r = rig({ connected: false });
  await r.m.poll();
  await r.m.press("off");
  assert.equal(await r.m.shutOff(), true);
  r.m.push();
  assert.equal(r.waiting.length, 0);
  assert.equal(r.word(), "NO MIC");
});

test("a press while the microphone is starting mutes it afterwards, once", async () => {
  const r = rig();
  await settle(r);
  r.clock += STEADY_MS;
  const start = r.m.press("off");
  await tick();
  const second = r.m.press("wait"); // ONE MOMENT was on the sign
  const third = r.m.press("off"); // even a stale OFF AIR cannot ask for on here
  await tick();
  assert.deepEqual(r.sent, [true]);
  await r.next(); await r.nextFresh(); await start; await tick();
  await r.next(); await r.nextFresh(); await second; await third;
  assert.deepEqual(r.sent, [true, false]);
  assert.equal(r.mic, false);
  assert.equal(r.word(), "OFF AIR");
});
