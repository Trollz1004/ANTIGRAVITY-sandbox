// The desktop app: one small see-through window that floats over every other
// app, never takes the keyboard, and lets clicks through wherever it is empty.

import { app, BrowserWindow, ipcMain, net, protocol, screen, session } from "electron";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  WINDOW,
  clampToWorkArea,
  defaultPosition,
  helperBase,
  hit,
  micPress,
  parseSaved,
  resolveAsset,
  signFor,
  windowOptions,
} from "./logic.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const PAGE = "shell://shell/app/index.html";
const TICK_MS = 33;
const MIC_POLL_MS = 1000;
const MIC_TIMEOUT_MS = 1500;
const DRAG_MAX_MS = 60_000;

/** The folder of an installed package, found from the file Node would load for it. */
function packageRoot(name) {
  let dir = path.dirname(require.resolve(name));
  while (!existsSync(path.join(dir, "package.json"))) dir = path.dirname(dir);
  return dir;
}

/** The figure is one file that can be swapped: set MISSION_OS_AVATAR to a .glb or .vrm. */
function avatarFile() {
  const chosen = process.env.MISSION_OS_AVATAR;
  if (chosen && /\.(glb|vrm)$/i.test(chosen) && existsSync(chosen)) return path.resolve(chosen);
  return path.join(here, "../../../assets/studio/mannequin/mannequin-lod0.glb");
}

const roots = {
  app: path.join(here, "renderer"),
  three: packageRoot("three"),
  vrm: path.join(packageRoot("@pixiv/three-vrm"), "lib"),
  avatar: avatarFile(),
};

const proofDir = process.env.MISSION_OS_SHELL_PROOF || "";
const factsFile = process.env.MISSION_OS_SHELL_FACTS || "";
let figureInfo = null;

/** What the window says about itself, for a check on a real screen. Numbers and yes or no only. */
function facts() {
  return {
    at: new Date().toISOString(),
    focused: win.isFocused(),
    focusable: win.isFocusable(),
    onTop: win.isAlwaysOnTop(),
    visible: win.isVisible(),
    bounds: win.getBounds(),
    clicksPassThrough: passing,
    dragging: Boolean(drag),
    sign: signFor(helperState).key,
    helperAnswering: helperState !== null,
    figure: figureInfo,
  };
}

protocol.registerSchemesAsPrivileged([
  { scheme: "shell", privileges: { standard: true, secure: true, supportFetchAPI: true } },
]);

if (!app.requestSingleInstanceLock()) app.quit();

const workAreas = () => screen.getAllDisplays().map((display) => display.workArea);
const placeFile = () => path.join(app.getPath("userData"), "place.json");

function loadPlace() {
  let saved = null;
  try {
    saved = parseSaved(readFileSync(placeFile(), "utf8"));
  } catch {
    // first start: no saved place yet
  }
  return clampToWorkArea(saved ?? defaultPosition(screen.getPrimaryDisplay().workArea), workAreas());
}

function savePlace(position) {
  try {
    mkdirSync(path.dirname(placeFile()), { recursive: true });
    const draft = placeFile() + ".new";
    writeFileSync(draft, JSON.stringify(position));
    renameSync(draft, placeFile());
  } catch {
    // a place that cannot be saved only means the figure starts in its usual corner next time
  }
}

let win = null;
let hot = [];
let drag = null;
let passing = null;
let proofCursor = null;

function place(position) {
  // Width and height are sent every time: on a scaled screen a frameless window can grow when only moved.
  win.setBounds({ x: position.x, y: position.y, width: WINDOW.width, height: WINDOW.height });
}

function tick() {
  if (!win || win.isDestroyed()) return;
  const cursor = proofCursor ?? screen.getCursorScreenPoint();
  if (drag && Date.now() - drag.since > DRAG_MAX_MS) endDrag();
  if (drag) place(clampToWorkArea({ x: cursor.x - drag.dx, y: cursor.y - drag.dy }, workAreas()));
  const bounds = win.getBounds();
  const local = { x: cursor.x - bounds.x, y: cursor.y - bounds.y };
  const pass = !(drag || hit(local, hot));
  if (pass !== passing) {
    passing = pass;
    win.setIgnoreMouseEvents(pass, { forward: true });
  }
  win.webContents.send("cursor", local);
}

function endDrag() {
  if (!drag) return;
  drag = null;
  const bounds = win.getBounds();
  savePlace({ x: bounds.x, y: bounds.y });
}

// ---- the ON AIR sign: the helper's word, never a guess ----

const base = helperBase(process.env);
const HEADERS = { "x-mission-os": "window-cards" };
let helperState = null;
let pressing = false;

function pushSign() {
  if (!win || win.isDestroyed()) return;
  const sign = pressing ? signFor({ mic: { on: false, changing: true } }) : signFor(helperState);
  const silent = helperState === null && !pressing;
  // When the helper says the microphone cannot be used, its own reason is shown instead of "press to go live".
  const why = sign.key === "off" && helperState?.mic?.available === false && typeof helperState.mic.why === "string" ? helperState.mic.why.slice(0, 90) : "";
  win.webContents.send("sign", {
    key: sign.key,
    word: sign.word,
    hint: silent ? "Start Mission OS to use the microphone" : why || sign.hint,
  });
  return sign.key;
}

async function ask(route, body) {
  try {
    const reply = await fetch(`${base}/api/window-cards${route}`, {
      method: body ? "POST" : "GET",
      headers: body ? { ...HEADERS, "content-type": "application/json" } : HEADERS,
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(MIC_TIMEOUT_MS),
      redirect: "error",
    });
    return reply.ok ? await reply.json() : null;
  } catch {
    return null;
  }
}

async function readMic() {
  helperState = await ask("/state");
  pushSign();
}

async function pressMic() {
  if (pressing) return;
  const key = signFor(helperState).key;
  pressing = true;
  pushSign();
  await ask("/mic", micPress(key));
  helperState = await ask("/state");
  pressing = false;
  pushSign();
}

// ---- start ----

function fromOurPage(event) {
  return Boolean(win) && event.sender === win.webContents && event.senderFrame?.url === PAGE;
}

function cleanRects(value) {
  if (!Array.isArray(value)) return [];
  return value.slice(0, 16).map((r) => ({ x: Number(r?.x), y: Number(r?.y), width: Number(r?.width), height: Number(r?.height) }));
}

async function proof() {
  const { writeFile, mkdir } = await import("node:fs/promises");
  await mkdir(proofDir, { recursive: true });
  const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  const bounds = win.getBounds();
  const shots = [
    ["1-ahead", { x: bounds.x + WINDOW.width / 2, y: bounds.y + 120 }, 0],
    ["2-look-left", { x: bounds.x - 600, y: bounds.y + 60 }, 0],
    ["3-look-right-down", { x: bounds.x + 900, y: bounds.y + 500 }, 0],
    ["4-blink", { x: bounds.x + WINDOW.width / 2, y: bounds.y + 120 }, 1],
  ];
  for (const [name, cursor, blink] of shots) {
    proofCursor = cursor;
    win.webContents.send("pose", { blink });
    await wait(1200);
    await writeFile(path.join(proofDir, `${name}.png`), (await win.webContents.capturePage()).toPNG());
  }
  if (process.env.MISSION_OS_SHELL_PROOF_TOUR) {
    // A short walk of the mouse around her, one picture each step, for a preview clip.
    const steps = 56;
    const track = [];
    for (let i = 0; i < steps; i += 1) {
      const a = (i / steps) * Math.PI * 2;
      proofCursor = { x: Math.round(bounds.x + 170 + Math.sin(a) * 520), y: Math.round(bounds.y + 150 - Math.cos(a) * 190) };
      win.webContents.send("pose", { blink: i === 20 || i === 21 || i === 44 ? 1 : 0 });
      await wait(90);
      await writeFile(path.join(proofDir, `tour-${String(i).padStart(2, "0")}.png`), (await win.webContents.capturePage()).toPNG());
      track.push({ x: proofCursor.x - bounds.x, y: proofCursor.y - bounds.y });
    }
    await writeFile(path.join(proofDir, "tour.json"), JSON.stringify(track));
  }
  if (process.env.MISSION_OS_SHELL_PROOF_PRESS) {
    await writeFile(path.join(proofDir, "5-before-press.png"), (await win.webContents.capturePage()).toPNG());
    await pressMic();
    await wait(600);
    await writeFile(path.join(proofDir, "6-after-press.png"), (await win.webContents.capturePage()).toPNG());
    await pressMic();
    await wait(600);
    await writeFile(path.join(proofDir, "7-after-second-press.png"), (await win.webContents.capturePage()).toPNG());
  }
  await writeFile(path.join(proofDir, "facts.json"), JSON.stringify(facts()));
  app.quit();
}

app.whenReady().then(() => {
  protocol.handle("shell", (request) => {
    const url = new URL(request.url);
    const file = url.host === "shell" ? resolveAsset(url.pathname, roots) : null;
    if (!file || !existsSync(file)) return new Response("", { status: 404 });
    return net.fetch(pathToFileURL(file).toString());
  });
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, answer) => answer(false));

  win = new BrowserWindow(windowOptions(loadPlace(), path.join(here, "preload.cjs")));
  win.setAlwaysOnTop(true, "screen-saver");
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setIgnoreMouseEvents(true, { forward: true });
  passing = true;
  win.webContents.setWindowOpenHandler(() => ({ action: "deny" }));
  win.webContents.on("will-navigate", (event) => event.preventDefault());
  win.once("ready-to-show", () => win.showInactive());
  win.on("closed", () => {
    win = null;
  });

  ipcMain.on("hot", (event, rects) => {
    if (fromOurPage(event)) hot = cleanRects(rects);
  });
  ipcMain.on("drag", (event, on) => {
    if (!fromOurPage(event)) return;
    if (on !== true) return endDrag();
    const cursor = screen.getCursorScreenPoint();
    const bounds = win.getBounds();
    drag = { dx: cursor.x - bounds.x, dy: cursor.y - bounds.y, since: Date.now() };
  });
  ipcMain.on("mic-press", (event) => {
    if (fromOurPage(event)) void pressMic();
  });
  ipcMain.on("close", async (event) => {
    if (!fromOurPage(event)) return;
    // With the sign gone nobody can see the microphone, so it is turned off on the way out.
    if (helperState !== null && signFor(helperState).key !== "off") await ask("/mic", { on: false });
    app.quit();
  });
  ipcMain.once("ready", (event, info) => {
    if (!fromOurPage(event)) return;
    const bones = info?.bones ?? {};
    figureInfo = info?.failed ? { failed: true } : { head: bones.head === true, neck: bones.neck === true, eyes: Number(bones.eyes) || 0, vrm: bones.vrm === true, idle: bones.idle === true };
    if (proofDir) void proof();
  });

  const again = () => win && !drag && place(clampToWorkArea(win.getBounds(), workAreas()));
  screen.on("display-metrics-changed", again);
  screen.on("display-removed", again);

  const ticking = setInterval(tick, TICK_MS);
  const polling = setInterval(() => void readMic(), MIC_POLL_MS);
  const telling = factsFile
    ? setInterval(() => {
        try {
          if (win && !win.isDestroyed()) writeFileSync(factsFile, JSON.stringify(facts()));
        } catch {
          // a facts file that cannot be written never stops the figure
        }
      }, 2000)
    : null;
  void readMic();
  app.on("before-quit", () => {
    clearInterval(ticking);
    clearInterval(polling);
    if (telling) clearInterval(telling);
  });

  void win.loadURL(PAGE);
});

app.on("window-all-closed", () => app.quit());
