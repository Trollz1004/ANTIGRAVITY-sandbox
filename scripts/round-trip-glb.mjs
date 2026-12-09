#!/usr/bin/env node
/**
 * round-trip-glb — export, import, compare.
 *
 * It reads the exported LOD0, writes a fresh GLB from the parsed document,
 * reads that copy again, and compares the joints, materials, expressions and
 * triangle count. It then validates the copy. A change refuses the round trip.
 *
 * Usage: node scripts/round-trip-glb.mjs [--json]
 * Exit: 0 the round trip preserved the character, 1 it did not.
 */
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { NodeIO } from "@gltf-transform/core";

import { MANIFEST_PATH, compareSummaries, summarizeDocument, validateGlb } from "./lib/studio-glb.mjs";

export async function roundTrip({ manifestPath = MANIFEST_PATH } = {}) {
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  const lod0 = manifest.assets.find((asset) => asset.lod === 0);
  if (!lod0) return { ok: false, problems: ["the manifest has no LOD0 asset"] };

  const source = resolve(dirname(manifestPath), "../../..", lod0.path);
  const io = new NodeIO();
  const before = await io.read(source);
  const beforeSummary = summarizeDocument(before);

  const dir = mkdtempSync(join(tmpdir(), "studio-round-trip-"));
  const copyPath = join(dir, "mannequin-lod0.glb");
  try {
    await io.write(copyPath, before);
    const after = await io.read(copyPath);
    const afterSummary = summarizeDocument(after);
    const problems = compareSummaries(beforeSummary, afterSummary);

    const report = await validateGlb(copyPath);
    if (report.issues.numErrors > 0) {
      problems.push(`the round-trip copy has ${report.issues.numErrors} validator error(s)`);
    }

    return {
      ok: problems.length === 0,
      source,
      copy: copyPath,
      before: beforeSummary,
      after: afterSummary,
      problems,
    };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main(argv) {
  const jsonOnly = argv.includes("--json");
  const result = await roundTrip();
  if (jsonOnly) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    console.log(`Studio round trip — ${result.source ?? "(no LOD0)"}`);
    if (result.before) {
      console.log(
        `  joints: ${result.before.joints.length}   materials: ${result.before.materials.length}   ` +
          `expressions: ${result.before.morphTargets.join(",")}   triangles: ${result.before.triangles}`,
      );
    }
    for (const problem of result.problems ?? []) console.log(`  FAILED: ${problem}`);
    console.log(result.ok ? "  RESULT: bones, materials and expressions preserved" : "  RESULT: round trip refused");
  }
  return result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(await main(process.argv.slice(2)));
}
