import { DAY_MS } from "./store.mjs";
import { teamMembers } from "../shared/team.mjs";

export function laneReport(state, now) {
  const config = state.lanes;
  const coldAfterDays = config.coldAfterDays ?? 14;
  const cutoff = now - coldAfterDays * DAY_MS;
  return config.lanes.map((lane) => {
    const seed = state.laneUsage?.[lane.id] ?? { seedRuns14d: 0, lastUsedAt: null };
    let lastMs = seed.lastUsedAt ? Date.parse(seed.lastUsedAt) : 0;
    let recentRunCount = 0;
    const taskIds = new Set();
    for (const task of state.tasks) {
      for (const entry of task.trace ?? []) {
        if (entry.lane !== lane.id) continue;
        const t = Date.parse(entry.at);
        if (!Number.isFinite(t)) continue;
        if (t > lastMs) lastMs = t;
        if (t >= now - 14 * DAY_MS && ["created", "run", "proof"].includes(entry.type)) recentRunCount += 1;
        if (t >= now - 14 * DAY_MS) taskIds.add(task.id);
      }
      if (task.lane === lane.id) taskIds.add(task.id);
    }
    const runs14d = (seed.seedRuns14d ?? 0) + recentRunCount;
    const lastUsedAt = lastMs ? new Date(lastMs).toISOString() : null;
    const daysSince = lastMs ? Math.max(0, Math.floor((now - lastMs) / DAY_MS)) : null;
    const isCold = lastMs === 0 || lastMs < cutoff || runs14d === 0;
    const owners = teamMembers(state.team)
      .filter((d) => d.lane === lane.id)
      .map((d) => d.name);
    return {
      id: lane.id,
      label: lane.label,
      kind: lane.kind,
      runs14d,
      tasks14d: taskIds.size,
      lastUsedAt,
      daysSinceUsed: daysSince,
      coldAfterDays,
      isCold,
      owners,
    };
  });
}

export function laneSummary(lanes) {
  return {
    total: lanes.length,
    cold: lanes.filter((l) => l.isCold).length,
    warm: lanes.filter((l) => !l.isCold).length,
  };
}
