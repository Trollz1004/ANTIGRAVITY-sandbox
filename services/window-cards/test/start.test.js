import assert from "node:assert/strict";
import { test } from "node:test";
import { createWindowCards } from "../src/index.js";

test("a helper that cannot start shows fixed words, never the reason, and asks for a fresh start", async (t) => {
  const logged = [];
  t.mock.method(console, "error", (...parts) => logged.push(parts.map(String).join(" ")));
  let asked = 0;
  const secret = "C:\\Users\\somebody\\AppData\\Local\\MissionOS\\window-cards\\WindowBridge.exe";
  const cards = await createWindowCards({
    demo: false,
    onBridgeExit: () => (asked += 1),
    start: async () => {
      throw new Error(`The window bridge did not start: spawn ${secret} EPERM`);
    },
  });
  const state = await cards.core.getState();
  cards.close();
  assert.equal(asked, 1);
  assert.equal(state.demo, true);
  assert.ok(state.problems.some((line) => /could not start/.test(line)));
  assert.ok(state.problems.every((line) => !line.includes("somebody") && !line.includes("\\")));
  // The reason is kept for the person at the PC, in the terminal.
  assert.ok(logged.some((line) => line.includes("EPERM")));
});
