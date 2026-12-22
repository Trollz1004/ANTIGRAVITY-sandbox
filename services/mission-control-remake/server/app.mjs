import fs from "node:fs";
import path from "node:path";
import { heartbeatReport, createFixTicket } from "./heartbeat.mjs";
import { laneReport, laneSummary } from "./lanes.mjs";
import { readFleetStatus } from "./fleet.mjs";
import { filterStream } from "./stream.mjs";
import { validateIdentity } from "./identity.mjs";
import { nextTaskId } from "./store.mjs";
import { teamMembers } from "../shared/team.mjs";
import {
  metaView,
  applyMetaHeartbeat,
  createMetaCard,
  decideMetaCard,
  logMetaCleanup,
  draftMetaPost,
  buildClaudiaStream,
} from "./meta.mjs";

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".woff2": "font/woff2",
  ".ico": "image/x-icon",
};

const TASK_STATUSES = ["backlog", "todo", "in_progress", "in_review", "blocked", "done", "cancelled"];
const TASK_PRIORITIES = ["low", "medium", "high", "critical"];
const SOAK_TARGET_SEC = 24 * 60 * 60;

function sendJson(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "Content-Length": Buffer.byteLength(data),
  });
  res.end(data);
}

function sendText(res, status, text, type = "text/plain; charset=utf-8") {
  res.writeHead(status, { "Content-Type": type, "Cache-Control": "no-store" });
  res.end(text);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on("data", (chunk) => {
      size += chunk.length;
      if (size > 1_000_000) {
        const error = new Error("Body too large.");
        error.status = 413;
        reject(error);
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        const error = new Error("Invalid JSON body.");
        error.status = 400;
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function soakReport(state, now) {
  const started = Date.parse(state.startedAt);
  const uptimeSec = Number.isFinite(started) ? Math.max(0, Math.floor((now - started) / 1000)) : 0;
  return {
    startedAt: state.startedAt,
    uptimeSec,
    targetHours: 24,
    targetSec: SOAK_TARGET_SEC,
    met: uptimeSec >= SOAK_TARGET_SEC,
    oldWheel: "active",
    note: "The old wheel keeps the queue until this board holds a full day without stopping.",
  };
}

function projectView(project, tasks) {
  const scoped = tasks.filter((t) => t.projectId === project.id);
  return {
    ...project,
    taskCount: scoped.length,
    openCount: scoped.filter((t) => !["done", "cancelled"].includes(t.status)).length,
  };
}

function taskView(task) {
  return {
    ...task,
    trace: [...(task.trace ?? [])].sort((a, b) => Date.parse(b.at) - Date.parse(a.at)),
  };
}

export function createApp({ store, config, distDir, fleetMapPath = null, now = () => Date.now() }) {
  const { identityDefault, team, lanes, meta = {}, credit = {} } = config;
  const directAgents = team.directAgents ?? [];
  const members = teamMembers(team);
  return async function handler(req, res) {
    const rawUrl = req.url ?? "/";
    const [rawPath, rawQuery = ""] = rawUrl.split("?");
    const time = now();

    try {
      const pathname = decodeURIComponent(rawPath);
      const query = new URLSearchParams(rawQuery);
      const state = store.get();
      if (pathname.startsWith("/api/")) {
        if (req.method === "GET" && pathname === "/api/health") {
          const soak = soakReport(state, time);
          return sendJson(res, 200, {
            ok: true,
            productName: state.identity.productName,
            time: new Date(time).toISOString(),
            uptimeSec: soak.uptimeSec,
            soak,
          });
        }

        if (req.method === "GET" && pathname === "/api/settings") {
          return sendJson(res, 200, {
            identity: state.identity,
            defaults: identityDefault,
            policy: team.execution,
          });
        }

        if (req.method === "PUT" && pathname === "/api/settings/identity") {
          const body = await readBody(req);
          const result = validateIdentity(body);
          if (result.error) return sendJson(res, 400, { error: result.error });
          store.mutate((s) => {
            s.identity = result.value;
          });
          return sendJson(res, 200, { identity: result.value });
        }

        if (req.method === "GET" && pathname === "/api/state") {
          const hb = heartbeatReport(state, time);
          const lanesData = laneReport(state, time);
          const stream = filterStream(state.events, state.tasks);
          const fleet = readFleetStatus(fleetMapPath);
          const metaData = metaView(state.meta, meta, time);
          return sendJson(res, 200, {
            time: new Date(time).toISOString(),
            identity: state.identity,
            company: {
              id: state.company.id,
              projects: state.company.projects.map((p) => projectView(p, state.tasks)),
            },
            team: {
              structure: team.structure,
              execution: team.execution,
              pipeline: team.pipeline,
              departments: team.departments,
              directAgents,
            },
            agents: hb.agents,
            heartbeat: { counts: hb.counts, thresholds: hb.thresholds },
            tasks: state.tasks.map(taskView),
            lanes: lanesData,
            laneSummary: laneSummary(lanesData),
            fleet,
            stream,
            soak: soakReport(state, time),
            meta: metaData,
            claudiaStream: buildClaudiaStream(state.meta, meta),
            credit,
          });
        }

        if (req.method === "GET" && pathname === "/api/team") {
          const hb = heartbeatReport(state, time);
          const byId = new Map(hb.agents.map((a) => [a.id, a]));
          return sendJson(res, 200, {
            structure: team.structure,
            execution: team.execution,
            pipeline: team.pipeline,
            departments: team.departments.map((d) => ({
              ...d,
              heartbeat: byId.get(`agent-${d.id}`) ?? null,
            })),
            directAgents: directAgents.map((d) => ({
              ...d,
              heartbeat: byId.get(`agent-${d.id}`) ?? null,
            })),
          });
        }

        if (req.method === "GET" && pathname === "/api/heartbeat") {
          return sendJson(res, 200, heartbeatReport(state, time));
        }

        if (req.method === "POST" && pathname === "/api/heartbeat") {
          const body = await readBody(req);
          const agent = state.agents.find((a) => a.id === body.agentId);
          if (!agent) return sendJson(res, 404, { error: "Agent not found." });
          store.mutate((s) => {
            const target = s.agents.find((a) => a.id === body.agentId);
            target.lastHeartbeatAt = new Date(time).toISOString();
          });
          return sendJson(res, 200, { agentId: agent.id, lastHeartbeatAt: new Date(time).toISOString() });
        }

        if (req.method === "POST" && pathname === "/api/heartbeat/fix") {
          const body = await readBody(req);
          if (!body.agentId) return sendJson(res, 400, { error: "agentId is required." });
          let result;
          store.mutate((s) => {
            result = createFixTicket(s, String(body.agentId), time);
          });
          if (result.error) return sendJson(res, result.status, { error: result.error });
          return sendJson(res, result.status, { ticket: taskView(result.ticket), reused: result.reused });
        }

        if (req.method === "GET" && pathname === "/api/meta") {
          return sendJson(res, 200, metaView(state.meta, meta, time));
        }

        if (req.method === "GET" && pathname === "/api/stream-layer") {
          return sendJson(res, 200, buildClaudiaStream(state.meta, meta));
        }

        if (req.method === "POST" && pathname === "/api/meta/heartbeat") {
          const body = await readBody(req);
          let result;
          store.mutate((s) => {
            result = applyMetaHeartbeat(s, body, meta, time);
          });
          if (result.status !== 200) return sendJson(res, result.status, { error: result.error });
          return sendJson(res, 200, metaView(store.get().meta, meta, time));
        }

        if (req.method === "POST" && pathname === "/api/meta/cards") {
          const body = await readBody(req);
          let result;
          store.mutate((s) => {
            result = createMetaCard(s, body, meta, time);
          });
          if (result.status !== 201) return sendJson(res, result.status, { error: result.error });
          return sendJson(res, 201, { card: result.card, receipt: result.receipt });
        }

        const cardDecision = pathname.match(/^\/api\/meta\/cards\/([^/]+)\/decision$/);
        if (req.method === "POST" && cardDecision) {
          if (req.headers["x-mc-tap"] !== "josh") {
            return sendJson(res, 403, {
              error: "Card decisions are Josh's one tap in the board. The board tap header is required.",
            });
          }
          const body = await readBody(req);
          let result;
          store.mutate((s) => {
            result = decideMetaCard(s, cardDecision[1], body, time);
          });
          if (result.status !== 200) {
            return sendJson(res, result.status, {
              error: result.error,
              ...(result.card ? { card: result.card } : {}),
            });
          }
          return sendJson(res, 200, { card: result.card, receipt: result.receipt });
        }

        if (req.method === "POST" && pathname === "/api/meta/cleanup") {
          const body = await readBody(req);
          let result;
          store.mutate((s) => {
            result = logMetaCleanup(s, body, meta, time);
          });
          if (result.status !== 201) return sendJson(res, result.status, { error: result.error });
          return sendJson(res, 201, { blocked: result.blocked, cleanup: result.cleanup, receipt: result.receipt });
        }

        if (req.method === "POST" && pathname === "/api/meta/draft") {
          const body = await readBody(req);
          const result = draftMetaPost(state, body, meta, time);
          if (result.status !== 200) {
            return sendJson(res, result.status, {
              error: result.error,
              ...(result.errors ? { errors: result.errors } : {}),
              ...(result.blocked
                ? { blocked: true, groupStatus: result.groupStatus, basis: result.basis ?? "" }
                : {}),
            });
          }
          return sendJson(res, 200, {
            ok: result.ok,
            valid: result.valid,
            approvalRequired: result.approvalRequired,
            gate: result.gate,
            mode: result.mode,
            preview: result.preview,
          });
        }

        if (req.method === "GET" && pathname === "/api/lanes") {
          const lanesData = laneReport(state, time);
          return sendJson(res, 200, { lanes: lanesData, summary: laneSummary(lanesData) });
        }

        if (req.method === "GET" && pathname === "/api/fleet") {
          return sendJson(res, 200, readFleetStatus(fleetMapPath));
        }

        if (req.method === "GET" && pathname === "/api/stream") {
          return sendJson(res, 200, filterStream(state.events, state.tasks));
        }

        if (req.method === "GET" && pathname === "/api/tasks") {
          let tasks = state.tasks;
          if (query.get("project")) tasks = tasks.filter((t) => t.projectId === query.get("project"));
          if (query.get("status")) tasks = tasks.filter((t) => t.status === query.get("status"));
          if (query.get("agent")) tasks = tasks.filter((t) => (t.agentIds ?? []).includes(query.get("agent")));
          return sendJson(res, 200, { tasks: tasks.map(taskView) });
        }

        if (req.method === "POST" && pathname === "/api/tasks") {
          const body = await readBody(req);
          const title = String(body.title ?? "").trim();
          if (!title) return sendJson(res, 400, { error: "Title is required." });
          if (title.length > 160) return sendJson(res, 400, { error: "Title must be 160 characters or fewer." });
          const projectId = String(body.projectId ?? "");
          if (!state.company.projects.some((p) => p.id === projectId)) {
            return sendJson(res, 400, { error: "Choose an existing project." });
          }
          const assigneeId = String(body.assigneeId ?? "agent-ceo");
          if (!state.agents.some((a) => a.id === assigneeId)) {
            return sendJson(res, 400, { error: "Choose an existing agent." });
          }
          const status = TASK_STATUSES.includes(body.status) ? body.status : "todo";
          const priority = TASK_PRIORITIES.includes(body.priority) ? body.priority : "medium";
          const dept = members.find((d) => `agent-${d.id}` === assigneeId);
          const lane = lanes.lanes.some((l) => l.id === body.lane) ? body.lane : dept?.lane ?? "claude-code";
          const ts = new Date(time).toISOString();
          let ticket;
          store.mutate((s) => {
            const id = nextTaskId(s);
            ticket = {
              id,
              projectId,
              title,
              description: String(body.description ?? "").slice(0, 4000),
              status,
              priority,
              assigneeId,
              agentIds: [assigneeId],
              lane,
              source: "board",
              private: false,
              createdAt: ts,
              updatedAt: ts,
              trace: [
                {
                  at: ts,
                  agentId: assigneeId,
                  lane,
                  type: "created",
                  message: `Created on the board for ${dept?.name ?? assigneeId}.`,
                },
              ],
            };
            s.tasks.unshift(ticket);
            s.events.unshift({
              id: `evt-${id}-created`,
              at: ts,
              taskId: id,
              agentId: assigneeId,
              lane,
              type: "task.created",
              summary: `Ticket ${id} created on the board for ${dept?.name ?? assigneeId}.`,
            });
            s.events = s.events.slice(0, 500);
          });
          return sendJson(res, 201, { task: taskView(ticket) });
        }

        const taskMatch = pathname.match(/^\/api\/tasks\/([A-Za-z0-9-]+)$/);
        if (taskMatch && req.method === "GET") {
          const task = state.tasks.find((t) => t.id === taskMatch[1]);
          if (!task) return sendJson(res, 404, { error: "Task not found." });
          return sendJson(res, 200, { task: taskView(task) });
        }

        const traceMatch = pathname.match(/^\/api\/tasks\/([A-Za-z0-9-]+)\/trace$/);
        if (traceMatch && req.method === "POST") {
          const body = await readBody(req);
          const message = String(body.message ?? "").trim();
          if (!message) return sendJson(res, 400, { error: "Message is required." });
          if (message.length > 2000) return sendJson(res, 400, { error: "Message must be 2000 characters or fewer." });
          const task = state.tasks.find((t) => t.id === traceMatch[1]);
          if (!task) return sendJson(res, 404, { error: "Task not found." });
          const agentId = String(body.agentId ?? task.assigneeId);
          if (!state.agents.some((a) => a.id === agentId)) return sendJson(res, 400, { error: "Agent not found." });
          const ts = new Date(time).toISOString();
          const traceType = String(body.type ?? "comment").slice(0, 24);
          store.mutate((s) => {
            const target = s.tasks.find((t) => t.id === traceMatch[1]);
            const lane = String(body.lane ?? target.lane);
            target.trace.push({
              at: ts,
              agentId,
              lane,
              type: traceType,
              message,
            });
            target.updatedAt = ts;
            s.events.unshift({
              id: `evt-${target.id}-trace-${target.trace.length}`,
              at: ts,
              taskId: target.id,
              agentId,
              lane,
              type: `task.${traceType}`,
              summary: message.slice(0, 280),
            });
            s.events = s.events.slice(0, 500);
          });
          return sendJson(res, 201, { task: taskView(state.tasks.find((t) => t.id === traceMatch[1])) });
        }

        return sendJson(res, 404, { error: "API route not found." });
      }

      if (req.method !== "GET" && req.method !== "HEAD") return sendText(res, 405, "Method not allowed.");

      if (!distDir || !fs.existsSync(path.join(distDir, "index.html"))) {
        return sendText(
          res,
          503,
          "<!doctype html><meta charset=utf-8><title>Mission Control</title><body style='background:#0A0B0D;color:#F4F1EA;font-family:sans-serif;padding:40px'><h1>Mission Control</h1><p>The interface is not built yet. Run the build step, then start the server again.</p></body>",
          "text/html; charset=utf-8",
        );
      }

      let rel = pathname === "/" ? "/index.html" : pathname;
      const candidate = path.normalize(path.join(distDir, rel));
      const root = path.resolve(distDir);
      let file = candidate.startsWith(root) ? candidate : null;
      if (!file || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        file = path.join(distDir, "index.html");
      }
      const ext = path.extname(file).toLowerCase();
      res.writeHead(200, {
        "Content-Type": MIME[ext] ?? "application/octet-stream",
        "Cache-Control": ext === ".html" ? "no-store" : "public, max-age=3600",
      });
      if (req.method === "HEAD") return res.end();
      return fs.createReadStream(file).pipe(res);
    } catch (error) {
      const status = error instanceof URIError ? 400 : Number.isInteger(error?.status) ? error.status : 500;
      const message = error instanceof URIError ? "Bad request." : (error?.message ?? "Internal error.");
      return sendJson(res, status, { error: message });
    }
  };
}
