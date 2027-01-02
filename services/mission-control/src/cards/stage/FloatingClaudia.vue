<script setup lang="ts">
/**
 * Floating Claudia: one figure with three looks. Only the active look is loaded
 * and drawn. She reads speech.getMouth() on the real clock, can be dragged or
 * moved with the arrow keys, stays inside the window, and never rests on the
 * Approve card. Without WebGL2 she falls back to a still picture.
 */
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from "vue";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { ClaudiaFace, SpeechEvent, SpeechMood } from "./types.ts";
import { LOOK_LABELS, type LookId } from "./looks/params.ts";
import { loadLook } from "./looks/index.ts";
import type { LookFrame, LookHandle, MouthState } from "./looks/look.ts";
import { quality, reportFps } from "./quality.ts";

export interface RectBox {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

const props = withDefaults(
  defineProps<{
    look?: LookId;
    speech?: SpeechEvent | null;
    mood?: SpeechMood;
    face?: ClaudiaFace | null;
    signText?: string;
    motion?: boolean;
    paused?: boolean;
    muted?: boolean;
    hidden?: boolean;
    stream?: boolean;
    bare?: boolean;
    interactive?: boolean;
    docked?: boolean;
    lookAt?: { x: number; y: number } | null;
    avoidRect?: RectBox | null;
  }>(),
  {
    look: "realistic",
    speech: null,
    mood: "work",
    face: null,
    signText: "HI!",
    motion: true,
    paused: false,
    muted: false,
    hidden: false,
    stream: false,
    bare: false,
    interactive: true,
    docked: false,
    lookAt: null,
    avoidRect: null,
  },
);

const emit = defineEmits<{
  fps: [fps: number];
}>();

const figEl = ref<HTMLElement | null>(null);
const hostEl = ref<HTMLElement | null>(null);
const dragEl = ref<HTMLElement | null>(null);
const webgl2 = ref(true);
const stillOk = ref(true);
const lookError = ref(false);
const bubbleOn = ref(false);
const bubbleText = ref("");
const bubbleDismissed = ref(false);
const moveWords = ref("");

const pos = reactive({ x: 0, y: 0, placed: false, moved: false, dragging: false });
const size = reactive({ w: 340, h: 470 });

const stillSrc = computed(() => `/claudia/looks/${props.look}.jpg`);
const lookLabel = computed(() => LOOK_LABELS[props.look]);
const ariaLabel = computed(() =>
  props.stream || props.docked
    ? `Claudia, ${lookLabel.value} look`
    : `Claudia, ${lookLabel.value} look. Drag her or use the arrow keys to move her inside the window.`,
);

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let look: LookHandle | null = null;
let lookToken = 0;
let disposed = false;
let raf = 0;
let visible = true;
let pageVisible = true;
let fpsFrames = 0;
let fpsStart = 0;
let startedAt = 0;
let pixelsPerUnit = 100;
let focusDist = 4;
let resizeObserver: ResizeObserver | null = null;
let intersectionObserver: IntersectionObserver | null = null;
let bubbleTimer = 0;
let envTexture: THREE.Texture | null = null;
let moveTimer = 0;

const FOV = 26;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function detectWebGL2(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

// ---------- layout, drag, avoid ----------
function measure(): void {
  const el = figEl.value;
  if (!el) return;
  size.w = el.offsetWidth || size.w;
  size.h = el.offsetHeight || size.h;
}

function restSpot(): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = size.w;
  const h = size.h;
  if (vw >= 1280) {
    return { x: vw - w - 28, y: clamp(vh * 0.5 - h * 0.58, 84, Math.max(84, vh - h - 196)) };
  }
  const dock = vw <= 760 ? 122 : 150;
  const bottomMenu = vw <= 760 ? 68 : 0;
  return { x: vw - w - 10, y: vh - h - dock - bottomMenu - 8 };
}

function clampSpot(x: number, y: number): { x: number; y: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return {
    x: clamp(x, 8, Math.max(8, vw - size.w - 8)),
    y: clamp(y, 8, Math.max(8, vh - size.h - 8)),
  };
}

function hitsAvoid(x: number, y: number, rect: RectBox): boolean {
  const m = 10;
  return x < rect.right + m && x + size.w > rect.left - m && y < rect.bottom + m && y + size.h > rect.top - m;
}

/** Keep her entirely off the Approve card (or any other protected box). */
function resolveAvoid(x: number, y: number): { x: number; y: number } {
  const rect = props.avoidRect;
  let p = clampSpot(x, y);
  if (!rect || !props.interactive) return p;
  if (!hitsAvoid(p.x, p.y, rect)) return p;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const candidates: Array<{ x: number; y: number }> = [
    { x: rect.left - size.w - 16, y: p.y },
    { x: rect.right + 16, y: p.y },
    { x: p.x, y: rect.bottom + 14 },
    { x: p.x, y: rect.top - size.h - 14 },
    { x: 8, y: vh - size.h - 8 },
    { x: vw - size.w - 8, y: 80 },
  ];
  for (const c of candidates) {
    const q = clampSpot(c.x, c.y);
    if (!hitsAvoid(q.x, q.y, rect)) return q;
  }
  return p;
}

function placeRest(): void {
  measure();
  if (props.stream || props.docked) return;
  const spot = resolveAvoid(restSpot().x, restSpot().y);
  pos.x = spot.x;
  pos.y = spot.y;
  pos.placed = true;
  pos.moved = false;
}

function onResizeWindow(): void {
  measure();
  if (props.stream || props.docked) return;
  if (!pos.moved) {
    const spot = resolveAvoid(restSpot().x, restSpot().y);
    pos.x = spot.x;
    pos.y = spot.y;
  } else {
    const spot = resolveAvoid(pos.x, pos.y);
    pos.x = spot.x;
    pos.y = spot.y;
  }
}

const dragState = { id: -1, startX: 0, startY: 0, baseX: 0, baseY: 0, moved: 0 };

function onDragDown(event: PointerEvent): void {
  if (!props.interactive || props.docked) return;
  if (event.pointerType === "mouse" && event.button !== 0) return;
  const el = dragEl.value;
  if (!el) return;
  el.focus({ preventScroll: true });
  el.setPointerCapture?.(event.pointerId);
  dragState.id = event.pointerId;
  dragState.startX = event.clientX;
  dragState.startY = event.clientY;
  dragState.baseX = pos.x;
  dragState.baseY = pos.y;
  dragState.moved = 0;
  pos.dragging = true;
  event.preventDefault();
}

function onDragMove(event: PointerEvent): void {
  if (dragState.id !== event.pointerId) return;
  const dx = event.clientX - dragState.startX;
  const dy = event.clientY - dragState.startY;
  dragState.moved = Math.max(dragState.moved, Math.abs(dx) + Math.abs(dy));
  const spot = resolveAvoid(dragState.baseX + dx, dragState.baseY + dy);
  pos.x = spot.x;
  pos.y = spot.y;
  if (dragState.moved > 4) pos.moved = true;
}

function onDragUp(event: PointerEvent): void {
  if (dragState.id !== event.pointerId) return;
  dragState.id = -1;
  pos.dragging = false;
  const spot = resolveAvoid(pos.x, pos.y);
  pos.x = spot.x;
  pos.y = spot.y;
  if (dragState.moved > 4) {
    pos.moved = true;
    announceMove();
  }
}

function onDragKey(event: KeyboardEvent): void {
  if (!props.interactive || props.docked) return;
  const step = event.shiftKey ? 72 : 24;
  let dx = 0;
  let dy = 0;
  if (event.key === "ArrowLeft") dx = -step;
  else if (event.key === "ArrowRight") dx = step;
  else if (event.key === "ArrowUp") dy = -step;
  else if (event.key === "ArrowDown") dy = step;
  else if (event.key === "Escape") {
    placeRest();
    announceMove();
    event.preventDefault();
    return;
  } else return;
  const spot = resolveAvoid(pos.x + dx, pos.y + dy);
  pos.x = spot.x;
  pos.y = spot.y;
  pos.moved = true;
  announceMove();
  event.preventDefault();
}

function announceMove(): void {
  moveWords.value = `Claudia moved to ${Math.round(pos.x)} across and ${Math.round(pos.y)} down.`;
  window.clearTimeout(moveTimer);
  moveTimer = window.setTimeout(() => {
    moveWords.value = "";
  }, 2500);
}

function resetSpot(): void {
  placeRest();
  announceMove();
}

function getCenter(): { x: number; y: number } {
  if (props.docked && figEl.value) {
    const r = figEl.value.getBoundingClientRect();
    return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
  }
  return { x: pos.x + size.w / 2, y: pos.y + size.h / 2 };
}

// ---------- speech bubble ----------
function clearBubbleTimer(): void {
  window.clearTimeout(bubbleTimer);
  bubbleTimer = 0;
}

function scheduleBubbleHide(ms: number): void {
  clearBubbleTimer();
  bubbleTimer = window.setTimeout(() => {
    bubbleOn.value = false;
  }, ms);
}

function syncBubble(): void {
  const s = props.speech;
  if (props.stream || props.muted || !s || !s.caption) {
    clearBubbleTimer();
    bubbleOn.value = false;
    if (s && s.caption && props.muted) bubbleText.value = "";
    return;
  }
  bubbleText.value = s.caption;
  if (s.state === "speaking" || s.state === "thinking") {
    clearBubbleTimer();
    bubbleOn.value = true;
    bubbleDismissed.value = false;
  } else {
    // speech stopped: keep the last line up for a few seconds, then fade it
    scheduleBubbleHide(3200);
  }
}

// ---------- three.js ----------
function resize(): void {
  const host = hostEl.value;
  if (!host || !renderer || !camera) return;
  const w = Math.max(1, host.clientWidth);
  const h = Math.max(1, host.clientHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.claudiaDpr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (look) {
    frameLook(look);
    updateLoop();
  }
}

function frameLook(handle: LookHandle): void {
  if (!camera) return;
  const host = hostEl.value;
  const w = Math.max(1, host?.clientWidth ?? 1);
  const h = Math.max(1, host?.clientHeight ?? 1);
  const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
  const aspect = w / h;
  const f = handle.focus;
  const distH = f.height / 2 / tan;
  const distW = f.width / 2 / (tan * aspect);
  const dist = Math.max(distH, distW) * 1.07;
  focusDist = dist;
  pixelsPerUnit = h / (2 * tan * dist);
  camera.position.set(f.center.x, f.center.y + 0.015, dist);
  camera.lookAt(f.center.x, f.center.y, 0);
}

async function startLook(kind: LookId): Promise<void> {
  const token = ++lookToken;
  if (!scene) return;
  if (look) {
    scene.remove(look.object);
    look.dispose();
    look = null;
  }
  figEl.value?.setAttribute("data-look-loaded", "");
  let handle: LookHandle;
  try {
    handle = await loadLook(kind);
  } catch (error) {
    console.error("Claudia look failed to load", error);
    if (token === lookToken && !disposed) lookError.value = true;
    return;
  }
  if (disposed || token !== lookToken || !scene) {
    handle.dispose();
    return;
  }
  lookError.value = false;
  look = handle;
  scene.add(handle.object);
  if (renderer) {
    renderer.toneMapping = handle.toneMapping ?? THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = handle.toneMappingExposure ?? 1.08;
    renderer.shadowMap.enabled = Boolean(handle.shadows);
    if (handle.shadows) renderer.shadowMap.type = THREE.PCFShadowMap;
  }
  scene.environmentIntensity = handle.environmentIntensity ?? 0.55;
  startedAt = performance.now();
  frameLook(handle);
  figEl.value?.setAttribute("data-look-loaded", kind);
  updateLoop();
}

function active(): boolean {
  return !disposed && Boolean(renderer) && Boolean(look) && visible && pageVisible && !props.paused && !props.hidden;
}

function startLoop(): void {
  if (raf || !active() || !props.motion) return;
  fpsStart = performance.now();
  fpsFrames = 0;
  raf = requestAnimationFrame(frame);
}

function stopLoop(): void {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

function drawFrame(now: number): void {
  if (!renderer || !scene || !camera || !look) return;
  const nowMs = performance.now();
  const s = props.speech;
  let mouth: MouthState = { shape: "rest", weight: 0 };
  let face: ClaudiaFace = props.face ?? "calm";
  let speaking = false;
  if (s && !props.muted) {
    face = props.face ?? (s.state === "stopped" ? "tired" : s.face);
    if (s.state === "speaking") {
      speaking = true;
      // Pause motion holds one clean frame, so the mouth rests too.
      if (props.motion) {
        try {
          const m = s.getMouth(nowMs);
          if (m && typeof m.shape === "string") {
            mouth = { shape: m.shape, weight: clamp(Number(m.weight) || 0, 0, 1) };
          }
        } catch {
          mouth = { shape: "rest", weight: 0 };
        }
      }
    }
  } else if (props.face) {
    face = props.face;
  }
  const frameData: LookFrame = {
    time: (nowMs - startedAt) / 1000,
    mouth,
    face,
    mood: props.mood,
    speaking,
    motion: props.motion,
    lookAt: props.lookAt,
    signText: props.signText,
    pixelsPerUnit,
    focusDist,
  };
  look.update(frameData);
  renderer.render(scene, camera);
  void now;
}

function renderStill(): void {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
  if (!active()) return;
  drawFrame(performance.now());
}

function updateLoop(): void {
  if (!active()) {
    stopLoop();
    return;
  }
  if (props.motion) startLoop();
  else renderStill();
}

function frame(now: number): void {
  raf = 0;
  if (!active()) return;
  drawFrame(now);
  if (!props.motion) return;
  fpsFrames += 1;
  const elapsed = now - fpsStart;
  if (elapsed >= 1000) {
    const fps = Math.round((fpsFrames * 1000) / elapsed);
    figEl.value?.setAttribute("data-fps", String(fps));
    emit("fps", fps);
    reportFps("claudia", fps);
    fpsFrames = 0;
    fpsStart = now;
  }
  raf = requestAnimationFrame(frame);
}

function onVisibility(): void {
  pageVisible = document.visibilityState !== "hidden";
  updateLoop();
}

watch(
  () => props.look,
  (kind) => {
    clearBubbleTimer();
    bubbleOn.value = false;
    stillOk.value = true;
    lookError.value = false;
    if (webgl2.value) void startLook(kind);
    // bring the speech bubble straight back for the new look
    syncBubble();
  },
);

watch(
  () => [props.speech, props.speech?.caption, props.speech?.state, props.muted, props.stream],
  () => {
    syncBubble();
    updateLoop();
  },
);

watch(
  () => [props.face, props.lookAt, props.signText, props.mood],
  () => updateLoop(),
);

watch(
  () => props.muted,
  (muted) => {
    if (muted) bubbleOn.value = false;
    updateLoop();
  },
);

watch(
  () => props.avoidRect,
  () => {
    if (props.stream || props.docked || !pos.placed) return;
    const spot = resolveAvoid(pos.x, pos.y);
    pos.x = spot.x;
    pos.y = spot.y;
  },
);

watch(
  () => [props.paused, props.hidden, props.motion],
  () => {
    updateLoop();
  },
);

watch(
  () => quality.claudiaDpr,
  () => resize(),
);

onMounted(async () => {
  pageVisible = document.visibilityState !== "hidden";
  measure();
  placeRest();
  syncBubble();
  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("resize", onResizeWindow);
  window.addEventListener("pointermove", onDragMove);
  window.addEventListener("pointerup", onDragUp);
  window.addEventListener("pointercancel", onDragUp);

  webgl2.value = detectWebGL2();
  if (!webgl2.value) return;
  const host = hostEl.value;
  if (!host) return;
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: "high-performance" });
  } catch {
    webgl2.value = false;
    renderer = null;
    return;
  }
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.domElement.className = "claudia-canvas";
  host.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envTexture = pmrem.fromScene(room, 0.04).texture;
    scene.environment = envTexture;
    scene.environmentIntensity = 0.55;
    room.dispose();
    pmrem.dispose();
  } catch {
    // reflections are a bonus
  }
  const hemi = new THREE.HemisphereLight(0xdbe6ff, 0x2a2350, 0.32);
  scene.add(hemi);

  if (typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(() => {
      measure();
      resize();
      if (!pos.moved) onResizeWindow();
    });
    if (host) resizeObserver.observe(host);
    if (figEl.value) resizeObserver.observe(figEl.value);
  }
  if (figEl.value && typeof IntersectionObserver !== "undefined") {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        updateLoop();
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(figEl.value);
  }
  resize();
  await startLook(props.look);
  updateLoop();
});

onBeforeUnmount(() => {
  disposed = true;
  lookToken += 1;
  stopLoop();
  clearBubbleTimer();
  window.clearTimeout(moveTimer);
  document.removeEventListener("visibilitychange", onVisibility);
  window.removeEventListener("resize", onResizeWindow);
  window.removeEventListener("pointermove", onDragMove);
  window.removeEventListener("pointerup", onDragUp);
  window.removeEventListener("pointercancel", onDragUp);
  resizeObserver?.disconnect();
  intersectionObserver?.disconnect();
  if (look) {
    look.dispose();
    look = null;
  }
  envTexture?.dispose();
  envTexture = null;
  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
    renderer = null;
  }
  scene = null;
  camera = null;
});

defineExpose({ getCenter, resetSpot, element: figEl });
</script>

<template>
  <div
    ref="figEl"
    class="claudia"
    :class="{
      'is-fixed': interactive && !docked,
      'is-docked': docked,
      'is-stream': stream,
      'is-bare': bare,
      'is-hidden': hidden,
      'is-muted': muted,
      'is-dragging': pos.dragging,
    }"
    :style="interactive && !docked ? { transform: `translate3d(${pos.x}px, ${pos.y}px, 0)` } : undefined"
    :data-look="look"
    :data-x="Math.round(pos.x)"
    :data-y="Math.round(pos.y)"
    :data-look-error="lookError ? 'true' : 'false'"
  >
    <div
      v-if="!stream && interactive && !docked"
      class="claudia-bubble"
      :class="{ 'is-shown': bubbleOn && !muted }"
      :aria-hidden="!(bubbleOn && !muted)"
    >
      <span class="claudia-bubble-tail" aria-hidden="true"></span>
      <p>{{ bubbleText }}</p>
    </div>

    <div
      ref="dragEl"
      class="claudia-figure"
      :class="{ 'is-drag': interactive && !docked }"
      :tabindex="interactive && !docked ? 0 : -1"
      :role="interactive && !docked ? 'group' : 'img'"
      :aria-label="ariaLabel"
      @pointerdown="onDragDown"
      @keydown="onDragKey"
    >
      <div ref="hostEl" class="claudia-host" aria-hidden="true"></div>
      <img
        v-if="(!webgl2 || lookError) && stillOk"
        class="claudia-still"
        :src="stillSrc"
        :alt="`Claudia, ${lookLabel} look`"
        draggable="false"
        @error="stillOk = false"
      />
      <span v-if="(!webgl2 || lookError) && !stillOk" class="claudia-plain">Claudia · {{ lookLabel }}</span>
    </div>

    <p v-if="interactive && !docked" class="sr-only" aria-live="polite">{{ moveWords }}</p>
  </div>
</template>

<style scoped>
.claudia {
  z-index: 40;
  display: flex;
  flex-direction: column;
  align-items: center;
  pointer-events: none;
}
.claudia.is-fixed {
  position: fixed;
  left: 0;
  top: 0;
  width: 340px;
  height: 470px;
  will-change: transform;
}
.claudia.is-docked {
  position: relative;
  width: 100%;
  height: 100%;
  z-index: auto;
  pointer-events: none;
}
.claudia.is-docked .claudia-figure {
  pointer-events: none;
  border-radius: 18px;
}
.claudia.is-docked .claudia-still,
.claudia.is-docked .claudia-plain {
  border-radius: 18px;
}
.claudia.is-hidden {
  visibility: hidden;
  pointer-events: none !important;
}
.claudia.is-stream {
  position: relative;
  width: clamp(250px, 46vh, 540px);
  height: clamp(330px, 62vh, 700px);
  flex: 0 0 auto;
  pointer-events: none;
}
.claudia-bubble {
  position: absolute;
  right: 6px;
  bottom: calc(100% + 2px);
  max-width: 340px;
  min-width: 220px;
  padding: 14px 18px 16px;
  border-radius: 20px;
  background: #fbf6ea;
  color: #171a55;
  border: 3px solid #171a55;
  box-shadow: 0 12px 30px rgba(4, 8, 24, 0.5);
  opacity: 0;
  transform: translateY(8px) scale(0.97);
  transition: opacity 420ms ease, transform 420ms ease;
  pointer-events: none;
  z-index: 2;
}
.claudia-bubble.is-shown {
  opacity: 1;
  transform: none;
}
.claudia-bubble p {
  margin: 0;
  color: #171a55;
  font-size: 20px;
  line-height: 1.32;
  font-weight: 600;
}
.claudia-bubble-tail {
  position: absolute;
  right: 46px;
  top: 100%;
  width: 0;
  height: 0;
  border-left: 14px solid transparent;
  border-right: 14px solid transparent;
  border-top: 16px solid #fbf6ea;
  filter: drop-shadow(0 3px 0 #171a55);
}
.claudia-figure {
  position: relative;
  width: 100%;
  height: 100%;
  pointer-events: auto;
  border-radius: 26px;
  outline: none;
}
.claudia-figure.is-drag {
  cursor: grab;
  touch-action: none;
  user-select: none;
}
.claudia.is-dragging .claudia-figure {
  cursor: grabbing;
}
.claudia-figure:focus-visible {
  box-shadow: 0 0 0 4px #f8bcc6, 0 0 0 8px #171a55;
}
.claudia-host {
  position: absolute;
  inset: 0;
}
.claudia-host :deep(.claudia-canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
.claudia-still {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: contain;
  border-radius: 26px;
  background: radial-gradient(circle at 50% 42%, #1a1e5c, #0a0e22 72%);
}
.claudia-plain {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  border-radius: 26px;
  background: #0a0e22;
  color: #fbf6ea;
  font-size: 22px;
  font-weight: 800;
}
.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}
@media (max-width: 1279px) {
  .claudia.is-fixed {
    width: 280px;
    height: 380px;
  }
  .claudia-bubble {
    max-width: 290px;
    min-width: 180px;
  }
  .claudia-bubble p {
    font-size: 18px;
  }
}
@media (max-width: 760px) {
  .claudia.is-fixed {
    width: 188px;
    height: 252px;
  }
  .claudia-bubble {
    max-width: 232px;
    min-width: 0;
    padding: 10px 12px;
    right: 0;
  }
  .claudia-bubble p {
    font-size: 16px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .claudia-bubble {
    transition: none;
  }
}
</style>
