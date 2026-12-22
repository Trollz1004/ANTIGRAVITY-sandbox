const SECRET_OR_PRIVATE_PATTERNS = [
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{8,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{8,}\b/,
  /\bsk-[A-Za-z0-9_-]{8,}\b/,
  /\bAKIA[0-9A-Z]{12,}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{8,}\b/,
  /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/,
  /\bBearer\s+[A-Za-z0-9._-]{8,}\b/i,
  /\b(?:api[_-]?key|token|secret|password|passwd|authorization)\s*[:=]\s*["']?[^\s"']{4,}/i,
  /[?&](?:key|sig|signature|token|secret|password)=[A-Za-z0-9._-]{6,}/i,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/,
  /\b(?:\+?1[-. ]?)?\(?\d{3}\)?[-. ]\d{3}[-. ]\d{4}\b/,
];

const PRIVATE_LANES = /^(private|internal|after-dark)/i;
const PRIVATE_MARKERS = /\b(private note|internal draft|after dark|adult lane)\b/i;

export function containsSensitive(text) {
  const value = String(text ?? "");
  return SECRET_OR_PRIVATE_PATTERNS.some((pattern) => pattern.test(value));
}

export function isFilteredEvent(event, task) {
  if (!event || typeof event !== "object") return true;
  if (event.private === true || event.visibility === "private") return true;
  if (task?.private === true) return true;
  if (PRIVATE_LANES.test(String(event.lane ?? ""))) return true;
  const summary = String(event.summary ?? "");
  if (!summary.trim()) return true;
  if (PRIVATE_MARKERS.test(summary)) return true;
  if (containsSensitive(summary)) return true;
  return false;
}

export function filterStream(events, tasks, limit = 80) {
  const taskMap = new Map((tasks ?? []).map((t) => [t.id, t]));
  let filteredCount = 0;
  const visible = [];
  for (const event of events ?? []) {
    if (isFilteredEvent(event, taskMap.get(event.taskId))) {
      filteredCount += 1;
      continue;
    }
    visible.push({
      id: String(event.id ?? ""),
      at: event.at,
      taskId: event.taskId ?? null,
      agentId: event.agentId ?? null,
      lane: event.lane ?? null,
      type: event.type ?? "event",
      summary: String(event.summary).replace(/\s+/g, " ").trim().slice(0, 280),
    });
  }
  visible.sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return {
    events: visible.slice(0, limit),
    visibleCount: Math.min(visible.length, limit),
    filteredCount,
    totalCount: (events ?? []).length,
  };
}
