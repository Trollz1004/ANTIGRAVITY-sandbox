#!/usr/bin/env node
/**
 * verify-claudia-assets — gate for Claudia's source-authored assets.
 *
 * Her body is three.js geometry written in this repo and her prompt is a
 * vendored house copy, so no binary mesh is staged. This gate proves the
 * records are real: each file exists inside the repo, matches its recorded
 * SHA-256, has a license and a source, and stays out of SFW-blocked paths.
 *
 * Usage: node scripts/verify-claudia-assets.mjs [--json]
 * Exit: 0 every asset verified, 1 one or more assets blocked.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
export const MANIFEST_PATH = resolve(ROOT, "services/mission-control/src/claudia/asset-manifest.json");
const SHA256_RE = /^[a-f0-9]{64}$/i;
const BLOCKED_SEGMENTS = ["adult", "nsfw", "dating", "youandinotai.com"];

export const REASON = {
  EMPTY_MANIFEST: "EMPTY_MANIFEST",
  MISSING_PATH: "MISSING_PATH",
  OUT_OF_ROOT: "OUT_OF_ROOT",
  SFW_BOUNDARY_VIOLATION: "SFW_BOUNDARY_VIOLATION",
  MISSING_SHA256: "MISSING_SHA256",
  SHA_MISMATCH: "SHA_MISMATCH",
  MISSING_FILE: "MISSING_FILE",
  MISSING_LICENSE: "MISSING_LICENSE",
  MISSING_SOURCE: "MISSING_SOURCE",
  MISSING_KIND: "MISSING_KIND",
};

export function sha256File(path) {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

export function verifyClaudiaAssets({ manifest, root = ROOT, now = new Date() }) {
  const mounted = [];
  const blocked = [];
  const assets = Array.isArray(manifest.assets) ? manifest.assets : [];

  // A gate that lists nothing must refuse, not print a green result.
  if (assets.length === 0) {
    return {
      ok: false,
      root,
      mounted,
      blocked: [
        { id: "(manifest)", path: null, reasons: [{ code: REASON.EMPTY_MANIFEST, detail: "manifest lists no assets" }] },
      ],
      checkedAt: now.toISOString(),
    };
  }

  for (const asset of assets) {
    const reasons = [];
    const id = asset.id ?? "(unnamed)";

    if (!asset.path || typeof asset.path !== "string") {
      reasons.push({ code: REASON.MISSING_PATH, detail: "asset has no path" });
    }
    if (!asset.kind || typeof asset.kind !== "string") {
      reasons.push({ code: REASON.MISSING_KIND, detail: "asset has no kind" });
    }
    if (!asset.license || typeof asset.license !== "string") {
      reasons.push({ code: REASON.MISSING_LICENSE, detail: "asset has no license" });
    }
    if (!asset.source || typeof asset.source !== "string") {
      reasons.push({ code: REASON.MISSING_SOURCE, detail: "asset has no source" });
    }

    if (asset.path && typeof asset.path === "string") {
      const lowered = asset.path.toLowerCase();
      const segment = BLOCKED_SEGMENTS.find((entry) => lowered.includes(entry));
      if (segment) {
        reasons.push({ code: REASON.SFW_BOUNDARY_VIOLATION, detail: `path contains "${segment}"` });
      }

      const target = resolve(root, asset.path);
      const rel = relative(root, target);
      if (rel.startsWith("..") || isAbsolute(rel)) {
        reasons.push({ code: REASON.OUT_OF_ROOT, detail: "path escapes the repository" });
      } else if (!existsSync(target)) {
        reasons.push({ code: REASON.MISSING_FILE, detail: `expected file at ${asset.path}` });
      } else if (typeof asset.sha256 === "string" && SHA256_RE.test(asset.sha256)) {
        const actual = sha256File(target);
        if (actual !== asset.sha256.toLowerCase()) {
          reasons.push({ code: REASON.SHA_MISMATCH, detail: `expected ${asset.sha256}, got ${actual}` });
        }
      }
    }

    if (typeof asset.sha256 !== "string" || !SHA256_RE.test(asset.sha256)) {
      reasons.push({ code: REASON.MISSING_SHA256, detail: "no 64-hex SHA-256 recorded" });
    }

    if (reasons.length === 0) {
      mounted.push({ id, kind: asset.kind, path: asset.path, sha256: asset.sha256 });
    } else {
      blocked.push({ id, path: asset.path ?? null, reasons });
    }
  }

  return { ok: blocked.length === 0, root, mounted, blocked, checkedAt: now.toISOString() };
}

function main(argv) {
  const jsonOnly = argv.includes("--json");
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const result = verifyClaudiaAssets({ manifest });

  if (jsonOnly) {
    console.log(JSON.stringify({ manifestPath: MANIFEST_PATH, ...result }, null, 2));
  } else {
    console.log(`Claudia asset gate — ${MANIFEST_PATH}`);
    console.log(`  mounted: ${result.mounted.length}   blocked: ${result.blocked.length}`);
    for (const asset of result.blocked) {
      console.log(`  BLOCKED ${asset.id}`);
      for (const reason of asset.reasons) console.log(`    - ${reason.code}: ${reason.detail}`);
    }
    console.log(result.ok ? "  RESULT: all Claudia assets verified" : "  RESULT: gate refused");
  }
  return result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exit(main(process.argv.slice(2)));
}
