#!/usr/bin/env node
/**
 * verify-character-sheets — gate every character sheet in the studio.
 *
 * Usage: node scripts/verify-character-sheets.mjs [--json]
 * Exit: 0 every sheet mounts, 1 one or more sheets are blocked.
 */
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { listCharacterSheets, SHEET_DIR, verifyCharacterSheets } from "./lib/character-sheet.mjs";

function main(argv) {
  const jsonOnly = argv.includes("--json");
  const result = verifyCharacterSheets({});

  if (jsonOnly) {
    console.log(JSON.stringify({ sheetDir: SHEET_DIR, ...result }, null, 2));
  } else {
    console.log(`Character sheet gate — ${SHEET_DIR}`);
    console.log(`  sheets: ${result.mounted.length + result.blocked.length}   mounted: ${result.mounted.length}   blocked: ${result.blocked.length}`);
    for (const sheet of result.mounted) {
      console.log(`  MOUNTED ${sheet.id} (${sheet.role}) — ${sheet.assets.length} assets`);
    }
    for (const sheet of result.blocked) {
      console.log(`  BLOCKED ${sheet.id}`);
      for (const reason of sheet.reasons) console.log(`    - ${reason.code}: ${reason.detail}`);
    }
    console.log(result.ok ? "  RESULT: every character sheet mounts" : "  RESULT: gate refused");
  }
  return result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === resolve(fileURLToPath(import.meta.url))) {
  process.exit(main(process.argv.slice(2)));
}
