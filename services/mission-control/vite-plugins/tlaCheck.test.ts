import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

import { resolveEverystateBin } from "./tlaCheck.ts";

test("everystate resolves to its Node entry, not the Windows shell shim", () => {
  const bin = resolveEverystateBin();
  assert.ok(bin, "everystate must be installed for the live TLA+ check");
  assert.equal(bin.command, process.execPath);
  const [entry] = bin.args;
  assert.match(entry, /everystate\.mjs$/);
  assert.ok(existsSync(entry), `${entry} exists`);
});
