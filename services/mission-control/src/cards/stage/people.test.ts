import { test } from "node:test";
import assert from "node:assert/strict";
import { AI_FRIENDS, HANDS, PEOPLE, peopleRowState, listsFor, visibleHands } from "./people.ts";
import { SHOW_ADMIN_VIEWS } from "./config.ts";

const ALLOWED_STATES = ["Not connected yet", "Opens its own app"];

test("AI friends are the five named rows with our own letter badge", () => {
  assert.deepEqual(AI_FRIENDS.map((r) => r.name), ["Claude", "Gemini", "Grok", "Codex", "Muse"]);
  for (const row of AI_FRIENDS) {
    assert.equal(row.badge.length, 1, `${row.name} badge is one letter`);
    assert.ok(row.job.length > 0, `${row.name} has a one-line job`);
    assert.ok(ALLOWED_STATES.includes(row.state), `${row.name} has a truthful state`);
    assert.ok(!/online|busy/i.test(row.state), "never Online or Busy");
  }
});

test("Hands are the two named rows with truthful states", () => {
  assert.deepEqual(HANDS.map((r) => r.name), ["Buffy", "DeepAI Code"]);
  for (const row of HANDS) {
    assert.equal(row.badge.length, 1);
    assert.ok(row.job.length > 0);
    assert.ok(ALLOWED_STATES.includes(row.state));
    assert.ok(!/online|busy/i.test(row.state));
  }
  assert.equal(PEOPLE.length, AI_FRIENDS.length + HANDS.length);
});

test("states carry word and shape together", () => {
  const notYet = peopleRowState("Not connected yet");
  assert.equal(notYet.word, "Not connected yet");
  assert.equal(notYet.shape, "hollow");
  const ownApp = peopleRowState("Opens its own app");
  assert.equal(ownApp.word, "Opens its own app");
  assert.equal(ownApp.shape, "arrow");
  assert.equal(AI_FRIENDS.find((r) => r.name === "Gemini")?.state, "Not connected yet");
  assert.equal(AI_FRIENDS.find((r) => r.name === "Claude")?.state, "Opens its own app");
  assert.equal(HANDS.find((r) => r.name === "Buffy")?.state, "Opens its own app");
  assert.equal(HANDS.find((r) => r.name === "DeepAI Code")?.state, "Opens its own app");
});

test("the Hands list can be left out of a customer build with one flag", () => {
  assert.equal(SHOW_ADMIN_VIEWS, true);
  assert.equal(listsFor(true).hands.length, HANDS.length);
  assert.equal(listsFor(false).hands.length, 0);
  assert.equal(listsFor(false).aiFriends.length, AI_FRIENDS.length);
  assert.deepEqual(visibleHands(false), []);
  assert.deepEqual(visibleHands(true).map((r) => r.name), ["Buffy", "DeepAI Code"]);
});
