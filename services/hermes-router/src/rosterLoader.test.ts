import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";

import { loadRoster, validateSelection, isBlockedToken, isBlockedPath } from "./rosterLoader.ts";
import type { RosterIndex } from "./rosterLoader.ts";

const here = dirname(fileURLToPath(import.meta.url));
const indexPath = resolve(here, "../../../.agents/skills/roster-index.json");
const index = JSON.parse(readFileSync(indexPath, "utf8")) as RosterIndex;

test("index loads and is self-consistent", () => {
  const roster = loadRoster(index);
  assert.equal(roster.roles.length, 16);
  assert.equal(roster.policy.maxPrimaryRolesPerTask, 1);
  assert.equal(roster.policy.maxCompanionSkills, 2);
  const ids = new Set(roster.roles.map((r) => r.id));
  assert.equal(ids.size, roster.roles.length, "role ids are unique");
});

test("1 primary + 2 companions passes and returns exact files", () => {
  const result = validateSelection(index, {
    primary: ["design-ui-finish-gate-reviewer"],
    companions: ["testing-evidence-collector", "testing-reality-checker"],
  });
  assert.equal(result.ok, true, JSON.stringify(result.errors));
  assert.deepEqual(result.files, [
    "design/design-ui-finish-gate-reviewer.md",
    "testing/testing-evidence-collector.md",
    "testing/testing-reality-checker.md",
  ]);
});

test("2 primary roles is rejected", () => {
  const result = validateSelection(index, {
    primary: ["design-ui-finish-gate-reviewer", "agents-orchestrator"],
    companions: [],
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === "TOO_MANY_PRIMARY"));
});

test("3 companion skills is rejected", () => {
  const result = validateSelection(index, {
    primary: ["agents-orchestrator"],
    companions: ["testing-evidence-collector", "testing-reality-checker", "design-visual-storyteller"],
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === "TOO_MANY_COMPANIONS"));
});

test("blocked game engines are rejected by token", () => {
  for (const engine of ["unity", "unreal", "godot", "roblox-studio", "visionos"]) {
    assert.equal(isBlockedToken(index, engine), true, engine);
    const result = validateSelection(index, { primary: [engine], companions: [] });
    assert.equal(result.ok, false, engine);
    assert.ok(result.errors.some((e) => e.code === "BLOCKED_ENGINE"), engine);
  }
});

test("blocklisted supply-chain sources are rejected", () => {
  for (const source of ["chat-on-steroids", "opentrap", "folkbench", "GeZi-downloader"]) {
    assert.equal(isBlockedToken(index, source), true, source);
  }
});

test("unknown role id is rejected", () => {
  const result = validateSelection(index, { primary: ["not-a-real-agent"], companions: [] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === "UNKNOWN_ROLE"));
});

test("SFW / mission-scope path segments are rejected", () => {
  assert.equal(isBlockedPath(index, "dating/profile-writer.md"), true);
  assert.equal(isBlockedPath(index, "design/design-ui-finish-gate-reviewer.md"), false);
});

test("a role cannot be both primary and companion", () => {
  const result = validateSelection(index, {
    primary: ["agents-orchestrator"],
    companions: ["agents-orchestrator"],
  });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === "DUPLICATE_ROLE"));
});

test("empty selection needs a primary role", () => {
  const result = validateSelection(index, { primary: [], companions: [] });
  assert.equal(result.ok, false);
  assert.ok(result.errors.some((e) => e.code === "NO_PRIMARY"));
});
