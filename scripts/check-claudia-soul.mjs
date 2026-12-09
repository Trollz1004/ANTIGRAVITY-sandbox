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
 */
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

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

function extractPrompt(text) {
  const start = text.indexOf(metadata.markers.start);
  const end = text.indexOf(metadata.markers.end);
  if (start < 0 || end <= start) throw new Error("prompt markers missing");
  return text.slice(start + metadata.markers.start.length, end).trim();
}

const problems = [];
if (source !== snapshot) problems.push("SOUL.source.md differs from the house file");
if (copy.split("\n")[0] !== metadata.sourceLine) problems.push("the copy's first line does not name the source");
const body = copy.trim().split("\n").slice(2).join("\n");
if (body !== extractPrompt(source)) problems.push("CLAUDIA-PROMPT.md differs from the house prompt block");

if (problems.length > 0) {
  for (const problem of problems) console.error(`DRIFT: ${problem}`);
  process.exit(1);
}

console.log(`ok — vendored Claudia soul matches ${resolve(sourceFile)} (source commit ${metadata.sourceCommit})`);
