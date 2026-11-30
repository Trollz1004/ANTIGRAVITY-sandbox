#!/usr/bin/env node
/**
 * verify-lightx2v-assets — production mount gate for the LightX2V SFW stage.
 *
 * An asset may mount into the 3D Mission OS control room only when it has:
 *   1. a real 64-hex SHA-256 hash recorded in the manifest (and, when the file is
 *      present on disk, a hash that actually matches the bytes), and
 *   2. an explicit "fableApproved": true sign-off flag.
 * The CLI additionally requires every declared file to exist in the stage, so a
 * hash typed into the manifest cannot stand in for bytes that were never written.
 * Any path that escapes the stage directory or crosses the SFW / mission-scope
 * boundary blocks the whole asset, regardless of its hash.
 *
 * Usage: node scripts/verify-lightx2v-assets.mjs [--json] [--stage <dir>]
 * Exit: 0 every asset verified and signed off, 1 one or more assets blocked.
 */
import { createHash } from "node:crypto";
import { readFileSync, existsSync } from "node:fs";
import { dirname, resolve, relative, isAbsolute, sep } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_STAGE_DIR = resolve(HERE, "../services/mission-control/public/assets/lightx2v-staged");
export const DEFAULT_MANIFEST = resolve(DEFAULT_STAGE_DIR, "lightx2v-manifest.json");

const SHA256_RE = /^[a-f0-9]{64}$/i;

export const REASON = {
  MISSING_PATH: "MISSING_PATH",
  OUT_OF_STAGE: "OUT_OF_STAGE",
  SFW_BOUNDARY_VIOLATION: "SFW_BOUNDARY_VIOLATION",
  MISSING_SHA256: "MISSING_SHA256",
  MISSING_FABLE_SIGNOFF: "MISSING_FABLE_SIGNOFF",
  SHA_MISMATCH: "SHA_MISMATCH",
  MISSING_FILE: "MISSING_FILE",
  UNSUPPORTED_KIND: "UNSUPPORTED_KIND",
};

/** Every asset declaration in the manifest, with the slot it came from. */
export function collectAssets(manifest) {
  const assets = [];
  for (const ref of manifest.approvedReferences ?? []) {
    assets.push({ ...ref, slot: "approvedReferences" });
  }
  for (const [slot, declaration] of Object.entries(manifest.slots ?? {})) {
    for (const asset of declaration.assets ?? []) {
      assets.push({ ...asset, slot });
    }
  }
  return assets;
}

function insideStage(stageDir, assetPath) {
  if (isAbsolute(assetPath)) return null;
  const target = resolve(stageDir, assetPath);
  const rel = relative(stageDir, target);
  if (rel.startsWith("..") || isAbsolute(rel)) return null;
  return target;
}

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

/**
 * @returns {{ok: boolean, stageDir: string, mounted: object[], blocked: object[], checkedAt: string}}
 */
export function verifyStage({ manifest, stageDir = DEFAULT_STAGE_DIR, requireFiles = false, now = new Date() }) {
  const blockedSegments = (manifest.policy?.blockedPathSegments ?? []).map((s) => s.toLowerCase());
  const mounted = [];
  const blocked = [];

  for (const asset of collectAssets(manifest)) {
    const reasons = [];
    const id = asset.id ?? "(unnamed)";

    if (!asset.path || typeof asset.path !== "string") {
      reasons.push({ code: REASON.MISSING_PATH, detail: "asset has no path" });
    }

    if (asset.path) {
      const lowered = asset.path.toLowerCase();
      const segment = blockedSegments.find((s) => lowered.includes(s));
      if (segment) {
        reasons.push({ code: REASON.SFW_BOUNDARY_VIOLATION, detail: `path contains "${segment}"` });
      }
      const resolved = insideStage(stageDir, asset.path);
      if (!resolved) {
        reasons.push({ code: REASON.OUT_OF_STAGE, detail: "path escapes the staging directory" });
      } else {
        const hasFile = existsSync(resolved);
        if (!hasFile && requireFiles) {
          reasons.push({ code: REASON.MISSING_FILE, detail: `expected file at ${asset.path}` });
        }
        if (hasFile && typeof asset.sha256 === "string" && SHA256_RE.test(asset.sha256)) {
          const actual = sha256File(resolved);
          if (actual !== asset.sha256.toLowerCase()) {
            reasons.push({ code: REASON.SHA_MISMATCH, detail: `expected ${asset.sha256}, got ${actual}` });
          }
        }
      }
    }

    if (typeof asset.sha256 !== "string" || !SHA256_RE.test(asset.sha256)) {
      reasons.push({ code: REASON.MISSING_SHA256, detail: "no verified 64-hex SHA-256 hash recorded" });
    }

    if (asset.fableApproved !== true) {
      reasons.push({ code: REASON.MISSING_FABLE_SIGNOFF, detail: '"fableApproved": true is required' });
    }

    if (reasons.length === 0) {
      mounted.push({ id, slot: asset.slot, path: asset.path, sha256: asset.sha256, fableApproved: true });
    } else {
      blocked.push({ id, slot: asset.slot, path: asset.path ?? null, reasons });
    }
  }

  return { ok: blocked.length === 0, stageDir, mounted, blocked, checkedAt: now.toISOString() };
}

function main(argv) {
  const jsonOnly = argv.includes("--json");
  const stageFlag = argv.indexOf("--stage");
  const stageDir = stageFlag >= 0 && argv[stageFlag + 1] ? resolve(argv[stageFlag + 1]) : DEFAULT_STAGE_DIR;
  const manifestPath = resolve(stageDir, "lightx2v-manifest.json");

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    const failure = { ok: false, error: `cannot read manifest: ${error.message}`, manifestPath };
    console.log(JSON.stringify(failure, null, 2));
    return 1;
  }

  const result = verifyStage({ manifest, stageDir, requireFiles: true });
  if (jsonOnly) {
    console.log(JSON.stringify({ manifestPath, ...result }, null, 2));
  } else {
    console.log(`LightX2V stage gate — ${manifestPath}`);
    console.log(`  mounted: ${result.mounted.length}   blocked: ${result.blocked.length}`);
    for (const asset of result.blocked) {
      console.log(`  BLOCKED ${asset.id} (${asset.slot})`);
      for (const reason of asset.reasons) console.log(`    - ${reason.code}: ${reason.detail}`);
    }
    console.log(result.ok ? "  RESULT: all assets verified — safe to mount" : "  RESULT: mount refused");
  }
  return result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exit(main(process.argv.slice(2)));
}
