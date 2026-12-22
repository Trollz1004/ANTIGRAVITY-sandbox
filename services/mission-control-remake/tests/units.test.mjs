import test from "node:test";
import assert from "node:assert/strict";
import { heartbeatLevel, HEARTBEAT_CRITICAL_SEC, HEARTBEAT_WARN_SEC } from "../server/heartbeat.mjs";
import { validateIdentity } from "../server/identity.mjs";
import { containsSensitive, filterStream, isFilteredEvent } from "../server/stream.mjs";
import { sanitizeText, summarizeFleet } from "../server/fleet.mjs";

test("heartbeat levels change at five minutes and fifteen minutes", () => {
  assert.equal(heartbeatLevel(0), "ok");
  assert.equal(heartbeatLevel(HEARTBEAT_WARN_SEC - 1), "ok");
  assert.equal(heartbeatLevel(HEARTBEAT_WARN_SEC), "warn");
  assert.equal(heartbeatLevel(HEARTBEAT_CRITICAL_SEC - 1), "warn");
  assert.equal(heartbeatLevel(HEARTBEAT_CRITICAL_SEC), "critical");
});

test("identity validation requires both lines and bars Claude from the product name", () => {
  assert.deepEqual(validateIdentity({ productName: " Mission Control ", companyLine: " Joshua's AI Company " }).value, {
    productName: "Mission Control",
    companyLine: "Joshua's AI Company",
  });
  assert.match(validateIdentity({ productName: "", companyLine: "x" }).error, /Product name/);
  assert.match(validateIdentity({ productName: "x", companyLine: "" }).error, /Company line/);
  assert.match(validateIdentity({ productName: "Claude Desk", companyLine: "x" }).error, /Claude/);
  assert.match(validateIdentity({ productName: "x".repeat(61), companyLine: "y" }).error, /60/);
});

test("stream filter catches secret shapes, private flags and personal details", () => {
  const secrets = [
    ["gh", "p_", "abcdefghijklmnop"].join(""),
    ["sk", "-", "abcdefghijklmnop"].join(""),
    ["Bearer", " ", "abcdefghijklmnop"].join(""),
    ["token", "=", "example-value"].join(""),
    ["pass", "word", ":", "hunter2-example"].join(""),
    ["https:", "", "example.invalid", "Hook"].join("/") + "?key=" + "abcdefgh",
    ["jane", "example.invalid"].join("@"),
    ["555", "123", "4567"].join("-"),
  ];
  for (const text of secrets) assert.equal(containsSensitive(text), true, `missed: ${text.slice(0, 8)}`);
  assert.equal(containsSensitive("Stall thresholds wired at five minutes."), false);
  assert.equal(containsSensitive("Secret filter is on and private events are dropped."), false);

  assert.equal(isFilteredEvent({ summary: "hello", private: true }), true);
  assert.equal(isFilteredEvent({ summary: "hello", visibility: "private" }), true);
  assert.equal(isFilteredEvent({ summary: "hello", lane: "private-ops" }), true);
  assert.equal(isFilteredEvent({ summary: "hello", lane: "claude-code" }, { private: true }), true);
  assert.equal(isFilteredEvent({ summary: "Internal draft note for the board" }), true);
  assert.equal(isFilteredEvent({ summary: "Public task comment", lane: "claude-code" }), false);
  assert.equal(isFilteredEvent(null), true);

  const result = filterStream(
    [
      { id: "a", at: "2026-12-22T05:00:00.000Z", summary: "Public comment", lane: "codex" },
      { id: "b", at: "2026-12-22T05:01:00.000Z", summary: "token=example-value", lane: "codex" },
      { id: "c", at: "2026-12-22T05:02:00.000Z", summary: "Hidden note", lane: "codex", private: true },
    ],
    [],
  );
  assert.equal(result.visibleCount, 1);
  assert.equal(result.filteredCount, 2);
  assert.equal(result.events[0].id, "a");
});

test("fleet text sanitizer removes address shapes but keeps normal text", () => {
  const ip = ["10", "0", "0", "5"].join(".");
  const url = ["https:", "", "example.invalid", "path"].join("/");
  const hostPort = ["node", "example"].join(".") + ":" + String(4000 + 100);
  assert.equal(sanitizeText(`Service at ${ip} is up`).includes(ip), false);
  assert.equal(sanitizeText(`See ${url}`).includes("example.invalid"), false);
  assert.equal(sanitizeText(`Connect ${hostPort}`).includes("example.invalid"), false);
  const ipPort = ip + ":" + String(4000 + 100);
  const ipPortText = sanitizeText(`Service at ${ipPort} is up`);
  assert.equal(ipPortText.includes(ip), false);
  assert.equal(ipPortText.includes(":" + String(4000 + 100)), false);
  const v6 = ["fe80", "", "1"].join(":");
  const v6Text = sanitizeText(`Listener [${v6}]:${String(4000 + 100)} and ${v6}`);
  assert.equal(v6Text.includes("fe80"), false);
  assert.equal(v6Text.includes(String(4000 + 100)), false);
  assert.equal(sanitizeText("Running since 2026-12-11"), "Running since 2026-12-11");
  assert.equal(sanitizeText("Checked 06:10"), "Checked 06:10");

  const summary = summarizeFleet({
    updated: "2026-12-11",
    nodes: { n: { id: "n", name: "Node", role: "workshop", harnesses: ["codex"], host: "PRIVATE_HOST_MARKER" } },
    services: [
      { id: "s", name: "Svc", node: "n", status: "running", ownerLane: "codex", port: "PRIVATE_PORT_MARKER" },
    ],
  });
  const raw = JSON.stringify(summary);
  assert.equal(raw.includes("PRIVATE_HOST_MARKER"), false);
  assert.equal(raw.includes("PRIVATE_PORT_MARKER"), false);
  assert.equal(summary.counts.running, 1);
});

test("stream visible count is not capped at the page size", () => {
  const events = Array.from({ length: 85 }, (_, i) => ({
    id: `e-${i}`,
    at: new Date(Date.UTC(2026, 11, 22, 0, 0, i)).toISOString(),
    lane: "codex",
    summary: `Public event ${i}`,
  }));
  const result = filterStream(events, []);
  assert.equal(result.visibleCount, 85);
  assert.equal(result.events.length, 80);
  assert.equal(result.filteredCount, 0);
  assert.equal(result.totalCount, 85);
});
