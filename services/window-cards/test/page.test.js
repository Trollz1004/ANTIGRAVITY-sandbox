// The screen is a Vue file with no test runner of its own, so these read its source.
// They guard two promises about the microphone that a reviewer found broken once.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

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
  assert.match(page, /mic\.on \|\| state\.value\?\.mic\.unsure \? muteNow\(\)/);
});

test("Yes and No on a close question do not wait behind another action, and choices grey out while one runs", () => {
  assert.match(page, /const answer = [^;]*actNow\(yes \? "\/confirm" : "\/cancel"/);
  assert.match(page, /class="wc-chip" :disabled="busy" @click="pick\(choice\)"/);
});

test("a fresh close question ignores presses for a moment, so a double press cannot answer two", () => {
  assert.match(page, /Date\.now\(\) - askShownAt >= ASK_SETTLE_MS && actNow/);
  assert.match(page, /if \(!id\) return;\n\s*askShownAt = Date\.now\(\);/);
});
