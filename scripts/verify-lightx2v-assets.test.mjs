import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtempSync, writeFileSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

import { verifyStage, collectAssets, REASON, DEFAULT_STAGE_DIR } from "./verify-lightx2v-assets.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const stageDir = mkdtempSync(join(tmpdir(), "lightx2v-stage-"));

function manifestWith(asset, policy = {}) {
  return {
    version: 1,
    policy: { blockedPathSegments: ["adult", "nsfw", "dating", "youandinotai.com"], ...policy },
    approvedReferences: [asset],
    slots: {},
  };
}

const HASH = (buf) => createHash("sha256").update(buf).digest("hex");

test("FAILING FIRST: an asset with no hash and no sign-off is blocked", () => {
  const manifest = manifestWith({
    id: "holographic-avatar",
    taskId: "af71bc38-83ce-477a-b506-5aa4adcb7f77",
    path: "holographic-avatar.webm",
    sha256: null,
    fableApproved: false,
  });
  const result = verifyStage({ manifest, stageDir });
  assert.equal(result.ok, false, "unverified asset must not mount");
  assert.equal(result.mounted.length, 0);
  const codes = result.blocked[0].reasons.map((r) => r.code);
  assert.ok(codes.includes(REASON.MISSING_SHA256), codes.join(","));
  assert.ok(codes.includes(REASON.MISSING_FABLE_SIGNOFF), codes.join(","));
});

test("a real file with a matching hash and Fable sign-off mounts", () => {
  const bytes = Buffer.from("verified lightx2v overlay bytes");
  writeFileSync(join(stageDir, "overlay.webm"), bytes);
  const manifest = manifestWith({
    id: "overlay",
    path: "overlay.webm",
    sha256: HASH(bytes),
    fableApproved: true,
  });
  const result = verifyStage({ manifest, stageDir, requireFiles: true });
  assert.equal(result.ok, true, JSON.stringify(result.blocked));
  assert.deepEqual(result.mounted.map((a) => a.id), ["overlay"]);
});

test("a hash that does not match the bytes is blocked", () => {
  const bytes = Buffer.from("real bytes");
  writeFileSync(join(stageDir, "mismatch.glb"), bytes);
  const manifest = manifestWith({
    id: "mismatch",
    path: "mismatch.glb",
    sha256: "0".repeat(64),
    fableApproved: true,
  });
  const result = verifyStage({ manifest, stageDir });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((r) => r.code === REASON.SHA_MISMATCH));
});

test("a hash without Fable sign-off is blocked", () => {
  const bytes = Buffer.from("hash only");
  writeFileSync(join(stageDir, "nofable.glb"), bytes);
  const manifest = manifestWith({
    id: "nofable",
    path: "nofable.glb",
    sha256: HASH(bytes),
    fableApproved: false,
  });
  const result = verifyStage({ manifest, stageDir });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((r) => r.code === REASON.MISSING_FABLE_SIGNOFF));
});

test("SFW boundary: adult directory fails even with a valid hash and sign-off", () => {
  const manifest = manifestWith({
    id: "bad-scope",
    path: "adult/hologram.webm",
    sha256: "a".repeat(64),
    fableApproved: true,
  });
  const result = verifyStage({ manifest, stageDir });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((r) => r.code === REASON.SFW_BOUNDARY_VIOLATION));
});

test("SFW boundary: dating-app directory fails", () => {
  for (const path of ["dating/profile.webm", "youandinotai.com/clip.webm", "nsfw/stage.glb"]) {
    const manifest = manifestWith({ id: path, path, sha256: "b".repeat(64), fableApproved: true });
    const result = verifyStage({ manifest, stageDir });
    assert.equal(result.ok, false, path);
    assert.ok(
      result.blocked[0].reasons.some((r) => r.code === REASON.SFW_BOUNDARY_VIOLATION),
      `${path} must violate the SFW boundary`,
    );
  }
});

test("path traversal out of the stage directory is blocked", () => {
  const manifest = manifestWith({
    id: "escape",
    path: "../../package.json",
    sha256: "c".repeat(64),
    fableApproved: true,
  });
  const result = verifyStage({ manifest, stageDir });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((r) => r.code === REASON.OUT_OF_STAGE));
});

test("a typed-in hash with no bytes on disk cannot mount, even with sign-off", () => {
  const manifest = manifestWith({
    id: "typed-hash",
    path: "never-written.webm",
    sha256: "d".repeat(64),
    fableApproved: true,
  });
  const result = verifyStage({ manifest, stageDir, requireFiles: true });
  assert.equal(result.ok, false, "a typed-in hash must not stand in for bytes");
  assert.equal(result.mounted.length, 0);
  assert.ok(result.blocked[0].reasons.some((r) => r.code === REASON.MISSING_FILE), JSON.stringify(result.blocked));
});

test("CLI refuses a manifest-only asset that carries a shaped hash and sign-off", () => {
  const dir = mkdtempSync(join(tmpdir(), "lightx2v-cli-"));
  writeFileSync(
    join(dir, "lightx2v-manifest.json"),
    JSON.stringify(
      manifestWith({ id: "typed", path: "ghost.webm", sha256: "e".repeat(64), fableApproved: true }),
    ),
  );
  const run = spawnSync(process.execPath, [resolve(here, "verify-lightx2v-assets.mjs"), "--json", "--stage", dir], {
    encoding: "utf8",
  });
  assert.equal(run.status, 1, (run.stdout ?? "") + (run.stderr ?? ""));
  const out = JSON.parse(run.stdout);
  assert.equal(out.mounted.length, 0);
  assert.ok(out.blocked[0].reasons.some((r) => r.code === REASON.MISSING_FILE), JSON.stringify(out.blocked));
});

test("REAL repo manifest: the stage is closed until Fable signs off", () => {
  const manifest = JSON.parse(readFileSync(resolve(DEFAULT_STAGE_DIR, "lightx2v-manifest.json"), "utf8"));
  const assets = collectAssets(manifest);
  assert.equal(assets.length, 1);
  assert.equal(assets[0].taskId, "af71bc38-83ce-477a-b506-5aa4adcb7f77");
  const result = verifyStage({ manifest, stageDir: DEFAULT_STAGE_DIR });
  assert.equal(result.ok, false, "no asset may mount before its real hash and sign-off land");
  assert.equal(result.mounted.length, 0);
});
