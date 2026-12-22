import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { getJson, sendJson, startServer } from "./helpers.mjs";
import { importWheelTickets } from "../server/wheel.mjs";

test("health reports the identity and a fresh soak", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { status, body } = await getJson(s.base, "/api/health");
  assert.equal(status, 200);
  assert.equal(body.ok, true);
  assert.equal(body.productName, "Mission Control");
  assert.equal(body.soak.targetHours, 24);
  assert.equal(body.soak.met, false);
  assert.equal(body.soak.oldWheel, "active");
  assert.ok(body.uptimeSec >= 0);
});

test("state carries the one company, projects, ten heads, one direct agent and Josh's five data sets", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { status, body } = await getJson(s.base, "/api/state");
  assert.equal(status, 200);
  assert.equal(body.identity.productName, "Mission Control");
  assert.equal(body.identity.companyLine, "Joshua's AI Company");
  assert.equal(body.company.projects.length, 3);
  assert.equal(body.team.departments.length, 10);
  assert.equal(body.team.directAgents.length, 1);
  assert.equal(body.team.directAgents[0].id, "buffy");
  assert.equal(body.team.directAgents[0].reportsTo, "josh");
  assert.equal(body.agents.length, 11);
  const buffy = body.agents.find((a) => a.id === "agent-buffy");
  assert.ok(buffy, "Buffy agent is wired");
  assert.equal(buffy.name, "Buffy");
  assert.equal(buffy.lane, "freebuff");
  assert.equal(buffy.reportsTo, "josh");
  assert.equal(buffy.level, "ok");
  assert.equal(body.team.execution.maxConcurrentRuns, 1);
  assert.equal(body.team.execution.maxTurnsPerRun, 40);
  assert.equal(body.team.execution.dangerouslySkipPermissions, false);
  assert.equal(body.team.execution.providerKeysAllowed, false);
  assert.equal(body.heartbeat.counts.critical, 2);
  assert.equal(body.heartbeat.counts.warn, 2);
  assert.equal(body.tasks.length, 13);
  assert.equal(body.lanes.length, 6);
  assert.equal(body.stream.filteredCount, 4);
  assert.equal(body.stream.visibleCount, 12);
  assert.ok(body.fleet.configured === false);
});

test("identity is saved as one setting and the product name cannot include Claude", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const good = await sendJson(s.base, "PUT", "/api/settings/identity", {
    productName: "Mission Control",
    companyLine: "Joshua's AI Company",
  });
  assert.equal(good.status, 200);
  assert.deepEqual(good.body.identity, { productName: "Mission Control", companyLine: "Joshua's AI Company" });

  const renamed = await sendJson(s.base, "PUT", "/api/settings/identity", {
    productName: "Mission Board",
    companyLine: "The Coleman Workshop",
  });
  assert.equal(renamed.status, 200);
  const settings = await getJson(s.base, "/api/settings");
  assert.equal(settings.body.identity.productName, "Mission Board");
  assert.equal(settings.body.identity.companyLine, "The Coleman Workshop");

  const blocked = await sendJson(s.base, "PUT", "/api/settings/identity", {
    productName: "Claude Control",
    companyLine: "Joshua's AI Company",
  });
  assert.equal(blocked.status, 400);
  assert.match(blocked.body.error, /Claude/);
  const still = await getJson(s.base, "/api/settings");
  assert.equal(still.body.identity.productName, "Mission Board");

  const missing = await sendJson(s.base, "PUT", "/api/settings/identity", { productName: "Mission Control" });
  assert.equal(missing.status, 400);
});

test("tasks can be created and traced with agent ids", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const created = await sendJson(s.base, "POST", "/api/tasks", {
    title: "Check the remake layout gate",
    description: "Look at desktop and phone pictures.",
    projectId: "prj-mission-control",
    assigneeId: "agent-designer",
    priority: "high",
    status: "todo",
  });
  assert.equal(created.status, 201);
  const task = created.body.task;
  assert.match(task.id, /^MC-\d+$/);
  assert.equal(task.source, "board");
  assert.equal(task.assigneeId, "agent-designer");
  assert.equal(task.lane, "agy");
  assert.deepEqual(task.agentIds, ["agent-designer"]);
  assert.equal(task.trace.length, 1);

  const traced = await sendJson(s.base, "POST", `/api/tasks/${task.id}/trace`, {
    agentId: "agent-designer",
    message: "Phone pictures checked at 390 wide.",
    type: "proof",
  });
  assert.equal(traced.status, 201);
  assert.equal(traced.body.task.trace.length, 2);
  assert.ok(traced.body.task.trace.some((entry) => entry.message === "Phone pictures checked at 390 wide."));

  const stream = await getJson(s.base, "/api/stream");
  assert.equal(stream.body.visibleCount, 14);
  assert.equal(stream.body.filteredCount, 4);
  assert.ok(stream.body.events.some((ev) => ev.type === "task.created" && ev.taskId === task.id));
  assert.ok(
    stream.body.events.some((ev) => ev.taskId === task.id && ev.summary === "Phone pictures checked at 390 wide."),
  );

  const secretTrace = await sendJson(s.base, "POST", `/api/tasks/${task.id}/trace`, {
    agentId: "agent-designer",
    message: "token=example-value",
    type: "comment",
  });
  assert.equal(secretTrace.status, 201);
  const afterSecret = await getJson(s.base, "/api/stream");
  assert.equal(afterSecret.body.filteredCount, 5);
  assert.equal(afterSecret.body.visibleCount, 14);
  assert.equal(JSON.stringify(afterSecret.body).includes("example-value"), false);

  const badProject = await sendJson(s.base, "POST", "/api/tasks", { title: "Bad project", projectId: "nope" });
  assert.equal(badProject.status, 400);
  const empty = await sendJson(s.base, "POST", "/api/tasks", { title: "   ", projectId: "prj-mission-control" });
  assert.equal(empty.status, 400);

  const fetched = await getJson(s.base, `/api/tasks/${task.id}`);
  assert.equal(fetched.status, 200);
  assert.equal(fetched.body.task.title, "Check the remake layout gate");
  const missing = await getJson(s.base, "/api/tasks/MC-9999");
  assert.equal(missing.status, 404);
});

test("heartbeat flags stalls and one click opens one fix ticket per run", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const hb = await getJson(s.base, "/api/heartbeat");
  assert.equal(hb.status, 200);
  assert.deepEqual(hb.body.thresholds, { warnSec: 300, criticalSec: 900 });
  assert.equal(hb.body.counts.critical, 2);
  const cfo = hb.body.agents.find((a) => a.id === "agent-cfo");
  assert.equal(cfo.level, "critical");
  assert.equal(cfo.stalled, true);
  assert.ok(cfo.silentSec >= 900);

  const first = await sendJson(s.base, "POST", "/api/heartbeat/fix", { agentId: "agent-cfo" });
  assert.equal(first.status, 201);
  assert.equal(first.body.reused, false);
  const ticket = first.body.ticket;
  assert.equal(ticket.assigneeId, "agent-engineer");
  assert.equal(ticket.priority, "critical");
  assert.equal(ticket.source, "heartbeat");
  assert.equal(ticket.fixFor.agentId, "agent-cfo");
  assert.equal(ticket.fixFor.runId, "run-7f3a9c");
  assert.match(ticket.description, /run-7f3a9c/);
  assert.match(ticket.description, /waiting for signed-in payment session/);
  assert.match(ticket.description, /Closing proof/);
  assert.equal(ticket.trace[0].agentId, "agent-engineer");

  const second = await sendJson(s.base, "POST", "/api/heartbeat/fix", { agentId: "agent-cfo" });
  assert.equal(second.status, 200);
  assert.equal(second.body.reused, true);
  assert.equal(second.body.ticket.id, ticket.id);

  const healthy = await sendJson(s.base, "POST", "/api/heartbeat/fix", { agentId: "agent-ceo" });
  assert.equal(healthy.status, 409);
  assert.equal(healthy.body.error, "Agent is not stalled. No fix ticket needed.");

  const stream = await getJson(s.base, "/api/stream");
  assert.ok(stream.body.events.some((ev) => ev.type === "heartbeat.fix" && ev.summary.includes(ticket.id)));

  const beat = await sendJson(s.base, "POST", "/api/heartbeat", { agentId: "agent-cfo" });
  assert.equal(beat.status, 200);
  const after = await getJson(s.base, "/api/heartbeat");
  const cfoAfter = after.body.agents.find((a) => a.id === "agent-cfo");
  assert.equal(cfoAfter.level, "ok");
  assert.equal(after.body.counts.critical, 1);
});

test("Buffy is a direct agent, takes a board task on the freebuff lane, and stays off the CEO pipeline", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const team = await getJson(s.base, "/api/team");
  assert.equal(team.status, 200);
  assert.equal(team.body.departments.length, 10);
  assert.equal(team.body.departments.some((d) => d.id === "buffy"), false);
  assert.equal(team.body.directAgents.length, 1);
  assert.equal(team.body.directAgents[0].id, "buffy");
  assert.equal(team.body.directAgents[0].reportsTo, "josh");
  assert.equal(team.body.directAgents[0].lane, "freebuff");
  assert.equal(team.body.directAgents[0].heartbeat.level, "ok");

  const created = await sendJson(s.base, "POST", "/api/tasks", {
    title: "Check the Buffy assignment path",
    projectId: "prj-mission-control",
    assigneeId: "agent-buffy",
  });
  assert.equal(created.status, 201);
  assert.equal(created.body.task.assigneeId, "agent-buffy");
  assert.equal(created.body.task.lane, "freebuff");
  assert.deepEqual(created.body.task.agentIds, ["agent-buffy"]);

  const lanes = await getJson(s.base, "/api/lanes");
  const freebuff = lanes.body.lanes.find((lane) => lane.id === "freebuff");
  assert.ok(freebuff.owners.includes("Buffy"));
});

test("a stalled direct agent stays with Josh and gets no auto fix ticket", async (t) => {
  let clock = Date.now();
  const s = await startServer({ now: () => clock });
  t.after(() => s.close());
  clock += 16 * 60 * 1000;
  const hb = await getJson(s.base, "/api/heartbeat");
  const buffy = hb.body.agents.find((a) => a.id === "agent-buffy");
  assert.equal(buffy.level, "critical");
  assert.equal(buffy.reportsTo, "josh");
  const before = (await getJson(s.base, "/api/tasks")).body.tasks.length;

  const fix = await sendJson(s.base, "POST", "/api/heartbeat/fix", { agentId: "agent-buffy" });
  assert.equal(fix.status, 409);
  assert.match(fix.body.error, /reports only to Josh/i);
  const after = await getJson(s.base, "/api/tasks");
  assert.equal(after.body.tasks.length, before);

  const beat = await sendJson(s.base, "POST", "/api/heartbeat", { agentId: "agent-buffy" });
  assert.equal(beat.status, 200);
  const fresh = await getJson(s.base, "/api/heartbeat");
  assert.equal(fresh.body.agents.find((a) => a.id === "agent-buffy").level, "ok");
});

test("lanes show usage and cold dates", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { status, body } = await getJson(s.base, "/api/lanes");
  assert.equal(status, 200);
  assert.equal(body.summary.cold, 2);
  assert.equal(body.summary.warm, 4);
  const byId = new Map(body.lanes.map((lane) => [lane.id, lane]));
  assert.equal(byId.get("free-claude-code").isCold, true);
  assert.equal(byId.get("gemini-cli").isCold, true);
  assert.ok(byId.get("free-claude-code").daysSinceUsed >= 14);
  assert.equal(byId.get("claude-code").isCold, false);
  assert.ok(byId.get("claude-code").runs14d >= 16);
  assert.equal(byId.get("gemini-cli").runs14d, 0);
  assert.ok(byId.get("agy").owners.includes("Designer"));
});

test("fleet status reads the map and strips addresses and connection details", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-fleet-"));
  const file = path.join(dir, "fleet-map.json");
  const markerIpPort = ["10", "0", "0", "5"].join(".") + ":" + String(4000 + 100);
  const fixture = {
    updated: "2026-12-11",
    checked: "PRIVATE_CHECK_MARKER",
    nodes: {
      nodeA: {
        id: "nodeA",
        name: "Node A",
        role: "workshop",
        host: "PRIVATE_HOST_MARKER",
        ip: "PRIVATE_IP_MARKER",
        harnesses: ["claude-code", "codex"],
      },
    },
    services: [
      {
        id: "svc-one",
        name: "Service One",
        node: "nodeA",
        host: "PRIVATE_HOST_MARKER",
        address: "PRIVATE_ADDRESS_MARKER",
        port: "PRIVATE_PORT_MARKER",
        protocol: "http",
        scope: "lan-guarded",
        status: "running (2026-12-11)",
        ownerLane: "claude-code",
        check: { address: "PRIVATE_ADDRESS_MARKER" },
        start: { task: "PRIVATE_START_MARKER" },
      },
      {
        id: "svc-two",
        name: "Service Two",
        node: "nodeA",
        status: "stopped (2026-12-10) at " + markerIpPort,
        ownerLane: "agy",
        scope: "local",
      },
    ],
  };
  fs.writeFileSync(file, JSON.stringify(fixture));
  const s = await startServer({ fleetMapPath: file });
  t.after(async () => {
    await s.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const { status, body } = await getJson(s.base, "/api/fleet");
  assert.equal(status, 200);
  assert.equal(body.configured, true);
  assert.equal(body.counts.nodes, 1);
  assert.equal(body.counts.services, 2);
  assert.equal(body.counts.running, 1);
  assert.equal(body.nodes[0].name, "Node A");
  assert.equal(body.services[0].name, "Service One");
  assert.equal(body.services[0].status, "running (2026-12-11)");
  assert.equal(body.services[1].status, "stopped (2026-12-10) at [hidden]");
  const raw = JSON.stringify(body);
  assert.equal(raw.includes(markerIpPort), false);
  assert.equal(raw.includes(":" + String(4000 + 100)), false);
  assert.equal(raw.includes("[hidden]"), true);
  for (const marker of [
    "PRIVATE_HOST_MARKER",
    "PRIVATE_IP_MARKER",
    "PRIVATE_ADDRESS_MARKER",
    "PRIVATE_PORT_MARKER",
    "PRIVATE_CHECK_MARKER",
    "PRIVATE_START_MARKER",
  ]) {
    assert.equal(raw.includes(marker), false, `response leaked ${marker}`);
  }
  for (const key of ['"host"', '"ip"', '"address"', '"port"', '"check"', '"start"']) {
    assert.equal(raw.includes(key), false, `response leaked key ${key}`);
  }
});

test("a broken fleet map degrades the Fleet panel without failing the board", async (t) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "mc-fleet-bad-"));
  const file = path.join(dir, "fleet-map.json");
  fs.writeFileSync(file, "{not json");
  const s = await startServer({ fleetMapPath: file });
  t.after(async () => {
    await s.close();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const fleet = await getJson(s.base, "/api/fleet");
  assert.equal(fleet.status, 200);
  assert.equal(fleet.body.configured, false);
  assert.match(fleet.body.message, /could not be read/);
  const state = await getJson(s.base, "/api/state");
  assert.equal(state.status, 200);
  assert.equal(state.body.fleet.configured, false);
});

test("stream drops private, secret-bearing and personal events before the browser sees them", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const { status, body } = await getJson(s.base, "/api/stream");
  assert.equal(status, 200);
  assert.equal(body.totalCount, 16);
  assert.equal(body.filteredCount, 4);
  assert.equal(body.visibleCount, 12);
  assert.equal(body.events.length, 12);
  const raw = JSON.stringify(body);
  assert.equal(raw.includes("processor statement"), false);
  assert.equal(raw.includes("example-value"), false);
  assert.equal(raw.includes("customer address on file"), false);
  assert.equal(raw.includes("Internal draft note"), false);
  assert.ok(raw.includes("Stall thresholds wired"));
  assert.ok(raw.includes("Private and secret-bearing events dropped"));
  assert.ok(body.events.every((ev) => !ev.private));
});

test("wheel inbox tickets become tasks with agent ids and traces", async (t) => {
  const s = await startServer();
  const inbox = fs.mkdtempSync(path.join(os.tmpdir(), "mc-wheel-"));
  t.after(async () => {
    await s.close();
    fs.rmSync(inbox, { recursive: true, force: true });
  });
  fs.mkdirSync(path.join(inbox, "queued"));
  fs.writeFileSync(
    path.join(inbox, "queued", "job-99.json"),
    JSON.stringify({
      id: "job-99",
      title: "Check the wheel import",
      description: "Ticket from the wheel inbox.",
      lane: "codex",
      agentId: "agent-cto",
      priority: "high",
    }),
  );
  const result = importWheelTickets(s.store.get(), inbox, Date.now());
  assert.equal(result.imported, 1);
  s.store.save();
  const { body } = await getJson(s.base, "/api/tasks");
  const imported = body.tasks.find((task) => task.wheelTicket === "job-99");
  assert.ok(imported);
  assert.equal(imported.source, "wheel");
  assert.equal(imported.status, "todo");
  assert.deepEqual(imported.agentIds, ["agent-cto"]);
  assert.equal(imported.trace[0].agentId, "agent-cto");
  assert.equal(imported.trace[0].lane, "codex");
  assert.match(imported.trace[0].message, /Imported from wheel inbox/);

  const again = importWheelTickets(s.store.get(), inbox, Date.now());
  assert.equal(again.imported, 0);
});

test("unknown API routes return JSON 404 and bad JSON gives an error", async (t) => {
  const s = await startServer();
  t.after(() => s.close());
  const missing = await getJson(s.base, "/api/nope");
  assert.equal(missing.status, 404);
  assert.equal(missing.body.error, "API route not found.");
  const badUrl = await fetch(`${s.base}/%E0%A4%A`);
  assert.equal(badUrl.status, 400);
  assert.equal((await badUrl.json()).error, "Bad request.");
  const res = await fetch(`${s.base}/api/tasks`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: "{not json",
  });
  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, "Invalid JSON body.");
});
