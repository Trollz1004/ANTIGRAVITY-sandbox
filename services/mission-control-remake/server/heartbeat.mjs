import { nextTaskId } from "./store.mjs";
import { teamMembers, isDirectAgent } from "../shared/team.mjs";

export const HEARTBEAT_WARN_SEC = 300;
export const HEARTBEAT_CRITICAL_SEC = 900;

export function heartbeatLevel(silentSec) {
  if (silentSec >= HEARTBEAT_CRITICAL_SEC) return "critical";
  if (silentSec >= HEARTBEAT_WARN_SEC) return "warn";
  return "ok";
}

export function heartbeatView(agent, teamById, now) {
  const last = Date.parse(agent.lastHeartbeatAt);
  const silentSec = Number.isFinite(last) ? Math.max(0, Math.floor((now - last) / 1000)) : Number.MAX_SAFE_INTEGER;
  const level = heartbeatLevel(silentSec);
  const dept = teamById.get(agent.departmentId) ?? {};
  return {
    id: agent.id,
    departmentId: agent.departmentId,
    name: dept.name ?? agent.departmentId,
    role: dept.role ?? "agent",
    title: dept.title ?? "",
    lane: dept.lane ?? "unknown",
    surface: dept.surface ?? "",
    adapter: dept.adapter ?? "",
    engine: dept.engine ?? "",
    model: dept.model ?? "",
    wakes: dept.wakes ?? "",
    reportsTo: dept.reportsTo ?? null,
    status: agent.status,
    currentTaskId: agent.currentTaskId ?? null,
    lastHeartbeatAt: agent.lastHeartbeatAt,
    silentSec,
    level,
    stalled: level === "critical",
    lastRun: agent.lastRun ?? null,
  };
}

export function heartbeatReport(state, now) {
  const teamById = new Map(teamMembers(state.team).map((d) => [d.id, d]));
  const agents = state.agents.map((a) => heartbeatView(a, teamById, now));
  agents.sort((a, b) => b.silentSec - a.silentSec);
  const counts = {
    ok: agents.filter((a) => a.level === "ok").length,
    warn: agents.filter((a) => a.level === "warn").length,
    critical: agents.filter((a) => a.level === "critical").length,
    total: agents.length,
  };
  return {
    agents,
    counts,
    thresholds: { warnSec: HEARTBEAT_WARN_SEC, criticalSec: HEARTBEAT_CRITICAL_SEC },
  };
}

export function createFixTicket(state, agentId, now) {
  const agent = state.agents.find((a) => a.id === agentId);
  if (!agent) return { status: 404, error: "Agent not found." };
  const teamById = new Map(teamMembers(state.team).map((d) => [d.id, d]));
  const view = heartbeatView(agent, teamById, now);
  if (!view.stalled) return { status: 409, error: "Agent is not stalled. No fix ticket needed." };
  if (isDirectAgent(view)) {
    return { status: 409, error: "Direct agent reports only to Josh. No fix ticket goes to the CEO's Engineer." };
  }

  const runId = agent.lastRun?.id ?? `run-${agent.id}`;
  const existing = state.tasks.find(
    (t) => t.fixFor && t.fixFor.agentId === agentId && t.fixFor.runId === runId && !["done", "cancelled"].includes(t.status),
  );
  if (existing) return { status: 200, ticket: existing, reused: true };

  const engineer = state.agents.find((a) => a.departmentId === "engineer");
  const engineerId = engineer?.id ?? "agent-engineer";
  const errors = (agent.lastRun?.errors ?? []).filter(Boolean);
  const id = nextTaskId(state);
  const ts = new Date(now).toISOString();
  const ticket = {
    id,
    projectId: "prj-mission-control",
    title: `Fix stalled run: ${view.name} (${runId})`,
    description: [
      `Run id: ${runId}`,
      `Agent: ${view.name} (${agent.id})`,
      `Lane: ${view.lane}`,
      `Silent for: ${view.silentSec}s (critical at ${HEARTBEAT_CRITICAL_SEC}s)`,
      "Last error lines:",
      ...(errors.length ? errors.map((line) => `- ${line}`) : ["- none recorded"]),
      "Closing proof: heartbeat fresh at the next probe, run completes or is cancelled, and the trace shows a verified line.",
    ].join("\n"),
    status: "todo",
    priority: "critical",
    assigneeId: engineerId,
    agentIds: [agent.id, engineerId],
    lane: "free-claude-code",
    source: "heartbeat",
    createdBy: "heartbeat-monitor",
    fixFor: { agentId: agent.id, runId },
    private: false,
    createdAt: ts,
    updatedAt: ts,
    trace: [
      {
        at: ts,
        agentId: engineerId,
        lane: "free-claude-code",
        type: "created",
        runId,
        message: `Fix ticket opened from heartbeat stall (${agent.id}, ${runId}).`,
      },
    ],
  };
  state.tasks.unshift(ticket);
  state.fixTickets.unshift({ id, taskId: id, agentId: agent.id, runId, at: ts });
  state.events.unshift({
    id: `evt-fix-${id}`,
    at: ts,
    taskId: id,
    agentId: engineerId,
    lane: "free-claude-code",
    type: "heartbeat.fix",
    summary: `Fix ticket ${id} opened for stalled run ${runId}.`,
  });
  return { status: 201, ticket, reused: false };
}
