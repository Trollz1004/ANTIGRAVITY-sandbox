import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

import { CLAUDIA_SHEET_PATH, REASON, verifyClaudiaAssets } from "./verify-claudia-assets.mjs";

const realSheet = JSON.parse(readFileSync(CLAUDIA_SHEET_PATH, "utf8"));

const withSheet = (patch) => ({ ...realSheet, ...patch });
const withAssets = (patch) => withSheet({ assets: realSheet.assets.map((asset, index) => (index === 0 ? { ...asset, ...patch } : asset)) });

test("Claudia's checked-in sheet mounts all three assets", () => {
  const result = verifyClaudiaAssets({ sheet: realSheet });
  assert.equal(result.ok, true, JSON.stringify(result.blocked));
  assert.equal(result.mounted.length, 3);
});

test("a sheet with no assets is refused, not a green gate", () => {
  const result = verifyClaudiaAssets({ sheet: withSheet({ assets: [] }) });
  assert.equal(result.ok, false);
  assert.equal(result.mounted.length, 0);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.EMPTY_MANIFEST));
});

test("a tampered file fails on its hash", () => {
  const result = verifyClaudiaAssets({ sheet: withAssets({ sha256: "0".repeat(64) }) });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.SHA_MISMATCH));
});

test("an unknown license is refused", () => {
  const result = verifyClaudiaAssets({ sheet: withAssets({ license: "CC-BY-NC-4.0" }) });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.UNKNOWN_LICENSE));
});

test("a missing hash is refused", () => {
  const result = verifyClaudiaAssets({ sheet: withAssets({ sha256: undefined }) });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.MISSING_SHA256));
});

test("a body without a top is refused", () => {
  const outfit = { ...realSheet.outfit, top: { item: "", material: null, asset: null } };
  const result = verifyClaudiaAssets({ sheet: withSheet({ outfit }) });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.MISSING_GARMENT));
});

test("a bone name that is not VRM humanoid is refused", () => {
  const body = {
    ...realSheet.body,
    rig: { ...realSheet.body.rig, bones: [...realSheet.body.rig.bones, "claudiaRoot"] },
  };
  const result = verifyClaudiaAssets({ sheet: withSheet({ body }) });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.UNKNOWN_BONE));
});
