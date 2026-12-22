import fs from "node:fs";
import path from "node:path";
import { buildMetaState } from "./meta.mjs";

export const DAY_MS = 86_400_000;

export function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

export function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  fs.renameSync(tmp, file);
}

export function buildSeedState(seed, { identity, teamConfig, lanesConfig, now }) {
  const at = (agoMinutes) => new Date(now - agoMinutes * 60_000).toISOString();
  const agents = seed.agents.map((a) => ({
    ...a,
    lastHeartbeatAt: new Date(now - a.heartbeatAgoSec * 1000).toISOString(),
  }));
  const tasks = seed.tasks.map((t) => {
    const { createdAgoMin, updatedAgoMin, trace, ...rest } = t;
    return {
      ...rest,
      createdAt: at(createdAgoMin),
      updatedAt: at(updatedAgoMin),
      trace: trace.map(({ agoMin, ...entry }) => ({ ...entry, at: at(agoMin) })),
    };
  });
  const events = seed.events.map(({ agoMin, ...ev }) => ({ ...ev, at: at(agoMin) }));
  const laneUsage = {};
  for (const [id, lane] of Object.entries(seed.laneUsage ?? {})) {
    laneUsage[id] = {
      seedRuns14d: lane.seedRuns14d ?? 0,
      lastUsedAt: new Date(now - (lane.lastUsedAgoDays ?? 0) * DAY_MS).toISOString(),
    };
  }
  return {
    version: 1,
    startedAt: new Date(now).toISOString(),
    identity: { ...identity },
    team: teamConfig,
    lanes: lanesConfig,
    company: { id: seed.company.id, projects: seed.company.projects },
    agents,
    tasks,
    events,
    laneUsage,
    meta: buildMetaState(seed.meta ?? {}, now),
    fixTickets: [],
    nextTaskNumber: tasks.reduce((max, t) => Math.max(max, Number(String(t.id).replace(/\D+/g, "")) || 0), 100) + 1,
  };
}

export function createStore({ dataDir, seed, identity, teamConfig, lanesConfig, now = () => Date.now() }) {
  const file = path.join(dataDir, "state.json");
  fs.mkdirSync(dataDir, { recursive: true });
  let state;
  if (fs.existsSync(file)) {
    state = readJson(file);
    if (!state.meta && seed.meta) {
      state.meta = buildMetaState(seed.meta, now());
      writeJsonAtomic(file, state);
    }
  } else {
    state = buildSeedState(seed, { identity, teamConfig, lanesConfig, now: now() });
    writeJsonAtomic(file, state);
  }
  return {
    file,
    get() {
      return state;
    },
    mutate(fn) {
      const result = fn(state);
      writeJsonAtomic(file, state);
      return result;
    },
    save() {
      writeJsonAtomic(file, state);
    },
    now,
  };
}

export function nextTaskId(state) {
  const id = `MC-${state.nextTaskNumber}`;
  state.nextTaskNumber += 1;
  return id;
}
