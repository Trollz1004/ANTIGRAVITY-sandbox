// Every rule of the floating window that can be checked without opening one.

import path from "node:path";

export const WINDOW = { width: 340, height: 590 };
const EDGE = 24;

/** The window never takes the keyboard: it cannot be focused and is shown without being made active. */
export function windowOptions(position, preload) {
  return {
    x: position.x,
    y: position.y,
    width: WINDOW.width,
    height: WINDOW.height,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    hasShadow: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    focusable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    title: "Mission OS figure",
    webPreferences: {
      preload,
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      spellcheck: false,
      backgroundThrottling: false,
    },
  };
}

export function defaultPosition(workArea) {
  return {
    x: workArea.x + workArea.width - WINDOW.width - EDGE,
    y: workArea.y + workArea.height - WINDOW.height - EDGE,
  };
}

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

// On a screen smaller than the window, the bottom right corner stays on it: the sign and Close are there.
const fit = (value, start, room, size) => (room < size ? start + room - size : clamp(value, start, start + room - size));

/** Keeps the whole window on the screen its middle is nearest to. */
export function clampToWorkArea(position, workAreas) {
  const cx = position.x + WINDOW.width / 2;
  const cy = position.y + WINDOW.height / 2;
  let best = workAreas[0];
  let bestGap = Infinity;
  for (const area of workAreas) {
    const gx = Math.max(area.x - cx, 0, cx - (area.x + area.width));
    const gy = Math.max(area.y - cy, 0, cy - (area.y + area.height));
    const gap = gx * gx + gy * gy;
    if (gap < bestGap) {
      best = area;
      bestGap = gap;
    }
  }
  return {
    x: fit(Math.round(position.x), best.x, best.width, WINDOW.width),
    y: fit(Math.round(position.y), best.y, best.height, WINDOW.height),
  };
}

export function parseSaved(text) {
  try {
    const value = JSON.parse(text);
    if (!Number.isFinite(value?.x) || !Number.isFinite(value?.y)) return null;
    return { x: Math.round(value.x), y: Math.round(value.y) };
  } catch {
    return null;
  }
}

/** True when the point is on the figure or a button; everywhere else a click goes to the app underneath. */
export function hit(point, rects) {
  for (const r of rects ?? []) {
    if (![r?.x, r?.y, r?.width, r?.height].every(Number.isFinite)) continue;
    if (point.x >= r.x && point.x < r.x + r.width && point.y >= r.y && point.y < r.y + r.height) return true;
  }
  return false;
}

// The same four signs as the Mission OS page, so the two never disagree in words.
const SIGNS = {
  on: { key: "on", word: "ON AIR", hint: "Press to mute" },
  off: { key: "off", word: "OFF AIR", hint: "Press to go live" },
  wait: { key: "wait", word: "ONE MOMENT", hint: "Press to turn it off" },
  unknown: { key: "unknown", word: "CHECK MIC", hint: "Press to turn it off" },
};

/** OFF AIR needs the helper's own word. No answer, a doubt or a change under way never reads as off. */
export function signFor(state) {
  const mic = state?.mic;
  if (!mic || typeof mic.on !== "boolean") return SIGNS.unknown;
  if (mic.changing === true) return SIGNS.wait;
  if (mic.unsure === true) return SIGNS.unknown;
  if (mic.on) return SIGNS.on;
  return mic.unsure === false && mic.changing === false ? SIGNS.off : SIGNS.unknown;
}

const DEFAULT_BASE = "http://127.0.0.1:3000";
const LOCAL = new Set(["127.0.0.1", "localhost", "[::1]"]);

/** Where the Mission OS page server is. Only an address on this PC is accepted. */
export function helperBase(env) {
  try {
    const url = new URL(env.MISSION_OS_PAGE_URL ?? "");
    if (url.protocol === "http:" && LOCAL.has(url.hostname) && !url.username && !url.password) return url.origin;
  } catch {
    // fall through to the usual place
  }
  return DEFAULT_BASE;
}

function under(root, rest) {
  let decoded;
  try {
    decoded = decodeURIComponent(rest);
  } catch {
    return null;
  }
  if (decoded.includes("\0") || decoded.includes("\\")) return null;
  const parts = decoded.split("/");
  if (parts.some((part) => part === ".." || part === "." || part === "")) return null;
  const base = path.resolve(root);
  const file = path.resolve(base, ...parts);
  return file.startsWith(base + path.sep) ? file : null;
}

/** Which click areas the page may report, and how many boxes each may hold. */
export function cleanRects(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 8).map((r) => ({ x: Number(r?.x), y: Number(r?.y), width: Number(r?.width), height: Number(r?.height) }));
}

/** The page is trusted to be showing the sign only while it keeps saying so. */
export const PAGE_QUIET_MS = 3000;
export const PAGE_LOST_MS = 12000;
export function pageHealth(sinceBeat) {
  if (!(sinceBeat >= 0) || sinceBeat > PAGE_LOST_MS) return "lost";
  return sinceBeat > PAGE_QUIET_MS ? "quiet" : "alive";
}

/** Maps an address inside the window to a file. Anything outside the four places is refused. */
export function resolveAsset(pathname, roots) {
  if (pathname === "/avatar/model") return roots.avatar;
  for (const [prefix, root] of [["/app/", roots.app], ["/vendor/three/", roots.three], ["/vendor/three-vrm/", roots.vrm]]) {
    if (pathname.startsWith(prefix)) return under(root, pathname.slice(prefix.length));
  }
  return null;
}
