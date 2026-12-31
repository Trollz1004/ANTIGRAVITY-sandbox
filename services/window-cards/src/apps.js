// The owner's list of apps Claudia may open. Speech only ever picks an entry
// from this list. It never supplies a file name, an address or an argument.

import { normalize } from "./commands.js";

const URI_SCHEMES = new Set(["https:", "claude:", "ms-settings:"]);
const ID = /^[a-z0-9][a-z0-9-]{0,39}$/;

export const DEFAULT_APPS = [
  {
    id: "claude",
    name: "Claude",
    say: ["claude desktop", "claude app"],
    run: { kind: "uri", uri: "claude://" },
    match: { process: ["claude"] },
  },
  {
    id: "powershell",
    name: "PowerShell",
    say: ["power shell"],
    run: { kind: "exe", file: "powershell.exe" },
    // Windows 11 opens PowerShell inside the Terminal program, so the title tells them apart.
    match: { process: ["powershell", "pwsh", "windowsterminal"], title: "powershell" },
  },
  {
    id: "remote-desktop",
    name: "Chrome Remote Desktop",
    say: ["remote desktop"],
    run: { kind: "uri", uri: "https://remotedesktop.google.com/access" },
    match: { title: "chrome remote desktop" },
  },
  {
    id: "terminal",
    name: "Terminal",
    say: ["windows terminal"],
    run: { kind: "exe", file: "wt.exe" },
    match: { process: ["windowsterminal"] },
  },
  {
    id: "chrome",
    name: "Chrome",
    say: ["google chrome", "browser"],
    run: { kind: "exe", file: "chrome.exe" },
    match: { process: ["chrome"] },
  },
  {
    id: "edge",
    name: "Edge",
    say: ["microsoft edge"],
    run: { kind: "exe", file: "msedge.exe" },
    match: { process: ["msedge"] },
  },
  {
    id: "files",
    name: "File Explorer",
    say: ["files", "explorer"],
    run: { kind: "exe", file: "explorer.exe" },
    match: { process: ["explorer"] },
  },
  {
    id: "notepad",
    name: "Notepad",
    say: [],
    run: { kind: "exe", file: "notepad.exe" },
    match: { process: ["notepad"] },
  },
  {
    id: "calculator",
    name: "Calculator",
    say: [],
    run: { kind: "exe", file: "calc.exe" },
    match: { process: ["calculatorapp", "calc"], title: "calculator" },
  },
  {
    id: "paint",
    name: "Paint",
    say: [],
    run: { kind: "exe", file: "mspaint.exe" },
    match: { process: ["mspaint"] },
  },
  {
    id: "settings",
    name: "Settings",
    say: ["windows settings"],
    run: { kind: "uri", uri: "ms-settings:" },
    match: { process: ["systemsettings"] },
  },
];

function isText(value, max) {
  return typeof value === "string" && value.length > 0 && value.length <= max && !/[\u0000-\u001f]/.test(value);
}

function checkRun(run) {
  if (!run || typeof run !== "object") return "run is missing";
  if (run.kind === "uri") {
    if (!isText(run.uri, 300)) return "run.uri is missing";
    let scheme;
    try {
      scheme = new URL(run.uri).protocol;
    } catch {
      return "run.uri is not an address";
    }
    if (!URI_SCHEMES.has(scheme)) return `run.uri may not start with ${scheme}`;
    return null;
  }
  if (run.kind === "exe") {
    // A bare program name, or a full path on a local drive. Never a share, a link or a script.
    const plain = /^[\w.-]+\.exe$/i.test(run.file) && !run.file.includes("..");
    const full = /^[a-z]:\\[^"<>|*?:/]+\.exe$/i.test(run.file) && !run.file.includes("..");
    if (!isText(run.file, 260) || !(plain || full)) return "run.file must be a program name ending in .exe";
    if (run.args !== undefined) {
      if (!Array.isArray(run.args) || run.args.length > 8 || !run.args.every((arg) => isText(arg, 200) && !arg.endsWith("\\") && !arg.includes('"'))) {
        return "run.args must be a short list of text, with no quote mark and no ending backslash";
      }
    }
    return null;
  }
  return "run.kind must be exe or uri";
}

/**
 * Checks an apps list. A bad entry is left out and named, it never stops the rest.
 * @returns {{apps: object[], problems: string[]}}
 */
export function checkApps(list) {
  const apps = [];
  const problems = [];
  if (!Array.isArray(list)) return { apps, problems: ["the apps file must hold a list"] };
  const seen = new Set();
  list.forEach((entry, index) => {
    const where = `entry ${index + 1}`;
    if (!entry || typeof entry !== "object") return problems.push(`${where}: not an app`);
    if (typeof entry.id !== "string" || !ID.test(entry.id)) return problems.push(`${where}: bad id`);
    if (seen.has(entry.id)) return problems.push(`${where}: id ${entry.id} is used twice`);
    if (!isText(entry.name, 60) || !normalize(entry.name)) return problems.push(`${entry.id}: bad name`);
    const runProblem = checkRun(entry.run);
    if (runProblem) return problems.push(`${entry.id}: ${runProblem}`);
    const say = Array.isArray(entry.say) ? entry.say.filter((word) => isText(word, 60)).slice(0, 8) : [];
    const match = entry.match && typeof entry.match === "object" ? entry.match : {};
    const processes = Array.isArray(match.process)
      ? match.process.filter((name) => isText(name, 80)).map(processKey)
      : [];
    const title = isText(match.title, 80) ? match.title.toLowerCase() : "";
    seen.add(entry.id);
    apps.push({
      id: entry.id,
      name: entry.name,
      say,
      run:
        entry.run.kind === "uri"
          ? { kind: "uri", uri: entry.run.uri }
          : { kind: "exe", file: entry.run.file, args: entry.run.args ? [...entry.run.args] : [] },
      match: { process: processes, title },
    });
  });
  return { apps, problems };
}

export function processKey(name) {
  return String(name ?? "")
    .toLowerCase()
    .replace(/\.exe$/, "");
}

/**
 * The app a window belongs to, or null. A title match beats a program match, and an
 * app that names both loses to a program-only app when only its program matches.
 */
export function appForWindow(win, apps) {
  const process = processKey(win.process);
  const title = String(win.title ?? "").toLowerCase();
  let best = null;
  let bestScore = 0;
  for (const app of apps) {
    const byProcess = app.match.process.includes(process);
    const byTitle = app.match.title !== "" && title.includes(app.match.title);
    let score = 0;
    if (app.match.title !== "" && app.match.process.length > 0) score = byProcess && byTitle ? 3 : byProcess ? 0.5 : 0;
    else if (app.match.title !== "") score = byTitle ? 2 : 0;
    else score = byProcess ? 1 : 0;
    if (score > bestScore) {
      best = app;
      bestScore = score;
    }
  }
  return best;
}

/** A short name to show and say for a window that is in no app entry. */
export function windowLabel(win) {
  const described = String(win.description ?? "").trim();
  if (described && described.length <= 40) return described;
  const process = processKey(win.process);
  return process ? process.charAt(0).toUpperCase() + process.slice(1) : "Window";
}

/**
 * Every name that can be said, and what it points at.
 * @param {object[]} apps checked apps
 * @param {object[]} windows windows with appId and label filled in
 */
export function spokenNames(apps, windows) {
  const names = [];
  const add = (spoken, type, id, label) => {
    const key = normalize(spoken);
    if (!key || key.split(" ").length > 5) return;
    names.push({ spoken: key, type, id, label });
  };
  for (const app of apps) {
    add(app.name, "app", app.id, app.name);
    for (const word of app.say) add(word, "app", app.id, app.name);
  }
  for (const win of windows) {
    if (win.appId) continue;
    add(win.label, "window", win.id, win.label);
  }
  return names;
}
