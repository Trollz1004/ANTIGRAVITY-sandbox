#!/usr/bin/env node
/**
 * check-claudia-soul — compare the vendored copy with a local house checkout.
 *
 * This is the live drift check that CI cannot do offline. Run it on a machine
 * with a fresh read-only ANTIGRAVITY clone:
 *
 *   node scripts/check-claudia-soul.mjs \
 *     --source ../ANTIGRAVITY/.agents/subagents/claudia/SOUL.md
 *
 * Exit 0 when the snapshot and the prompt copy still match the house file.
 * Line endings are normalized, because Git on Windows checks out CRLF.
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { compareSoul } from "./lib/claudia-soul.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const VENDORED = resolve(ROOT, "services/mission-control/src/claudia");

const argv = process.argv.slice(2);
const index = argv.indexOf("--source");
const sourceFile = index >= 0 ? argv[index + 1] : undefined;
if (!sourceFile) {
  console.error("Usage: node scripts/check-claudia-soul.mjs --source <path to SOUL.md>");
  process.exit(2);
}

const source = readFileSync(resolve(sourceFile), "utf8");
const snapshot = readFileSync(resolve(VENDORED, "SOUL.source.md"), "utf8");
const copy = readFileSync(resolve(VENDORED, "CLAUDIA-PROMPT.md"), "utf8");
const metadata = JSON.parse(readFileSync(resolve(VENDORED, "soul.json"), "utf8"));

const problems = compareSoul({ source, snapshot, copy, metadata });

if (problems.length > 0) {
  for (const problem of problems) console.error(`DRIFT: ${problem}`);
  process.exit(1);
}

console.log(`ok — vendored Claudia soul matches ${resolve(sourceFile)} (source commit ${metadata.sourceCommit})`);
