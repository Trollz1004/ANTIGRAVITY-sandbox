import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

import { CLAUDIA_SOURCE_LINE, composeClaudiaPrompt } from "./prompt.ts";

const here = dirname(fileURLToPath(import.meta.url));
const snapshot = readFileSync(resolve(here, "SOUL.source.md"), "utf8");
const copy = readFileSync(resolve(here, "CLAUDIA-PROMPT.md"), "utf8");
const metadata = JSON.parse(readFileSync(resolve(here, "soul.json"), "utf8"));

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

function extractPrompt(source: string): string {
  const start = source.indexOf(metadata.markers.start);
  const end = source.indexOf(metadata.markers.end);
  assert.ok(start >= 0 && end > start, "the source snapshot keeps both prompt markers");
  return source.slice(start + metadata.markers.start.length, end).trim();
}

test("the vendored copy's first line names the house source of truth", () => {
  assert.equal(copy.split("\n")[0], CLAUDIA_SOURCE_LINE);
  assert.match(CLAUDIA_SOURCE_LINE, /^Source of truth: \.agents\/subagents\/claudia\/SOUL\.md in Trollz1004\/ANTIGRAVITY\.$/);
});

test("the copy has not drifted from the vendored source snapshot", () => {
  const body = copy.trim().split("\n").slice(2).join("\n");
  assert.equal(body, extractPrompt(snapshot));
});

test("the source snapshot matches its recorded hash and provenance", () => {
  assert.equal(sha256(snapshot), metadata.sourceSha256);
  assert.equal(sha256(copy), metadata.promptCopySha256);
  assert.equal(metadata.sourceRepo, "Trollz1004/ANTIGRAVITY");
  assert.equal(metadata.sourcePath, ".agents/subagents/claudia/SOUL.md");
  assert.match(metadata.sourceCommit, /^[0-9a-f]{7,40}$/);
});

test("the load-time prompt keeps the work rules and adds the model line", () => {
  const runtime = composeClaudiaPrompt(copy, "test-model");
  assert.ok(runtime.startsWith(CLAUDIA_SOURCE_LINE));
  assert.match(runtime, /You are Claudia, the operator who runs Mission OS\./);
  assert.match(runtime, /A 200 is not proof/);
  assert.match(runtime, /Only Josh can say yes/);
  assert.match(runtime, /Never read a secret aloud/);
  assert.ok(runtime.endsWith("The model running you right now is test-model."));
});

test("an empty model id is refused instead of inventing one", () => {
  assert.throws(() => composeClaudiaPrompt(copy, "  "), /model line/);
});

test("a copy without the source line is refused", () => {
  assert.throws(() => composeClaudiaPrompt("You are Claudia.", "test-model"), /source-of-truth line/);
});
