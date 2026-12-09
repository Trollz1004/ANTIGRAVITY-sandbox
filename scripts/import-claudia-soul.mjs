#!/usr/bin/env node
/**
 * import-claudia-soul — vendor Claudia's prompt from the house source.
 *
 * The source of truth is .agents/subagents/claudia/SOUL.md in
 * Trollz1004/ANTIGRAVITY. This script only reads a local checkout: it never
 * fetches, browses or scrapes. It writes three files into src/claudia/:
 *
 *   SOUL.source.md      byte-for-byte snapshot, used by the drift test
 *   CLAUDIA-PROMPT.md   the prompt copy; first line names the source of truth
 *   soul.json           repo, path, commits, SHA-256 values, copy date
 *
 * Usage:
 *   node scripts/import-claudia-soul.mjs \
 *     --source ../ANTIGRAVITY/.agents/subagents/claudia/SOUL.md \
 *     [--commit <sha>] [--head <sha>]
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT_DIR = resolve(ROOT, "services/mission-control/src/claudia");

const SOURCE_REPO = "Trollz1004/ANTIGRAVITY";
const SOURCE_PATH = ".agents/subagents/claudia/SOUL.md";
const SOURCE_LINE = `Source of truth: ${SOURCE_PATH} in ${SOURCE_REPO}.`;
const START = "<!-- CLAUDIA-PROMPT:START -->";
const END = "<!-- CLAUDIA-PROMPT:END -->";

const argv = process.argv.slice(2);
const arg = (name) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const sourceFile = arg("source");
if (!sourceFile) {
  console.error("Usage: node scripts/import-claudia-soul.mjs --source <path to SOUL.md> [--commit <sha>] [--head <sha>]");
  process.exit(2);
}

const sourcePath = resolve(sourceFile);
// Git on Windows can check SOUL.md out with CRLF line endings. Vendor and hash LF text only,
// so the recorded hashes hold on every platform and in every fresh checkout.
const source = readFileSync(sourcePath, "utf8").replace(/\r\n/g, "\n");
const start = source.indexOf(START);
const end = source.indexOf(END);
if (start < 0 || end < 0 || end <= start) {
  console.error(`No ${START} ... ${END} prompt block found in ${sourcePath}`);
  process.exit(1);
}

const prompt = source.slice(start + START.length, end).trim();
if (!prompt.startsWith("You are Claudia")) {
  console.error("The prompt block does not start with 'You are Claudia'; refusing to vendor it.");
  process.exit(1);
}

const git = (cwd, ...args) => execFileSync("git", ["-C", cwd, ...args], { encoding: "utf8" }).trim();
let defaultCommit = "unknown";
let defaultHead = "unknown";
try {
  const repo = git(dirname(sourcePath), "rev-parse", "--show-toplevel");
  defaultCommit = git(repo, "log", "-1", "--format=%h", "--", SOURCE_PATH);
  defaultHead = git(repo, "rev-parse", "--short", "HEAD");
} catch {
  // A bare copy without a git checkout is still usable; the commit stays unknown.
}

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const promptCopy = `${SOURCE_LINE}\n\n${prompt}\n`;
const metadata = {
  sourceRepo: SOURCE_REPO,
  sourcePath: SOURCE_PATH,
  sourceCommit: arg("commit") ?? defaultCommit,
  sourceHead: arg("head") ?? defaultHead,
  sourceSha256: sha256(source),
  promptCopySha256: sha256(promptCopy),
  copiedAt: new Date().toISOString(),
  sourceLine: SOURCE_LINE,
  markers: { start: START, end: END },
};

writeFileSync(resolve(OUT_DIR, "SOUL.source.md"), source);
writeFileSync(resolve(OUT_DIR, "CLAUDIA-PROMPT.md"), promptCopy);
writeFileSync(resolve(OUT_DIR, "soul.json"), `${JSON.stringify(metadata, null, 2)}\n`);

console.log(`wrote ${OUT_DIR}`);
console.log(`  source ${SOURCE_REPO}/${SOURCE_PATH} @ ${metadata.sourceCommit} (head ${metadata.sourceHead})`);
console.log(`  source sha256 ${metadata.sourceSha256}`);
console.log(`  prompt copy sha256 ${metadata.promptCopySha256}`);
