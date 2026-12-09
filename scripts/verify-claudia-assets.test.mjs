import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { MANIFEST_PATH, REASON, verifyClaudiaAssets } from "./verify-claudia-assets.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, "..");
const realManifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));

const sha256 = (text) => createHash("sha256").update(text).digest("hex");

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "claudia-gate-"));
  writeFileSync(join(root, "avatar.vue"), "three.js geometry");
  return root;
}

function asset(extra = {}) {
  return {
    id: "avatar",
    kind: "threejs-geometry",
    path: "avatar.vue",
    sha256: sha256("three.js geometry"),
    license: "private",
    source: "written here",
    ...extra,
  };
}

test("the checked-in Claudia assets all pass", () => {
  const result = verifyClaudiaAssets({ manifest: realManifest, root: repoRoot });
  assert.equal(result.ok, true, JSON.stringify(result.blocked));
  assert.equal(result.mounted.length, realManifest.assets.length);
});

test("an empty manifest is refused, not a green gate", () => {
  const root = fixture();
  try {
    for (const manifest of [{}, { assets: [] }]) {
      const result = verifyClaudiaAssets({ manifest, root });
      assert.equal(result.ok, false);
      assert.equal(result.mounted.length, 0);
      assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.EMPTY_MANIFEST));
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a matching hash, license and source pass", () => {
  const root = fixture();
  try {
    assert.equal(verifyClaudiaAssets({ manifest: { assets: [asset()] }, root }).ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a tampered file fails on its hash", () => {
  const root = fixture();
  try {
    writeFileSync(join(root, "avatar.vue"), "tampered");
    const result = verifyClaudiaAssets({ manifest: { assets: [asset()] }, root });
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.SHA_MISMATCH));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a missing license, source or kind is refused", () => {
  const root = fixture();
  try {
    for (const [field, code] of [
      ["license", REASON.MISSING_LICENSE],
      ["source", REASON.MISSING_SOURCE],
      ["kind", REASON.MISSING_KIND],
    ]) {
      const result = verifyClaudiaAssets({ manifest: { assets: [asset({ [field]: "" })] }, root });
      assert.equal(result.ok, false, field);
      assert.ok(result.blocked[0].reasons.some((reason) => reason.code === code), field);
    }
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an SFW-blocked path is refused even with a valid hash", () => {
  const root = fixture();
  try {
    const result = verifyClaudiaAssets({
      manifest: { assets: [asset({ path: "adult/avatar.vue" })] },
      root,
    });
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.SFW_BOUNDARY_VIOLATION));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a path that escapes the repo is refused", () => {
  const root = fixture();
  try {
    const result = verifyClaudiaAssets({ manifest: { assets: [asset({ path: "../outside.vue" })] }, root });
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.OUT_OF_ROOT));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
