#!/usr/bin/env node
/**
 * verify-studio-glb — the mount gate for the studio's rig fixture.
 *
 * It reads the manifest, hashes every GLB, checks the three levels of detail,
 * the VRM bone names, the outfit materials, the morph targets, the normalized
 * skin weights and the Khronos validator. One failure refuses the whole set.
 *
 * Usage: node scripts/verify-studio-glb.mjs [--json] [--manifest <path>]
 * Exit: 0 the set may mount, 1 it is refused.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import {
  MANIFEST_PATH,
  REQUIRED_EXPRESSIONS,
  checkManifest,
  inspectGlb,
  validateGlb,
} from "./lib/studio-glb.mjs";

export async function verifyStudio({ manifestPath = MANIFEST_PATH } = {}) {
  const result = { ok: false, manifestPath, mounted: [], blocked: [], checkedAt: new Date().toISOString() };

  let manifest;
  try {
    manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  } catch (error) {
    result.blocked.push({ id: "(manifest)", reasons: [{ code: "INVALID_JSON", detail: error.message }] });
    return result;
  }

  const manifestProblems = checkManifest(manifest);
  if (manifestProblems.length > 0) {
    result.blocked.push({ id: manifest.character ?? "(manifest)", reasons: manifestProblems });
    return result;
  }

  for (const asset of [...manifest.assets].sort((a, b) => a.lod - b.lod)) {
    const target = resolve(dirname(manifestPath), "../../..", asset.path);
    const reasons = [];
    try {
      const inspected = await inspectGlb(target);
      reasons.push(...inspected.problems);

      if (inspected.summary.triangles !== asset.triangles) {
        reasons.push({
          code: "TRIANGLE_COUNT_MISMATCH",
          detail: `manifest says ${asset.triangles}, GLB has ${inspected.summary.triangles}`,
        });
      }
      if (asset.lod === 0) {
        for (const expression of REQUIRED_EXPRESSIONS) {
          if (!inspected.summary.morphTargets.includes(expression)) {
            reasons.push({ code: "MISSING_MORPH", detail: `LOD0 has no "${expression}" morph target` });
          }
        }
      }

      const report = await validateGlb(target);
      if (report.issues.numErrors > 0) {
        reasons.push({
          code: "VALIDATOR_ERRORS",
          detail: `${report.issues.numErrors} Khronos validator error(s): ${report.issues.messages
            .filter((message) => message.severity === 0)
            .slice(0, 3)
            .map((message) => message.code)
            .join(", ")}`,
        });
      }

      if (reasons.length === 0) {
        result.mounted.push({
          id: asset.id,
          lod: asset.lod,
          triangles: asset.triangles,
          bytes: asset.bytes,
          joints: inspected.summary.joints.length,
          materials: inspected.summary.materials.length,
          morphs: inspected.summary.morphTargets,
          validator: { errors: report.issues.numErrors, warnings: report.issues.numWarnings },
        });
      } else {
        result.blocked.push({ id: asset.id, path: asset.path, reasons });
      }
    } catch (error) {
      result.blocked.push({
        id: asset.id,
        path: asset.path,
        reasons: [{ code: "INVALID_GLB", detail: error.message }],
      });
    }
  }

  result.ok = result.blocked.length === 0 && result.mounted.length === 3;
  return result;
}

async function main(argv) {
  const jsonOnly = argv.includes("--json");
  const flag = argv.indexOf("--manifest");
  const manifestPath = flag >= 0 && argv[flag + 1] ? resolve(argv[flag + 1]) : MANIFEST_PATH;
  const result = await verifyStudio({ manifestPath });

  if (jsonOnly) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Studio GLB gate — ${manifestPath}`);
    console.log(`  mounted: ${result.mounted.length}   blocked: ${result.blocked.length}`);
    for (const asset of result.mounted) {
      console.log(
        `  MOUNT ${asset.id}: ${asset.triangles} triangles, ${asset.bytes} bytes, ${asset.joints} joints, ` +
          `${asset.materials} materials, morphs ${asset.morphs.join(",") || "(none)"}, ` +
          `validator ${asset.validator.errors} errors / ${asset.validator.warnings} warnings`,
      );
    }
    for (const asset of result.blocked) {
      console.log(`  BLOCKED ${asset.id}${asset.path ? ` (${asset.path})` : ""}`);
      for (const reason of asset.reasons) console.log(`    - ${reason.code}: ${reason.detail}`);
    }
    console.log(result.ok ? "  RESULT: the studio set may mount" : "  RESULT: mount refused");
  }
  return result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
