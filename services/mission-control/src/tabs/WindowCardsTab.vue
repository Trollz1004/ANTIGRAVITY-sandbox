<script setup lang="ts">
/**
 * Windows by mouse and by voice. A row of approved apps on top, one large live
 * card per open window, and Claudia's bar underneath. The page only ever asks
 * the local helper for four things: list, open, switch, close.
 * Every spoken action has a button here that does the same.
 */
import { computed, nextTick, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import { appState } from "../store";
import { needsYou, notices } from "../notices/notices";
import { settleGate } from "./settle.mjs";

type Win = { id: number; title: string; label: string; name?: string; minimized: boolean; front: boolean; appId: string | null; self?: boolean };
type AppTile = { id: string; name: string; running: boolean };
type Ask = { id: string; kind: string; label: string; title?: string; windowId: number };
type Choice = { label: string; title?: string; type: "app" | "window"; id: string | number; action?: "open" | "pullUp" | "close" };
type Heard = { text: string; source: string; at: number; ok: boolean; message: string; choices?: Choice[]; overview?: boolean; windowId?: number };
type State = {
  demo: boolean;
  trouble: string;
  problems: string[];
  windows: Win[];
  apps: AppTile[];
  mic: { available: boolean; on: boolean; unsure: boolean; changing?: boolean; why: string };
  heard: Heard | null;
  asks: Ask[];
};
type Result = { ok?: boolean; message?: string; error?: string; windowId?: number; overview?: boolean };

const API = "/api/window-cards";
const PAGE = { "X-Mission-OS": "window-cards" };

const state = ref<State | null>(null);
const blocked = ref("");
const chosenId = ref<number | null>(null);
const showAll = ref(false);
const wantPictures = ref(true);
/** Stream-Safe at the top of the page wins: no live picture and no window title while it is on. */
const showPictures = computed(() => !appState.redact && wantPictures.value);
const typed = ref("");
const busy = ref(false);
const micAsked = ref(false);
const reply = ref<{ ok: boolean; text: string; said?: string } | null>(null);
const choices = ref<Choice[]>([]);
const thumbs = reactive(new Map<number, string>());
const icons = reactive(new Map<number, string>());
const rail = ref<HTMLElement | null>(null);
const keepButton = ref<HTMLButtonElement | null>(null);
const closeButton = ref<HTMLButtonElement | null>(null);
/** Tab stays inside the close question: it moves between its two buttons and nowhere else. */
const askTab = () => (document.activeElement === keepButton.value ? closeButton : keepButton).value?.focus();

/** Claudia's window: a short muted loop, with a still or a plain panel when motion is off or a file is missing. */
const CLAUDIA_VIDEO = "/assets/claudia-window/claudia-loop.mp4";
const CLAUDIA_STILL = "/assets/claudia-window/claudia-still.webp";
const videoEl = ref<HTMLVideoElement | null>(null);
const videoFailed = ref(false);
const stillFailed = ref(false);
const systemReduced = ref(false);
let reducedQuery: MediaQueryList | null = null;
const onReducedChange = () => {
  systemReduced.value = reducedQuery?.matches ?? false;
};
/** Reduced Motion on this page, or asked for by the PC itself: the video is never loaded or played. */
const stillOnly = computed(() => !appState.motion || systemReduced.value);
const showWindowVideo = computed(() => !stillOnly.value && !videoFailed.value);

async function armVideo() {
  await nextTick();
  const el = videoEl.value;
  if (!el) return;
  el.muted = true;
  try {
    await el.play();
  } catch {
    // There are no controls to press, so a video that will not play gives way to the still.
    // A video already taken off the page, or one that plays after all, changes nothing.
    if (videoEl.value === el && el.isConnected && el.paused) videoFailed.value = true;
  }
}

let pollTimer = 0;
let thumbTimer = 0;
let lastHeardAt = 0;
let loaded = false;
let gone = false;
let slowTick = 0;
const askedIcons = new Set<number>();

/** This page's own browser window is in the list too. A card for it helps nobody. */
const windows = computed(() => (state.value?.windows ?? []).filter((win) => !win.self));
const chosen = computed(() => windows.value.find((win) => win.id === chosenId.value) ?? null);
const ask = computed(() => state.value?.asks[0] ?? null);
const examples = computed(() => (state.value?.apps ?? []).slice(0, 3).map((app) => `Claudia, pull up ${app.name}`));

async function call(path: string, body?: unknown): Promise<any> {
  const response = await fetch(API + path, {
    method: body === undefined ? "GET" : "POST",
    headers: body === undefined ? PAGE : { ...PAGE, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    cache: "no-store",
  });
  const data = await response.json().catch(() => ({}));
  if (response.status === 403) throw new Error(`refused:${data.error ?? ""}`);
  return data;
}

function explain(error: unknown): string {
  const text = String((error as Error)?.message ?? error);
  if (text.startsWith("refused:not-this-pc") || text.startsWith("refused:bad-host")) {
    return "For safety this screen only works on the PC itself. Open it there, at the localhost address.";
  }
  if (text.startsWith("refused:")) return "The helper refused this page. Reload it and try again.";
  return "The helper is not answering. Start Mission OS on this PC with npm run dev.";
}

/** One state read at a time. A read asked for after an action waits for the one under way, then reads afresh. */
let pollRun: Promise<void> | null = null;
function poll(): Promise<void> {
  const run: Promise<void> = (pollRun ? pollRun.then(pollOnce) : pollOnce()).finally(() => {
    if (pollRun === run) pollRun = null;
  });
  pollRun = run;
  return run;
}
/** The timer never stacks a read behind one that has not come back. */
const pollTimed = () => {
  if (!pollRun) void poll();
};

async function pollOnce() {
  try {
    const next: State = await call(`/state?self=${encodeURIComponent(document.title.slice(0, 120))}`);
    blocked.value = "";
    state.value = next;
    // What was heard before this page opened is old news; everything after is shown.
    if (!loaded) lastHeardAt = next.heard?.at ?? 0;
    loaded = true;
    if (next.heard && next.heard.at !== lastHeardAt) {
      lastHeardAt = next.heard.at;
      // Only speech shows up here; typed commands answer the request directly.
      if (next.heard.source === "voice") show(next.heard, next.heard.text);
    }
    if (!chosen.value) chosenId.value = (windows.value.find((win) => win.front) ?? windows.value[0])?.id ?? null;
    for (const win of windows.value) {
      if (!askedIcons.has(win.id)) {
        askedIcons.add(win.id);
        void loadPicture("icon", win.id);
      }
    }
    const open = new Set(next.windows.map((win) => win.id));
    // A window that left the list and comes back is asked for its icon again.
    for (const id of askedIcons) if (!open.has(id)) askedIcons.delete(id);
    for (const map of [thumbs, icons]) {
      for (const [id, url] of map) {
        if (!open.has(id)) {
          URL.revokeObjectURL(url);
          map.delete(id);
        }
      }
    }
  } catch (error) {
    blocked.value = explain(error);
  }
}

/** Pictures on their way. A slow window is never asked twice at once, so requests cannot pile up in front of a mute. */
const loading = new Set<string>();
async function loadPicture(kind: "thumb" | "icon", id: number) {
  // With pictures hidden, none is even asked for.
  if (gone || (kind === "thumb" && !showPictures.value)) return;
  const key = `${kind}${id}`;
  if (loading.has(key)) return;
  loading.add(key);
  try {
    const response = await fetch(`${API}/${kind}?id=${id}&w=${kind === "thumb" && id === chosenId.value ? 960 : 480}`, {
      headers: PAGE,
      cache: "no-store",
    });
    const map = kind === "thumb" ? thumbs : icons;
    if (!response.ok) {
      const old = map.get(id);
      if (kind === "thumb" && old) {
        map.delete(id);
        URL.revokeObjectURL(old);
      }
      // A helper fault is not an answer: the icon is asked for again on a later round.
      if (kind === "icon" && response.status >= 500) askedIcons.delete(id);
      return;
    }
    const picture = await response.blob();
    // Left the tab while it loaded: make no address that nothing would release.
    if (gone) return;
    const old = map.get(id);
    map.set(id, URL.createObjectURL(picture));
    if (old) window.setTimeout(() => URL.revokeObjectURL(old), 1500);
  } catch {
    // The next round tries again.
    if (kind === "icon") askedIcons.delete(id);
  } finally {
    loading.delete(key);
  }
}

/** The chosen card refreshes about once a second, the others every fifth round. */
function refreshPictures() {
  if (document.hidden || !showPictures.value) return;
  slowTick = (slowTick + 1) % 5;
  for (const win of windows.value) {
    if (win.minimized) continue;
    if (win.id === chosenId.value || slowTick === 0 || !thumbs.has(win.id)) void loadPicture("thumb", win.id);
  }
}

function show(result: Result & { choices?: Choice[] }, said?: string) {
  reply.value = { ok: result.ok !== false && !result.error, text: result.message ?? "That did not work.", said };
  choices.value = result.choices ?? [];
  if (result.overview) showAll.value = true;
  if (result.windowId) chosenId.value = result.windowId;
}

async function act(path: string, body: unknown, said?: string) {
  if (busy.value) return;
  busy.value = true;
  try {
    show(await call(path, body), said);
  } catch (error) {
    reply.value = { ok: false, text: explain(error) };
  } finally {
    busy.value = false;
    void poll();
  }
}

const switchTo = (win: Win) => {
  chosenId.value = win.id;
  void act("/switch", { id: win.id });
};
const pullUp = (app: AppTile) => act("/pull-up", { appId: app.id });
const askClose = (win: Win) => act("/close", { id: win.id });

/** Mute and the answer to a question never wait behind another action: a press must always count. */
async function actNow(path: string, body: unknown) {
  try {
    show(await call(path, body));
  } catch (error) {
    reply.value = { ok: false, text: explain(error) };
  } finally {
    void poll();
  }
}
const muteNow = () => actNow("/mic", { on: false });
// A second question takes the first one's place with Yes in the same spot, so a fast
// double press could answer both. A fresh question ignores presses for a moment.
const settle = settleGate();
const answer = (yes: boolean) =>
  ask.value && settle.ready(ask.value.id) && actNow(yes ? "/confirm" : "/cancel", { askId: ask.value.id });
// Not sure it is off: the press asks for off again, never for on.
/** on and off are said only once the helper has confirmed them; "wait" while a change is on its way. */
const micShown = computed<"on" | "off" | "wait" | "unsure">(() => {
  const mic = state.value?.mic;
  if (!mic || mic.unsure) return "unsure";
  if (mic.changing || micAsked.value) return "wait";
  return mic.on ? "on" : "off";
});
/** A press for on shows "wait" at once, until the helper's answer has been read back. */
async function startMic() {
  if (busy.value) return;
  micAsked.value = true;
  try {
    await act("/mic", { on: true });
    await poll();
  } finally {
    micAsked.value = false;
  }
}
// While nothing is confirmed, a press always means off.
const toggleMic = () => (micShown.value !== "off" ? muteNow() : startMic());
/** A choice keeps what was asked: picking one after "close" asks to close it, never switches. */
function pick(choice: Choice) {
  if (choice.action === "close") {
    // Never this screen itself, and with several windows the person picks which one.
    const open = windows.value.filter((item) => (choice.type === "window" ? item.id === choice.id : item.appId === choice.id));
    if (open.length === 1) return act("/close", { id: open[0].id });
    if (open.length > 1) {
      reply.value = { ok: false, text: `${choice.label} has ${open.length} windows open. Pick the one to close.` };
      choices.value = open.map((item) => ({ label: item.name ?? item.label, title: item.title, type: "window", id: item.id, action: "close" }));
      return;
    }
    reply.value = { ok: false, text: `${choice.label} has no window to close.` };
    choices.value = [];
    return;
  }
  if (choice.type === "window") return act("/switch", { id: choice.id });
  return act(choice.action === "open" ? "/open" : "/pull-up", { appId: choice.id });
}

/**
 * The floating mute button: a small window of this page that stays on top of
 * every app, so the microphone can be seen and turned off from anywhere.
 * It says CHECK MIC, never OFF AIR, when the helper has not confirmed, and
 * ONE MOMENT while a start or a stop is still on its way.
 */
type FloatApi = { requestWindow(options: { width: number; height: number }): Promise<Window> };
const floatApi = (window as unknown as { documentPictureInPicture?: FloatApi }).documentPictureInPicture;
const canFloat = Boolean(floatApi);
const floating = ref(false);
let floatWindow: Window | null = null;
let floatButton: HTMLButtonElement | null = null;
let floatNotice: HTMLButtonElement | null = null;
/** What the sign shows now. It is redrawn only when this changes, so a press is never cut short by a redraw. */
let floatShown = "";

/** Drawn like the lit sign outside a radio studio: red and glowing only while live. */
const SIGN = {
  on: { word: "ON AIR", hint: "Claudia is listening. Press to mute", ground: "#b00f17", ink: "#ffffff", edge: "#ffffff", glow: "0 0 34px 6px rgba(255,60,60,.75), inset 0 0 22px rgba(255,255,255,.22)" },
  off: { word: "OFF AIR", hint: "Microphone is off. Press to go live", ground: "#17181c", ink: "#c9ced8", edge: "#6b707a", glow: "none" },
  wait: { word: "ONE MOMENT", hint: "Not confirmed yet. Press to turn it off", ground: "#17181c", ink: "#ffc44d", edge: "#ffc44d", glow: "none" },
  unknown: { word: "CHECK MIC", hint: "Not confirmed off. Press to check", ground: "#17181c", ink: "#ffc44d", edge: "#ffc44d", glow: "none" },
};

function paintFloat() {
  if (!floatButton || !floatWindow) return;
  const shown = blocked.value ? "unsure" : micShown.value;
  const known = shown === "on" || shown === "off";
  const on = shown === "on";
  const look = shown === "on" ? SIGN.on : shown === "off" ? SIGN.off : shown === "wait" ? SIGN.wait : SIGN.unknown;
  if (shown === floatShown) return;
  floatShown = shown;
  const doc = floatWindow.document;
  floatButton.replaceChildren();
  const sign = doc.createElement("span");
  sign.style.cssText = `display:flex;align-items:center;justify-content:center;gap:14px;padding:10px 18px;border-radius:14px;border:4px solid ${look.edge};background:${look.ground};color:${look.ink};box-shadow:${look.glow};pointer-events:none`;
  const lamp = doc.createElement("span");
  lamp.style.cssText = `flex:0 0 18px;height:18px;border-radius:50%;background:${on ? "#ffffff" : "transparent"};border:3px solid ${look.ink}`;
  if (on) lamp.className = "lamp";
  const word = doc.createElement("strong");
  word.textContent = look.word;
  word.style.cssText = `font-size:${known ? 44 : 36}px;font-weight:800;letter-spacing:${known ? 5 : 3}px;line-height:1;white-space:nowrap`;
  sign.append(lamp, word);
  const hint = doc.createElement("span");
  hint.textContent = look.hint;
  hint.style.cssText = "display:block;font-size:17px;margin-top:12px;color:#ffffff;pointer-events:none";
  floatButton.append(sign, hint);
  floatButton.setAttribute("aria-pressed", String(on));
}

/** The AI team's strip under the sign. A number only, and nothing at all while Stream-Safe is on. */
function paintNotice() {
  if (!floatNotice) return;
  const count = needsYou.value;
  floatNotice.hidden = count === 0;
  floatNotice.textContent = count ? (count === 1 ? "1 NEEDS YOU" : `${count} NEED YOU`) : "";
}

/** Used when a window closes: the request must outlive the page. */
function micOffNow() {
  void fetch(API + "/mic", {
    method: "POST",
    headers: { ...PAGE, "Content-Type": "application/json" },
    body: JSON.stringify({ on: false }),
    keepalive: true,
  }).catch(() => {});
}

async function openFloat() {
  if (!floatApi || floatWindow) return;
  try {
    const opened = await floatApi.requestWindow({ width: 360, height: 240 });
    floatWindow = opened;
    const doc = opened.document;
    doc.title = "Claudia's microphone";
    doc.body.style.cssText = "margin:0;height:100vh;display:flex;flex-direction:column;background:#101114;font-family:system-ui,'Segoe UI',sans-serif";
    floatButton = doc.createElement("button");
    floatButton.style.cssText =
      "flex:1;min-height:0;width:100%;border:0;margin:0;padding:14px;cursor:pointer;text-align:center;background:#0b0c0e;font:inherit";
    const style = doc.createElement("style");
    style.textContent =
      "@keyframes live{50%{opacity:.25}}.lamp{animation:live 1.4s ease-in-out infinite}@media (prefers-reduced-motion:reduce){.lamp{animation:none}}[hidden]{display:none}button:focus-visible{outline:4px solid #ffc44d;outline-offset:-6px}";
    doc.head.append(style);
    floatButton.addEventListener("click", () => {
      if (blocked.value || !state.value) return void poll();
      void toggleMic();
    });
    floatNotice = doc.createElement("button");
    floatNotice.style.cssText =
      "flex:0 0 62px;width:100%;border:0;margin:0;cursor:pointer;background:#ffc44d;color:#0b0c0e;font:800 28px system-ui,'Segoe UI',sans-serif;letter-spacing:2px";
    floatNotice.addEventListener("click", () => {
      if (!needsYou.value) return;
      notices.open = true;
      window.focus();
    });
    doc.body.append(floatButton, floatNotice);
    // Closing the floating button means "stop listening".
    opened.addEventListener("pagehide", () => {
      floatWindow = null;
      floatButton = null;
      floatNotice = null;
      floatShown = "";
      floating.value = false;
      micOffNow();
      void poll();
    });
    floating.value = true;
    floatShown = "";
    paintFloat();
    paintNotice();
  } catch {
    reply.value = { ok: false, text: "The floating button could not open. Press the button here again." };
  }
}

function sendTyped(text = typed.value) {
  const words = text.trim();
  if (!words) return;
  typed.value = "";
  void act("/say", { text: words }, words);
}

function step(by: number, keys = false) {
  const list = windows.value;
  if (!list.length) return;
  const at = Math.max(0, list.findIndex((win) => win.id === chosenId.value));
  const id = list[(at + by + list.length) % list.length].id;
  chosenId.value = id;
  // The keyboard follows the highlight, so Enter acts on the card that is lit.
  if (keys) void nextTick(() => document.querySelector<HTMLElement>(`[data-window="${id}"] .wc-picture`)?.focus({ preventScroll: true }));
}

function appIcon(app: AppTile): string | undefined {
  const win = windows.value.find((item) => item.appId === app.id);
  return win ? icons.get(win.id) : undefined;
}

watch(chosenId, async (id) => {
  await nextTick();
  if (id === null || showAll.value) return;
  const card = rail.value?.querySelector<HTMLElement>(`[data-window="${id}"]`);
  const smooth = document.documentElement.dataset.motion !== "off";
  card?.scrollIntoView({ behavior: smooth ? "smooth" : "auto", inline: "center", block: "nearest" });
  void loadPicture("thumb", id);
});

watch(needsYou, paintNotice, { flush: "sync" });
// The sign follows exactly what the screen says, press by press, not only each new answer.
watch([micShown, blocked], paintFloat);

// Every new video element gets armed: first load, after a reconnect, and after Reduced Motion turns off.
watch(videoEl, (el) => {
  if (el) void armVideo();
});

watch(showPictures, (shown) => {
  if (shown) return refreshPictures();
  for (const [id, url] of thumbs) {
    URL.revokeObjectURL(url);
    thumbs.delete(id);
  }
});

// Only a new question moves the focus. The same question arrives again every second.
watch(
  () => ask.value?.id,
  async (id) => {
    settle.shown(id ?? null);
    await nextTick();
    if (id) return keepButton.value?.focus();
    // The question is gone and so is the button that had the keyboard: hand it back to the lit card.
    if (chosenId.value !== null && (!document.activeElement || document.activeElement === document.body)) {
      document.querySelector<HTMLElement>(`[data-window="${chosenId.value}"] .wc-picture`)?.focus({ preventScroll: true });
    }
  },
);

onMounted(async () => {
  reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  onReducedChange();
  reducedQuery.addEventListener("change", onReducedChange);
  await poll();
  // Left the tab while the first answer was on its way: start nothing.
  if (gone) return;
  refreshPictures();
  pollTimer = window.setInterval(pollTimed, 1000);
  thumbTimer = window.setInterval(refreshPictures, 1200);
  // Closing or leaving the page turns the microphone off at once, not minutes later.
  window.addEventListener("pagehide", micOffNow);
});

onBeforeUnmount(() => {
  gone = true;
  // Leaving this tab for another Mission OS tab is leaving the screen: stop listening now.
  micOffNow();
  window.removeEventListener("pagehide", micOffNow);
  floatWindow?.close();
  reducedQuery?.removeEventListener("change", onReducedChange);
  videoEl.value?.pause();
  window.clearInterval(pollTimer);
  window.clearInterval(thumbTimer);
  for (const map of [thumbs, icons]) for (const url of map.values()) URL.revokeObjectURL(url);
});
</script>

<template>
  <section class="wc" aria-label="Your windows">
    <p v-if="blocked" class="wc-block" role="alert">{{ blocked }}</p>

    <template v-else-if="state">
      <p v-if="state.demo" class="wc-note">
        <strong>Practice mode.</strong> These are sample windows. On a Windows PC this screen shows the real ones.
      </p>
      <p v-for="problem in state.problems" :key="problem" class="wc-note is-warn">{{ problem }}</p>
      <p v-if="state.trouble" class="wc-note is-warn" role="alert">{{ state.trouble }}</p>

      <!-- Approved apps. One press brings the app forward, or opens it. -->
      <nav class="wc-apps" aria-label="Your apps">
        <button
          v-for="app in state.apps"
          :key="app.id"
          class="wc-app"
          :class="{ 'is-running': app.running }"
          :disabled="busy"
          :aria-label="`${app.name}. ${app.running ? 'Open now. Bring it forward.' : 'Not open. Open it.'}`"
          @click="pullUp(app)"
        >
          <span class="wc-app-icon">
            <img v-if="appIcon(app)" :src="appIcon(app)" alt="" />
            <span v-else aria-hidden="true">{{ app.name.charAt(0) }}</span>
          </span>
          <span class="wc-app-name">{{ app.name }}</span>
          <span class="wc-app-state">{{ app.running ? "Open" : "Start" }}</span>
        </button>
      </nav>

      <!-- One card per open window. -->
      <div class="wc-stage">
        <button v-if="!showAll && windows.length > 1" class="wc-arrow is-left" aria-label="Previous window" @click="step(-1)">
          ‹
        </button>
        <div
          ref="rail"
          class="wc-rail"
          :class="{ 'is-grid': showAll }"
          @keydown.left.prevent="step(-1, true)"
          @keydown.right.prevent="step(1, true)"
        >
          <p v-if="!windows.length" class="wc-empty">No open windows. Press an app above to start one.</p>
          <article
            v-for="win in windows"
            :key="win.id"
            class="wc-card"
            :class="{ 'is-chosen': win.id === chosenId }"
            :data-window="win.id"
          >
            <header class="wc-strip">
              <span class="wc-strip-icon">
                <img v-if="icons.get(win.id)" :src="icons.get(win.id)" alt="" />
                <span v-else aria-hidden="true">{{ win.label.charAt(0) }}</span>
              </span>
              <span class="wc-strip-text">
                <strong>{{ win.name ?? win.label }}</strong>
                <span v-if="showPictures && win.title !== win.label">{{ win.title }}</span>
              </span>
              <span v-if="win.front" class="wc-tag">In front</span>
              <button class="wc-close" :disabled="busy" :aria-label="`Close ${win.name ?? win.label}`" @click="askClose(win)">
                <span aria-hidden="true">✕</span> Close
              </button>
            </header>
            <button
              class="wc-picture"
              :disabled="busy"
              :aria-label="`Bring ${win.name ?? win.label} forward`"
              @focus="chosenId = win.id"
              @click="switchTo(win)"
            >
              <img v-if="showPictures && thumbs.get(win.id)" :src="thumbs.get(win.id)" alt="" />
              <span v-else class="wc-fallback">
                <img v-if="icons.get(win.id)" :src="icons.get(win.id)" alt="" />
                <span>{{ win.minimized ? "Minimized" : showPictures ? win.label : "Picture hidden" }}</span>
              </span>
              <span class="wc-go">Bring forward</span>
            </button>
          </article>
        </div>
        <button v-if="!showAll && windows.length > 1" class="wc-arrow is-right" aria-label="Next window" @click="step(1)">
          ›
        </button>
      </div>

      <!-- Claudia: say it, type it, or press it. -->
      <div class="wc-claudia">
        <button
          class="wc-mic"
          :class="{ 'is-on': micShown === 'on' }"
          :aria-pressed="micShown === 'on'"
          :disabled="busy && micShown === 'off'"
          @click="toggleMic"
        >
          <span class="wc-orb" aria-hidden="true"></span>
          <span>
            <strong>{{ { unsure: "Check the microphone", wait: "One moment", on: "Claudia is listening", off: "Microphone is off" }[micShown] }}</strong>
            <small>{{ { unsure: "It did not confirm it is off. Press to try again", wait: "The microphone has not answered yet. Press to turn it off", on: "Press to turn the microphone off", off: "Press to turn it on" }[micShown] }}</small>
          </span>
        </button>
        <button v-if="canFloat && !floating" class="wc-float" @click="openFloat">
          Float the ON AIR sign over other apps
        </button>
        <p v-else-if="floating" class="wc-float-note">The ON AIR sign is floating. Press it to mute. Closing it turns the microphone off.</p>
        <p v-else class="wc-float-note">This browser can't float the ON AIR sign. Chrome and Edge can.</p>

        <div class="wc-talk">
          <p class="wc-reply" :class="{ 'is-bad': reply && !reply.ok }" role="status" aria-live="polite">
            <template v-if="reply">
              <span v-if="reply.said" class="wc-said">You: “{{ reply.said }}”</span>
              <strong>Claudia: {{ reply.text }}</strong>
            </template>
            <template v-else>
              <strong>Claudia: Say my name, then what to pull up.</strong>
            </template>
          </p>
          <div v-if="choices.length" class="wc-choices">
            <button v-for="choice in choices" :key="`${choice.type}${choice.id}`" class="wc-chip" :disabled="busy" @click="pick(choice)">
              {{ choice.label }}
              <small v-if="showPictures && choice.title && choice.title !== choice.label">{{ choice.title }}</small>
            </button>
          </div>
          <form class="wc-type" @submit.prevent="sendTyped()">
            <label for="wc-typed">Or type it</label>
            <input id="wc-typed" v-model="typed" type="text" maxlength="200" autocomplete="off" placeholder="pull up Notepad" />
            <button type="submit" :disabled="busy || !typed.trim()">Go</button>
          </form>
          <div class="wc-examples">
            <span>Try:</span>
            <button v-for="line in examples" :key="line" class="wc-chip" :disabled="busy" @click="sendTyped(line)">
              “{{ line }}”
            </button>
          </div>
        </div>

        <!-- Claudia's window: fills the space right of the talk card; 16:9 under it on a phone. -->
        <div class="wc-window">
          <video
            v-if="showWindowVideo"
            ref="videoEl"
            class="wc-window-media"
            :src="CLAUDIA_VIDEO"
            muted
            loop
            autoplay
            playsinline
            preload="auto"
            disablepictureinpicture
            tabindex="-1"
            aria-hidden="true"
            @error="videoFailed = true"
          ></video>
          <img
            v-else-if="!stillFailed"
            class="wc-window-media"
            :src="CLAUDIA_STILL"
            alt="Claudia"
            @error="stillFailed = true"
          />
          <span v-else class="wc-window-plain">Claudia</span>
        </div>
      </div>

      <footer class="wc-bar">
        <button :aria-pressed="showAll" @click="showAll = !showAll">{{ showAll ? "One at a time" : "Show all windows" }}</button>
        <button :aria-pressed="!showPictures" :disabled="appState.redact" @click="wantPictures = !wantPictures">
          {{ appState.redact ? "Stream-Safe is on: pictures and titles hidden" : showPictures ? "Hide pictures" : "Show pictures" }}
        </button>
        <span>Opening and switching happen at once. Closing always asks first.</span>
      </footer>

      <!-- Closing asks first, and only a press here answers. -->
      <div v-if="ask" class="wc-veil">
        <div class="wc-ask" role="alertdialog" aria-modal="true" aria-labelledby="wc-ask-title" @keydown.esc.prevent="answer(false)" @keydown.tab.prevent="askTab">
          <h2 id="wc-ask-title">Close {{ ask.label }}?</h2>
          <p v-if="showPictures && ask.title && ask.title !== ask.label" class="wc-ask-which">{{ ask.title }}</p>
          <p>The app may still ask about unsaved work.</p>
          <div class="wc-ask-buttons">
            <button ref="keepButton" class="is-keep" @click="answer(false)">No, keep it open</button>
            <button ref="closeButton" class="is-close" @click="answer(true)">Yes, close it</button>
          </div>
        </div>
      </div>
    </template>

    <p v-else class="wc-note">Looking for your windows…</p>
  </section>
</template>

<style scoped>
.wc {
  --card-w: min(66vw, 860px);
  --glow: 0 0 0 3px #fff, 0 0 34px 4px rgba(255, 196, 77, 0.55);
  font-size: 20px;
  line-height: 1.4;
  color: var(--text);
}

.wc button {
  font: inherit;
  color: inherit;
  cursor: pointer;
}

.wc button:disabled {
  cursor: progress;
}

.wc button:focus-visible,
.wc input:focus-visible {
  outline: 3px solid #fff;
  outline-offset: 3px;
}

.wc-note,
.wc-block {
  margin: 0 0 14px;
  padding: 14px 18px;
  border: 2px solid var(--line-strong);
  border-radius: var(--radius);
  background: var(--panel);
}

.wc-note.is-warn,
.wc-block {
  border-color: var(--warn);
}

.wc-block {
  font-size: 26px;
  font-weight: 700;
}

/* ---- apps row ---- */
.wc-apps {
  display: flex;
  gap: 14px;
  overflow-x: auto;
  padding: 6px 4px 14px;
}

.wc-app {
  flex: 0 0 auto;
  width: 132px;
  display: grid;
  justify-items: center;
  gap: 6px;
  padding: 12px 8px 10px;
  border: 2px solid var(--line-strong);
  border-radius: 18px;
  background: var(--panel-raised);
  transition: border-color 0.2s, box-shadow 0.2s;
}

.wc-app:hover:not(:disabled) {
  border-color: #fff;
}

.wc-app.is-running {
  border-color: var(--warn);
}

.wc-app-icon,
.wc-strip-icon {
  display: grid;
  place-items: center;
  border-radius: 14px;
  background: var(--carbon-0);
  font-weight: 800;
  color: var(--warn);
  overflow: hidden;
}

.wc-app-icon {
  width: 68px;
  height: 68px;
  font-size: 38px;
}

.wc-app-icon img,
.wc-strip-icon img {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.wc-app-name {
  font-size: 18px;
  font-weight: 700;
  text-align: center;
  line-height: 1.15;
  min-height: 2.3em;
  display: grid;
  align-items: center;
}

.wc-app-state {
  font-size: 15px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  color: var(--text-dim);
}

.wc-app.is-running .wc-app-state {
  color: var(--warn);
}

/* ---- cards ---- */
.wc-stage {
  position: relative;
  margin: 4px -16px 0;
}

.wc-rail {
  display: flex;
  gap: 30px;
  overflow-x: auto;
  scroll-snap-type: x mandatory;
  padding: 30px calc(50% - var(--card-w) / 2) 34px;
  scrollbar-width: none;
}

.wc-rail.is-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
  gap: 22px;
  padding: 24px 16px;
  overflow: visible;
}

.wc-empty {
  flex: 1;
  text-align: center;
  font-size: 26px;
  padding: 60px 0;
}

.wc-card {
  flex: 0 0 var(--card-w);
  scroll-snap-align: center;
  border-radius: 22px;
  background: var(--panel-raised);
  border: 2px solid var(--line-strong);
  overflow: hidden;
  opacity: 0.5;
  transform: scale(0.9);
  transition: transform 0.3s ease, opacity 0.3s ease, box-shadow 0.3s ease;
}

.wc-rail.is-grid .wc-card {
  opacity: 1;
  transform: none;
}

.wc-card.is-chosen {
  opacity: 1;
  transform: none;
  border-color: #fff;
  box-shadow: var(--glow);
}

.wc-strip {
  display: flex;
  align-items: center;
  gap: 14px;
  padding: 12px 14px;
  background: var(--carbon-2);
}

.wc-strip-icon {
  flex: 0 0 46px;
  height: 46px;
  font-size: 26px;
}

.wc-strip-text {
  flex: 1;
  min-width: 0;
  display: grid;
}

.wc-strip-text strong {
  font-size: 24px;
  line-height: 1.15;
}

.wc-strip-text span {
  font-size: 16px;
  color: var(--text-soft);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.wc-tag {
  flex: 0 0 auto;
  padding: 4px 12px;
  border-radius: 999px;
  border: 2px solid var(--warn);
  color: var(--warn);
  font-size: 15px;
  font-weight: 700;
  text-transform: uppercase;
}

.wc-close {
  flex: 0 0 auto;
  min-height: 46px;
  padding: 6px 16px;
  border-radius: 12px;
  border: 2px solid var(--line-strong);
  background: var(--carbon-0);
  font-weight: 700;
}

.wc-close:hover:not(:disabled) {
  border-color: var(--fail);
  color: var(--fail);
}

.wc-picture {
  position: relative;
  display: block;
  width: 100%;
  aspect-ratio: 16 / 10;
  padding: 0;
  border: 0;
  background: #000;
}

.wc-picture > img {
  width: 100%;
  height: 100%;
  object-fit: contain;
  display: block;
}

.wc-fallback {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 14px;
  font-size: 28px;
  font-weight: 700;
  color: var(--text-soft);
  background: var(--carbon-1);
}

.wc-fallback img {
  width: 112px;
  height: 112px;
  object-fit: contain;
}

.wc-go {
  position: absolute;
  left: 50%;
  bottom: 18px;
  transform: translateX(-50%);
  padding: 10px 26px;
  border-radius: 999px;
  background: var(--warn);
  color: #0b0c0e;
  font-size: 22px;
  font-weight: 800;
  white-space: nowrap;
  opacity: 0;
  transition: opacity 0.2s;
}

.wc-card.is-chosen .wc-go,
.wc-picture:hover .wc-go,
.wc-picture:focus-visible .wc-go {
  opacity: 1;
}

.wc-arrow {
  position: absolute;
  top: 50%;
  z-index: 2;
  width: 64px;
  height: 96px;
  margin-top: -48px;
  border-radius: 16px;
  border: 2px solid var(--line-strong);
  background: rgba(8, 9, 10, 0.86);
  font-size: 52px;
  line-height: 1;
}

.wc-arrow:hover {
  border-color: #fff;
}

.wc-arrow.is-left {
  left: 18px;
}

.wc-arrow.is-right {
  right: 18px;
}

/* ---- Claudia ---- */
.wc-claudia {
  display: grid;
  grid-template-columns: minmax(280px, 360px) 1fr;
  gap: 18px;
  align-items: stretch;
}

.wc-mic {
  display: flex;
  align-items: center;
  gap: 18px;
  padding: 18px 20px;
  border-radius: 22px;
  border: 2px solid var(--line-strong);
  background: var(--panel-raised);
  text-align: left;
}

.wc-float {
  padding: 14px 18px;
  border-radius: 16px;
  border: 2px solid var(--line-strong);
  background: var(--panel-raised);
  font-size: 19px;
  font-weight: 600;
  text-align: left;
}

.wc-float-note {
  margin: 0;
  font-size: 17px;
  color: var(--text-soft);
}

.wc-mic strong {
  display: block;
  font-size: 24px;
  line-height: 1.2;
}

.wc-mic small {
  font-size: 17px;
  color: var(--text-soft);
}

.wc-mic.is-on {
  border-color: #fff;
  box-shadow: var(--glow);
}

.wc-orb {
  flex: 0 0 64px;
  height: 64px;
  border-radius: 50%;
  border: 5px solid var(--text-dim);
  background: var(--carbon-0);
}

.wc-mic.is-on .wc-orb {
  border-color: var(--warn);
  background: radial-gradient(circle, var(--warn) 0 34%, var(--carbon-0) 38%);
  animation: wc-listen 1.6s ease-in-out infinite;
}

@keyframes wc-listen {
  50% {
    box-shadow: 0 0 0 12px rgba(255, 196, 77, 0.22);
  }
}

:global(html[data-motion="off"]) .wc-orb,
:global(html[data-motion="off"]) .wc-card {
  animation: none !important;
  transition: none !important;
}

.wc-talk {
  display: grid;
  gap: 12px;
  padding: 18px 20px;
  border-radius: 22px;
  border: 2px solid var(--line-strong);
  background: var(--panel);
}

/* ---- Claudia's window ---- */
.wc-window {
  position: relative;
  display: grid;
  place-items: center;
  min-width: 0;
  min-height: 0;
  overflow: hidden;
  border-radius: 22px;
  border: 2px solid var(--line-strong);
  background: var(--panel);
}

.wc-window-media {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.wc-window-plain {
  padding: 18px;
  font-size: clamp(56px, 8vw, 132px);
  font-weight: 800;
  line-height: 1;
  letter-spacing: 0.02em;
  color: var(--text);
  text-align: center;
}

.wc-reply {
  margin: 0;
  display: grid;
  gap: 4px;
}

.wc-reply strong {
  font-size: 26px;
  line-height: 1.25;
}

.wc-reply.is-bad strong {
  color: var(--warn);
}

.wc-said {
  font-size: 18px;
  color: var(--text-soft);
}

.wc-type {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.wc-type label {
  font-weight: 700;
}

.wc-type input {
  flex: 1 1 220px;
  min-height: 52px;
  padding: 8px 16px;
  border-radius: 12px;
  border: 2px solid var(--line-strong);
  background: var(--carbon-0);
  color: var(--text);
  font: inherit;
}

.wc-type button {
  min-height: 52px;
  padding: 8px 28px;
  border-radius: 12px;
  border: 0;
  background: var(--warn);
  color: #0b0c0e !important;
  font-weight: 800;
}

.wc-type button:disabled {
  background: var(--line-strong);
  color: var(--text-soft) !important;
}

.wc-examples,
.wc-choices {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  font-size: 17px;
  color: var(--text-soft);
}

.wc-chip {
  min-height: 44px;
  padding: 6px 16px;
  border-radius: 999px;
  border: 2px solid var(--line-strong);
  background: var(--carbon-0);
  font-size: 17px;
}

.wc-chip small {
  display: block;
  font-size: 15px;
  color: #d5d9e0;
  max-width: 28ch;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.wc-ask-which {
  font-size: 20px;
  font-weight: 700;
  overflow-wrap: anywhere;
}

.wc-chip:hover:not(:disabled) {
  border-color: #fff;
}

/* ---- bottom bar ---- */
.wc-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 18px;
  padding: 10px 14px;
  border-radius: 16px;
  border: 1px solid var(--line);
  background: rgba(18, 19, 23, 0.9);
  font-size: 17px;
  color: var(--text-soft);
}

.wc-bar button {
  min-height: 46px;
  padding: 6px 18px;
  border-radius: 12px;
  border: 2px solid var(--line-strong);
  background: var(--carbon-0);
  color: var(--text);
  font-weight: 700;
}

.wc-bar button:hover {
  border-color: #fff;
}

/* ---- the close question ---- */
.wc-veil {
  position: fixed;
  inset: 0;
  z-index: 50;
  display: grid;
  place-items: center;
  padding: 20px;
  background: rgba(0, 0, 0, 0.78);
}

.wc-ask {
  width: min(620px, 100%);
  padding: 30px;
  border-radius: 24px;
  border: 3px solid #fff;
  background: var(--panel-raised);
  box-shadow: 0 0 44px 6px rgba(255, 196, 77, 0.45);
}

.wc-ask h2 {
  font-size: 38px;
  margin: 0 0 8px;
}

.wc-ask p {
  margin: 0 0 24px;
  font-size: 22px;
  color: var(--text-soft);
}

.wc-ask-buttons {
  display: grid;
  gap: 14px;
}

.wc-ask-buttons button {
  min-height: 72px;
  border-radius: 16px;
  font-size: 26px;
  font-weight: 800;
  border: 3px solid var(--line-strong);
  background: var(--carbon-0);
}

.wc-ask-buttons .is-keep {
  background: var(--warn);
  border-color: var(--warn);
  color: #0b0c0e;
}

.wc-ask-buttons .is-close:hover {
  border-color: var(--fail);
  color: var(--fail);
}

@media (max-width: 820px) {
  .wc {
    --card-w: 86vw;
  }
  .wc-claudia {
    grid-template-columns: 1fr;
  }
  .wc-window {
    aspect-ratio: 16 / 9;
  }
  .wc-arrow {
    display: none;
  }
  .wc-tag {
    display: none;
  }
  .wc-strip-text strong {
    font-size: 21px;
  }
}
</style>
