export function timeAgo(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "unknown";
  const sec = Math.max(0, Math.floor((now - t) / 1000));
  if (sec < 45) return "just now";
  if (sec < 3600) return `${Math.max(1, Math.round(sec / 60))} min ago`;
  if (sec < 86400) return `${Math.round(sec / 3600)} hr ago`;
  return `${Math.round(sec / 86400)} d ago`;
}

export function formatSilent(sec) {
  if (sec < 60) return `${sec}s silent`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${sec % 60}s silent`;
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return `${h}h ${m}m silent`;
}

export function formatUptime(sec) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  if (h > 0) return `${h}h ${m}m`;
  return `${m}m ${sec % 60}s`;
}

export function formatDate(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "unknown";
  return new Date(t).toISOString().slice(0, 10);
}

export function formatClock(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "unknown";
  return `${new Date(t).toISOString().slice(11, 16)} UTC`;
}

export function formatClockWithSeconds(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return "unknown";
  return `${new Date(t).toISOString().slice(11, 19)} UTC`;
}

export const STATUS_LABELS = {
  backlog: "Backlog",
  todo: "To do",
  in_progress: "In progress",
  in_review: "In review",
  blocked: "Blocked",
  done: "Done",
  cancelled: "Cancelled",
};

export const PRIORITY_LABELS = {
  low: "Low",
  medium: "Medium",
  high: "High",
  critical: "Critical",
};

export const STATUS_TONE = {
  backlog: "neutral",
  todo: "neutral",
  in_progress: "live",
  in_review: "warn",
  blocked: "danger",
  done: "ok",
  cancelled: "neutral",
};

export function truncate(text, max = 120) {
  const s = String(text ?? "");
  return s.length > max ? `${s.slice(0, max - 1)}…` : s;
}

export function classNames(...parts) {
  return parts.filter(Boolean).join(" ");
}
