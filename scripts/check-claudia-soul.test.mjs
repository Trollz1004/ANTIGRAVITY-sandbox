import { test } from "node:test";
import assert from "node:assert/strict";

import { compareSoul, extractPrompt, normalizeEol } from "./lib/claudia-soul.mjs";

const metadata = {
  sourceLine: "Source of truth: .agents/subagents/claudia/SOUL.md in Trollz1004/ANTIGRAVITY.",
  markers: { start: "<!-- CLAUDIA-PROMPT:START -->", end: "<!-- CLAUDIA-PROMPT:END -->" },
};
const blocks = {
  snapshot: `# Soul\r\n${metadata.markers.start}\r\nYou are Claudia.\r\nOnly Josh can say yes.\r\n${metadata.markers.end}\r\n`,
};
const copy = `${metadata.sourceLine}\n\nYou are Claudia.\nOnly Josh can say yes.`;

test("a CRLF checkout of the same soul is not drift", () => {
  const problems = compareSoul({ source: blocks.snapshot, snapshot: blocks.snapshot, copy, metadata });
  assert.deepEqual(problems, []);
});

test("a real prompt change still fails", () => {
  const problems = compareSoul({
    source: blocks.snapshot,
    snapshot: blocks.snapshot,
    copy: `${metadata.sourceLine}\n\nYou are Claudia.\nOnly Josh can say no.`,
    metadata,
  });
  assert.ok(problems.some((problem) => problem.includes("differs from the house prompt block")));
});

test("a missing source line still fails", () => {
  const problems = compareSoul({
    source: blocks.snapshot,
    snapshot: blocks.snapshot,
    copy: `You are Claudia.\nOnly Josh can say yes.`,
    metadata,
  });
  assert.ok(problems.some((problem) => problem.includes("first line")));
});

test("line endings normalize to one form", () => {
  assert.equal(normalizeEol("a\r\nb\r\n"), "a\nb\n");
  assert.equal(extractPrompt(blocks.snapshot, metadata.markers), "You are Claudia.\nOnly Josh can say yes.");
});
