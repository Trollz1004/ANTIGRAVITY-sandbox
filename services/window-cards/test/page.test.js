// The screen is a Vue file with no test runner of its own, so these read its source.
// They guard two promises about the microphone that a reviewer found broken once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { ASK_SETTLE_MS, settleGate } from "../../mission-control/src/tabs/settle.mjs";

const page = readFileSync(new URL("../../mission-control/src/tabs/WindowCardsTab.vue", import.meta.url), "utf8");
const body = (start) => {
  const from = page.indexOf(start);
  assert.notEqual(from, -1, `the screen no longer has: ${start}`);
  return page.slice(from, page.indexOf("\n}", from));
};

test("leaving the Windows tab turns the microphone off", () => {
  assert.match(body("onBeforeUnmount(() => {"), /\n\s*micOffNow\(\);/);
});

test("a mute press does not wait behind another action", () => {
  assert.doesNotMatch(body("async function actNow("), /busy/);
  assert.match(page, /const muteNow = \(\) => actNow\("\/mic", \{ on: false \}\)/);
  assert.match(page, /micShown\.value !== "off" \? muteNow\(\)/);
});

test("Yes and No on a close question do not wait behind another action, and choices grey out while one runs", () => {
  assert.match(page, /const answer = [^;]*actNow\(yes \? "\/confirm" : "\/cancel"/);
  assert.match(page, /class="wc-chip" :disabled="busy" @click="pick\(choice\)"/);
});

test("a fresh close question ignores presses for a moment, so a double press cannot answer two", () => {
  let clock = 5_000;
  const gate = settleGate(() => clock);
  assert.ok(ASK_SETTLE_MS >= 300, "the wait must be long enough to outlast a double press");
  gate.shown("ask-1");
  assert.equal(gate.ready("ask-1"), false);
  clock += ASK_SETTLE_MS - 1;
  assert.equal(gate.ready("ask-1"), false);
  clock += 1;
  assert.equal(gate.ready("ask-1"), true);
  // The same question arriving again with fresh state does not restart the wait.
  gate.shown("ask-1");
  assert.equal(gate.ready("ask-1"), true);
  // A new question in its place starts the wait over, and the old one can no longer be answered.
  gate.shown("ask-2");
  assert.equal(gate.ready("ask-2"), false);
  assert.equal(gate.ready("ask-1"), false);
  clock += ASK_SETTLE_MS;
  assert.equal(gate.ready("ask-2"), true);
  assert.equal(gate.ready(undefined), false);
});

test("the screen answers a close question only through that wait", () => {
  assert.match(page, /const answer = [^;]*settle\.ready\(ask\.value\.id\) && actNow/);
  assert.match(page, /settle\.shown\(id \?\? null\);/);
});

test("a picture that finishes loading after the tab is left makes no address", () => {
  const load = body("async function loadPicture(");
  assert.match(load, /if \(gone \|\|/);
  assert.match(load, /await response\.blob\(\);[\s\S]*if \(gone\) return;[\s\S]*createObjectURL/);
});

test("a close picked from the choices never takes this screen's own window, and asks which when there are several", () => {
  const pick = body("function pick(");
  assert.match(pick, /windows\.value\.filter/);
  assert.match(pick, /open\.length === 1\) return act\("\/close"/);
  assert.match(pick, /open\.length > 1/);
  assert.doesNotMatch(pick, /state\.value\?\.windows\.find/);
});

test("arrow keys move the keyboard to the card they light up", () => {
  assert.match(body("function step("), /nextTick\([\s\S]*\.focus\(/);
  assert.match(page, /@keydown\.left\.prevent="step\(-1, true\)"/);
});

test("the screen and the sign say on or off only once it is confirmed", () => {
  assert.match(page, /if \(!mic \|\| mic\.unsure\) return "unsure";\n\s*if \(mic\.changing \|\| micAsked\.value\) return "wait";/);
  assert.match(page, /micShown\.value !== "off" \? muteNow\(\)/);
  assert.match(body("function paintFloat("), /shown === "off" \? SIGN\.off : shown === "wait" \? SIGN\.wait : SIGN\.unknown/);
  assert.doesNotMatch(page, /state\.mic\.on \?/);
});

test("a press for on shows wait at once and stays so until the answer is read back", () => {
  const start = body("async function startMic(");
  assert.match(start, /micAsked\.value = true;[\s\S]*await act\("\/mic", \{ on: true \}\);\s*await poll\(\);[\s\S]*finally \{\s*micAsked\.value = false;/);
  assert.match(page, /micShown\.value !== "off" \? muteNow\(\) : startMic\(\)/);
});

test("a video that will not play gives way to the still, unless it is no longer the one on the page", () => {
  assert.match(body("async function armVideo("), /catch \{[\s\S]*if \(videoEl\.value === el && el\.isConnected && el\.paused\) videoFailed\.value = true;/);
});

test("a press on the floating sign cannot be cut short by a redraw", () => {
  const paint = body("function paintFloat(");
  // The same look is not drawn again, and the parts inside the button never take the press themselves.
  assert.match(paint, /if \(shown === floatShown\) return;\s*floatShown = shown;/);
  assert.equal(paint.match(/pointer-events:none/g)?.length, 2);
  assert.match(page, /watch\(\[micShown, blocked\], paintFloat\);/);
});

test("slow pictures and state reads do not pile up in front of a mute", () => {
  const load = body("async function loadPicture(");
  assert.match(load, /if \(loading\.has\(key\)\) return;\s*loading\.add\(key\);/);
  assert.match(load, /finally \{\s*loading\.delete\(key\);/);
  assert.match(page, /const pollTimed = \(\) => \{\s*if \(!pollRun\) void poll\(\);/);
  assert.match(page, /setInterval\(pollTimed, 1000\)/);
});

test("the close question keeps the keyboard inside it and Escape keeps the window", () => {
  assert.match(page, /role="alertdialog"[^>]*@keydown\.esc\.prevent="answer\(false\)"[^>]*@keydown\.tab\.prevent="askTab"/);
});

test("the page trusts the helper's mark for its own window, not a loose title match", () => {
  assert.doesNotMatch(page, /title\.includes\(document\.title\)/);
});
