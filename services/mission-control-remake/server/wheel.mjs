import fs from "node:fs";
import path from "node:path";
import { nextTaskId } from "./store.mjs";

const STATUS_FOLDERS = ["queued", "running", "done", "failed"];
const STATUS_MAP = {
  queued: "todo",
  running: "in_progress",
  done: "done",
  failed: "blocked",
};

function readTicketsIn(dir) {
  if (!fs.existsSync(dir)) return [];
  return fs
    .readdirSync(dir)
    .filter((name) => name.endsWith(".json"))
    .map((name) => {
      try {
        const ticket = JSON.parse(fs.readFileSync(path.join(dir, name), "utf8"));
        return { ...ticket, file: name };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export function importWheelTickets(state, inboxDir, now) {
  if (!inboxDir || !fs.existsSync(inboxDir)) return { imported: 0 };
  const laneIds = new Set(state.lanes.lanes.map((l) => l.id));
  const agentIds = new Set(state.agents.map((a) => a.id));
  const projectIds = new Set(state.company.projects.map((p) => p.id));
  let imported = 0;
  for (const folder of STATUS_FOLDERS) {
    for (const ticket of readTicketsIn(path.join(inboxDir, folder))) {
      const title = String(ticket.title ?? ticket.name ?? "").trim();
      if (!title) continue;
      const ticketId = String(ticket.id ?? ticket.file.replace(/\.json$/, ""));
      if (state.tasks.some((t) => t.wheelTicket === ticketId)) continue;
      const id = nextTaskId(state);
      const assigneeId = agentIds.has(ticket.agentId) ? ticket.agentId : "agent-ceo";
      const lane = laneIds.has(ticket.lane) ? ticket.lane : state.agents.find((a) => a.id === assigneeId)?.lastRun?.lane ?? "claude-code";
      const projectId = projectIds.has(ticket.projectId) ? ticket.projectId : "prj-mission-control";
      const ts = new Date(now).toISOString();
      const status = ticket.status && ["backlog", "todo", "in_progress", "in_review", "blocked", "done", "cancelled"].includes(ticket.status)
        ? ticket.status
        : STATUS_MAP[folder] ?? "todo";
      state.tasks.unshift({
        id,
        projectId,
        title: title.slice(0, 160),
        description: String(ticket.description ?? "").slice(0, 2000),
        status,
        priority: ["low", "medium", "high", "critical"].includes(ticket.priority) ? ticket.priority : "medium",
        assigneeId,
        agentIds: [assigneeId],
        lane,
        source: "wheel",
        wheelTicket: ticketId,
        private: false,
        createdAt: ts,
        updatedAt: ts,
        trace: [
          {
            at: ts,
            agentId: assigneeId,
            lane,
            type: "created",
            runId: ticket.runId ?? null,
            message: `Imported from wheel inbox (${folder}).`,
          },
        ],
      });
      imported += 1;
    }
  }
  return { imported };
}
