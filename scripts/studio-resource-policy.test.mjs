import assert from "node:assert/strict";
import test from "node:test";

import { isAllowedResource } from "../services/mission-control/src/studio/resource-policy.ts";

const page = "http://127.0.0.1:3005/";
const file = "blob:http://127.0.0.1:3005/abc";

test("the local file itself is allowed", () => {
  assert.equal(isAllowedResource(file, file, page), true);
});

test("a data URI is allowed", () => {
  assert.equal(isAllowedResource(file, "data:image/png;base64,AAAA", page), true);
});

test("a same-origin path is blocked", () => {
  assert.equal(isAllowedResource(file, "/api/secret", page), false);
});

test("another blob is blocked", () => {
  assert.equal(isAllowedResource(file, "blob:http://127.0.0.1:3005/other", page), false);
});

test("an outside URL is blocked", () => {
  assert.equal(isAllowedResource(file, "https://example.com/x.png", page), false);
});
