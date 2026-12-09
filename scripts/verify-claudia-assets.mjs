#!/usr/bin/env node
/**
 * verify-claudia-assets — Claudia's entry point into the character sheet gate.
 *
 * Her body is three.js geometry written in this repo and her prompt is a
 * vendored house copy, so no binary mesh is staged. The same gate that checks
 * every character sheet checks hers: each file exists inside the repo, matches
 * its recorded SHA-256, has a known license and a source, wears a full outfit
 * and stays out of SFW-blocked paths.
 *
 * Usage: node scripts/verify-claudia-assets.mjs [--json]
 * Exit: 0 every asset verified, 1 one or more assets blocked.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { CLAUDIA_SHEET_PATH, verifyClaudiaAssets } from "./lib/character-sheet.mjs";

export const MANIFEST_PATH = CLAUDIA_SHEET_PATH;
export { CLAUDIA_SHEET_PATH, REASON, verifyClaudiaAssets } from "./lib/character-sheet.mjs";

function main(argv) {
  const jsonOnly = argv.includes("--json");
  const sheet = JSON.parse(readFileSync(CLAUDIA_SHEET_PATH, "utf8"));
  const result = verifyClaudiaAssets({ sheet });

  if (jsonOnly) {
    console.log(JSON.stringify({ sheetPath: CLAUDIA_SHEET_PATH, ...result }, null, 2));
  } else {
    console.log(`Claudia character sheet gate — ${CLAUDIA_SHEET_PATH}`);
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
