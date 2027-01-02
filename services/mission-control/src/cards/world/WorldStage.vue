<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch, type ComponentPublicInstance } from "vue";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import type { JobEvent } from "../stage/types.ts";
import { clampProgress, pickStands, standOverflow, statusView } from "../stage/rules.ts";
import StatusMark from "../stage/StatusMark.vue";
import { quality, reportFps } from "../stage/quality.ts";
import { PLACE_LIST, type PlaceId, type PlaceInstance } from "./types.ts";
import { canvasTexture, disposeTree } from "./kit.ts";

const props = withDefaults(
  defineProps<{
    jobs?: JobEvent[];
    motion?: boolean;
    paused?: boolean;
    practice?: boolean;
  }>(),
  { jobs: () => [], motion: true, paused: false, practice: false },
);

const emit = defineEmits<{
  keep: [id: string];
  change: [id: string];
  pick: [id: string];
  fps: [fps: number];
}>();

const SLOTS = [
  { x: -3.05, z: 0.2 },
  { x: -1.02, z: -0.5 },
  { x: 1.02, z: -0.5 },
  { x: 3.05, z: 0.2 },
];
const OBJECT_KINDS = ["emblem", "frame", "poster", "glass"] as const;
const PLACE_LOADERS: Record<PlaceId, () => Promise<{ build: () => PlaceInstance }>> = {
  control: () => import("./places/control.ts"),
  deck: () => import("./places/deck.ts"),
  ruins: () => import("./places/ruins.ts"),
  forest: () => import("./places/forest.ts"),
};
const ATMOSPHERE: Record<PlaceId, { bg: number; fog: number; near: number; far: number }> = {
  control: { bg: 0x070b1e, fog: 0x070b1e, near: 16, far: 36 },
  deck: { bg: 0x060a22, fog: 0x0a1238, near: 18, far: 46 },
  ruins: { bg: 0x1a1430, fog: 0x5a3a52, near: 18, far: 48 },
  forest: { bg: 0x05120f, fog: 0x07160f, near: 14, far: 38 },
};

const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
const initialPlace = PLACE_LIST.find((place) => place.id === params.get("place"))?.id ?? "control";

const rootEl = ref<HTMLElement | null>(null);
const hostEl = ref<HTMLElement | null>(null);
const bigBtnEl = ref<HTMLButtonElement | null>(null);
const panelEl = ref<HTMLElement | null>(null);
const mainBtnEl = ref<HTMLButtonElement | null>(null);
const big = ref(params.get("big") === "1");
const placeId = ref<PlaceId>(initialPlace);
const showStill = ref(true);
const webgl2 = ref(true);
const selectedId = ref<string | null>(null);
const fps = ref<number | null>(null);
const placeError = ref("");

const stands = computed(() => pickStands(props.jobs));
const overflow = computed(() => standOverflow(props.jobs));
const selectedJob = computed(() => stands.value.find((job) => job.id === selectedId.value) ?? null);
const mainJob = computed(() => selectedJob.value ?? stands.value[0] ?? null);
const stillSrc = computed(() => PLACE_LIST.find((place) => place.id === placeId.value)?.still ?? PLACE_LIST[0].still);
const placeName = computed(() => PLACE_LIST.find((place) => place.id === placeId.value)?.name ?? "Control room");
const overflowWords = computed(() => (overflow.value === 1 ? "1 more in the Queue" : `${overflow.value} more in the Queue`));

const labelEls: Array<HTMLElement | null> = [];
function setLabelEl(el: Element | ComponentPublicInstance | null, index: number) {
  labelEls[index] = el instanceof HTMLElement ? el : null;
}

// ---------- three.js state ----------
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let stageRoot: THREE.Group | null = null;
let placeRoot: THREE.Group | null = null;
let standsRoot: THREE.Group | null = null;
let keyLight: THREE.DirectionalLight | null = null;
let envTexture: THREE.Texture | null = null;
let place: PlaceInstance | null = null;
let placeSeq = 0;
let glowTexture: THREE.Texture | null = null;

interface StandNode {
  id: string;
  ringMat: THREE.MeshStandardMaterial;
  beamMat: THREE.MeshBasicMaterial;
  beamBase: number;
  glowMat: THREE.MeshBasicMaterial;
  phase: number;
  anchor: THREE.Vector3;
}
let standNodes: StandNode[] = [];

let raf = 0;
let lastTime = 0;
let running = false;
let disposed = false;
let visible = true;
let pageVisible = true;
let labelSizes: Array<{ w: number; h: number }> = [];
let resizeObserver: ResizeObserver | null = null;
let intersectionObserver: IntersectionObserver | null = null;
let fpsFrames = 0;
let fpsStart = 0;

// camera
const OVERVIEW = { yaw: 0, pitch: 0.16, dist: 8.6, tx: 0, ty: 1.15, tz: 0 };
let yaw = OVERVIEW.yaw;
let pitch = OVERVIEW.pitch;
let dist = OVERVIEW.dist;
let yawT = yaw;
let pitchT = pitch;
let distT = dist;
let lookTarget = new THREE.Vector3(OVERVIEW.tx, OVERVIEW.ty, OVERVIEW.tz);
let lookTargetT = lookTarget.clone();
let sway = 0;
let turning = true;
let dragging = false;
let autoDir = 1;

function overviewDist(): number {
  return big.value ? 7.6 : 8.6;
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function detectWebGL2(): boolean {
  try {
    const canvas = document.createElement("canvas");
    return Boolean(canvas.getContext("webgl2"));
  } catch {
    return false;
  }
}

// ---------- canvas textures for objects ----------
function wrapText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, maxWidth: number, lineHeight: number, maxLines: number): void {
  const words = text.split(/\s+/);
  let line = "";
  let row = 0;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, x, y + row * lineHeight);
      row += 1;
      line = word;
      if (row >= maxLines) return;
    } else {
      line = test;
    }
  }
  if (line && row < maxLines) ctx.fillText(line, x, y + row * lineHeight);
}

function pictureMaterial(job: JobEvent): THREE.MeshBasicMaterial {
  const placeholder = canvasTexture(512, 340, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#1C2F9E");
    grad.addColorStop(0.62, "#171A55");
    grad.addColorStop(1, "#0A0E22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    const moon = ctx.createRadialGradient(w * 0.7, h * 0.28, 6, w * 0.7, h * 0.28, 120);
    moon.addColorStop(0, "rgba(251,246,234,0.95)");
    moon.addColorStop(0.28, "rgba(251,246,234,0.45)");
    moon.addColorStop(1, "rgba(251,246,234,0)");
    ctx.fillStyle = moon;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "#FBF6EA";
    ctx.beginPath();
    ctx.arc(w * 0.7, h * 0.28, 30, 0, Math.PI * 2);
    ctx.fill();
    for (let i = 0; i < 9; i += 1) {
      ctx.strokeStyle = `rgba(99,205,196,${0.18 + i * 0.03})`;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(w * 0.08, h * 0.68 + i * 14);
      ctx.bezierCurveTo(w * 0.35, h * 0.64 + i * 14, w * 0.62, h * 0.74 + i * 14, w * 0.92, h * 0.68 + i * 14);
      ctx.stroke();
    }
    ctx.fillStyle = "#FBF6EA";
    ctx.font = "700 26px system-ui, sans-serif";
    wrapText(ctx, job.title, 26, h - 58, w - 52, 30, 2);
  });
  const material = new THREE.MeshBasicMaterial({ map: placeholder });
  const src = job.result && /^(\/|https?:|data:image)/.test(job.result) ? job.result : null;
  if (src) {
    new THREE.TextureLoader().load(
      src,
      (texture) => {
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.anisotropy = 4;
        if (disposed || !material) {
          texture.dispose();
          return;
        }
        material.map = texture;
        material.needsUpdate = true;
        placeholder.dispose();
        poke();
      },
      undefined,
      () => undefined,
    );
  }
  return material;
}

function posterMaterial(job: JobEvent): THREE.MeshBasicMaterial {
  const view = statusView(job.status);
  const texture = canvasTexture(300, 520, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#1C2F9E");
    grad.addColorStop(0.55, "#171A55");
    grad.addColorStop(1, "#0A0E22");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = view.color;
    ctx.globalAlpha = 0.9;
    ctx.fillRect(0, 0, w, 14);
    ctx.fillRect(0, h - 76, w, 6);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "rgba(251,246,234,0.25)";
    ctx.lineWidth = 2;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    ctx.fillStyle = "#FBF6EA";
    ctx.font = "800 30px system-ui, sans-serif";
    wrapText(ctx, job.title, 28, 92, w - 56, 36, 6);
    ctx.fillStyle = view.color;
    ctx.font = "700 24px system-ui, sans-serif";
    wrapText(ctx, view.word, 28, h - 108, w - 56, 28, 2);
    ctx.strokeStyle = "rgba(251,246,234,0.55)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w * 0.76, h * 0.1 + 400, 42, 0, Math.PI * 2);
    ctx.stroke();
  });
  return new THREE.MeshBasicMaterial({ map: texture });
}

function buildObject(index: number, job: JobEvent): THREE.Group {
  const group = new THREE.Group();
  const kind = OBJECT_KINDS[index] ?? "emblem";
  const gold = new THREE.MeshStandardMaterial({ color: 0xe8c27a, metalness: 1, roughness: 0.22, envMapIntensity: 1.3 });
  const goldDark = new THREE.MeshStandardMaterial({ color: 0xb98b45, metalness: 1, roughness: 0.34, envMapIntensity: 1.1 });
  const tan = new THREE.MeshStandardMaterial({ color: 0xdcae7e, metalness: 0.35, roughness: 0.5 });
  if (kind === "emblem") {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.065, 16, 48), gold);
    ring.position.set(0, 0.82, 0.06);
    ring.castShadow = true;
    group.add(ring);
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.3, 0.07, 40), goldDark);
    disc.rotation.x = Math.PI / 2;
    disc.position.set(0, 0.82, 0.03);
    disc.castShadow = true;
    group.add(disc);
    const shape = new THREE.Shape();
    for (let i = 0; i < 10; i += 1) {
      const r = i % 2 === 0 ? 0.19 : 0.08;
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    const star = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.05, bevelEnabled: false }), gold);
    star.position.set(0, 0.82, 0.07);
    star.castShadow = true;
    group.add(star);
    for (const side of [-1, 1]) {
      const ribbon = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.025), tan);
      ribbon.position.set(side * 0.08, 1.38, 0);
      ribbon.rotation.z = side * 0.2;
      group.add(ribbon);
    }
    const pin = new THREE.Mesh(new THREE.TorusGeometry(0.05, 0.018, 8, 20), goldDark);
    pin.position.set(0, 1.58, 0);
    group.add(pin);
  } else if (kind === "frame") {
    const frame = new THREE.Group();
    for (const [w, h, x, y] of [
      [1.08, 0.075, 0, 0.72],
      [1.08, 0.075, 0, -0.72],
      [0.075, 1.44, -0.5, 0],
      [0.075, 1.44, 0.5, 0],
    ] as const) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.085), gold);
      bar.position.set(x, y, 0);
      bar.castShadow = true;
      frame.add(bar);
    }
    const picture = new THREE.Mesh(new THREE.PlaneGeometry(0.93, 1.365), pictureMaterial(job));
    picture.position.set(0, 0, 0.02);
    frame.add(picture);
    frame.position.set(0, 0.82, 0);
    frame.rotation.x = -0.05;
    group.add(frame);
  } else if (kind === "poster") {
    const poster = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 1.18), posterMaterial(job));
    poster.position.set(0, 0.72, 0);
    poster.castShadow = true;
    group.add(poster);
    for (const y of [1.33, 0.11]) {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.78, 12), gold);
      rod.rotation.z = Math.PI / 2;
      rod.position.set(0, y, 0);
      group.add(rod);
    }
    const backing = new THREE.Mesh(new THREE.BoxGeometry(0.7, 1.2, 0.03), goldDark);
    backing.position.set(0, 0.72, -0.025);
    group.add(backing);
  } else {
    const copper = new THREE.MeshStandardMaterial({ color: 0xdcae7e, metalness: 1, roughness: 0.28, envMapIntensity: 1.4 });
    const glass = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      metalness: 0,
      roughness: 0.04,
      transmission: 0.95,
      thickness: 0.35,
      ior: 1.45,
      transparent: true,
      clearcoat: 1,
      envMapIntensity: 1.5,
    });
    const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.19, 0.058, 96, 14), copper);
    knot.position.set(0, 0.48, 0);
    knot.rotation.set(0.5, 0.3, 0.2);
    knot.castShadow = true;
    group.add(knot);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.4, 40, 28), glass);
    ball.position.set(0, 0.48, 0);
    group.add(ball);
    const seat = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.05, 12, 36), goldDark);
    seat.rotation.x = Math.PI / 2;
    seat.position.set(0, 0.08, 0);
    group.add(seat);
    const pedestal = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 0.1, 24), goldDark);
    pedestal.position.set(0, 0.05, 0);
    group.add(pedestal);
  }
  return group;
}

// ---------- stands ----------
function rebuildStands(): void {
  if (!standsRoot || !glowTexture) return;
  for (const child of [...standsRoot.children]) {
    standsRoot.remove(child);
    disposeTree(child);
  }
  standNodes = [];
  const jobs = stands.value;
  jobs.forEach((job, index) => {
    const slot = SLOTS[index] ?? SLOTS[3];
    const view = statusView(job.status);
    const color = new THREE.Color(view.color);
    const stand = new THREE.Group();
    stand.position.set(slot.x, 0, slot.z);
    stand.userData.jobId = job.id;

    const base = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.92, 0.32, 40),
      new THREE.MeshStandardMaterial({ color: 0x0f1534, metalness: 0.65, roughness: 0.32, envMapIntensity: 0.9 }),
    );
    base.position.y = 0.16;
    base.castShadow = true;
    base.receiveShadow = true;
    stand.add(base);

    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(0.79, 0.79, 0.04, 40),
      new THREE.MeshStandardMaterial({ color: 0x1a2250, metalness: 0.5, roughness: 0.4 }),
    );
    top.position.y = 0.34;
    top.receiveShadow = true;
    stand.add(top);

    const ringMat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 1.5, roughness: 0.3, metalness: 0.2 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.86, 0.048, 12, 72), ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.2;
    stand.add(ring);

    const beamBase = job.status === "working" ? 0.2 : job.status === "needs-ok" ? 0.16 : job.status === "kept" ? 0.12 : job.status === "todo" ? 0.07 : 0.14;
    const beamMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: beamBase,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.04, 0.5, 2.9, 30, 1, true), beamMat);
    beam.position.y = 1.8;
    stand.add(beam);

    const glowMat = new THREE.MeshBasicMaterial({
      map: glowTexture,
      color,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 3.2), glowMat);
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = 0.015;
    stand.add(halo);

    const object = buildObject(index, job);
    object.position.y = 0.36;
    object.traverse((child) => {
      child.userData.standId = job.id;
    });
    stand.add(object);
    stand.traverse((child) => {
      child.userData.standId = job.id;
    });
    standsRoot?.add(stand);

    standNodes.push({
      id: job.id,
      ringMat,
      beamMat,
      beamBase,
      glowMat,
      phase: index * 1.3,
      // Two label tiers: stands 1 and 3 float a little higher so neighbours never overlap.
      anchor: new THREE.Vector3(slot.x, index % 2 === 0 ? 2.28 : 3.2, slot.z - 0.05),
    });
  });

  if (selectedId.value) {
    focusJob(selectedId.value, true);
  }
  void nextTick(() => {
    measureLabels();
    poke();
  });
}

// ---------- places ----------
async function loadPlace(id: PlaceId): Promise<void> {
  if (!placeRoot || !scene) return;
  const token = ++placeSeq;
  showStill.value = true;
  placeError.value = "";
  const atmosphere = ATMOSPHERE[id];
  scene.background = new THREE.Color(atmosphere.bg);
  scene.fog = new THREE.Fog(atmosphere.fog, atmosphere.near, atmosphere.far);
  if (place) {
    placeRoot.remove(place.group);
    place.dispose();
    place = null;
  }
  try {
    const mod = await PLACE_LOADERS[id]();
    if (disposed || token !== placeSeq || !placeRoot) return;
    const instance = mod.build();
    place = instance;
    placeRoot.add(instance.group);
    instance.update?.(0, false);
    showStill.value = false;
    poke();
  } catch (error) {
    if (token !== placeSeq) return;
    placeError.value = "This place could not be drawn. Showing its still picture.";
    showStill.value = true;
  }
}

function setPlace(id: PlaceId): void {
  if (placeId.value === id) return;
  placeId.value = id;
  void loadPlace(id);
}

// ---------- camera / selection ----------
function focusJob(id: string, silent = false): void {
  const index = stands.value.findIndex((job) => job.id === id);
  if (index < 0) return;
  selectedId.value = id;
  const slot = SLOTS[index] ?? SLOTS[0];
  lookTargetT.set(slot.x, 1.2, slot.z);
  distT = big.value ? 3.2 : 4.25;
  pitchT = 0.1;
  yawT = clamp(slot.x * 0.1, -0.35, 0.35);
  if (!props.motion) snapCamera();
  poke();
  if (!silent) emit("pick", id);
  if (!silent) void nextTick(() => panelEl.value?.focus({ preventScroll: true }));
}

function pick(id: string): void {
  focusJob(id);
}

function stepBack(): void {
  selectedId.value = null;
  lookTargetT.set(OVERVIEW.tx, OVERVIEW.ty, OVERVIEW.tz);
  distT = overviewDist();
  pitchT = OVERVIEW.pitch;
  yawT = 0;
  if (!props.motion) snapCamera();
  poke();
  void nextTick(() => mainBtnEl.value?.focus({ preventScroll: true }));
}

function mainPress(): void {
  const job = mainJob.value;
  if (job) pick(job.id);
}

function snapCamera(): void {
  yaw = yawT;
  pitch = pitchT;
  dist = distT;
  lookTarget.copy(lookTargetT);
  sway = 0;
}

function toggleBig(): void {
  big.value = !big.value;
  void nextTick(() => bigBtnEl.value?.focus({ preventScroll: true }));
}

function closeBig(): void {
  if (!big.value) return;
  big.value = false;
  void nextTick(() => bigBtnEl.value?.focus({ preventScroll: true }));
}

function toggleTurn(): void {
  turning = !turning;
  poke();
}

// ---------- input ----------
const pointers = new Map<number, { x: number; y: number }>();
let dragStartX = 0;
let dragStartY = 0;
let dragLastX = 0;
let dragLastY = 0;
let dragMoved = 0;
let dragMode: "none" | "pending" | "rotate" = "none";
let pinchStartDist = 0;
let pinchStartDistT = 8;

function onPointerDown(event: PointerEvent): void {
  if (event.button !== 0 && event.pointerType === "mouse") return;
  const host = hostEl.value;
  if (!host) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  host.setPointerCapture?.(event.pointerId);
  if (pointers.size === 2 && big.value) {
    const [a, b] = [...pointers.values()];
    pinchStartDist = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    pinchStartDistT = distT;
    dragMode = "none";
    return;
  }
  dragStartX = dragLastX = event.clientX;
  dragStartY = dragLastY = event.clientY;
  dragMoved = 0;
  dragMode = event.pointerType === "mouse" || big.value ? "rotate" : "pending";
  dragging = true;
}

function onPointerMove(event: PointerEvent): void {
  if (!pointers.has(event.pointerId)) return;
  pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
  if (pointers.size === 2 && big.value) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y) || 1;
    distT = clamp(pinchStartDistT * (pinchStartDist / d), 3.0, 12);
    poke();
    event.preventDefault();
    return;
  }
  const dx = event.clientX - dragLastX;
  const dy = event.clientY - dragLastY;
  dragLastX = event.clientX;
  dragLastY = event.clientY;
  dragMoved += Math.abs(dx) + Math.abs(dy);
  if (dragMode === "pending") {
    const totalX = Math.abs(event.clientX - dragStartX);
    const totalY = Math.abs(event.clientY - dragStartY);
    if (totalX > 12 && totalX > totalY) dragMode = "rotate";
    else if (totalY > 12) {
      dragMode = "none";
      dragging = false;
      return;
    }
  }
  if (dragMode === "rotate") {
    yawT = clamp(yawT - dx * 0.0052, -0.95, 0.95);
    pitchT = clamp(pitchT + dy * 0.0032, 0.0, 0.5);
    poke();
    if (big.value) event.preventDefault();
  }
}

function onPointerUp(event: PointerEvent): void {
  pointers.delete(event.pointerId);
  if (pointers.size < 2) pinchStartDist = 0;
  if (dragMode === "rotate" && dragMoved < 7 && event.type === "pointerup") {
    pickAt(event.clientX, event.clientY);
  }
  if (pointers.size === 0) {
    dragMode = "none";
    dragging = false;
  }
}

const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function pickAt(clientX: number, clientY: number): void {
  const host = hostEl.value;
  if (!host || !camera || !standsRoot || !renderer) return;
  const rect = host.getBoundingClientRect();
  ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
  ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(standsRoot.children, true);
  for (const hit of hits) {
    let node: THREE.Object3D | null = hit.object;
    while (node) {
      if (typeof node.userData.standId === "string") {
        pick(node.userData.standId);
        return;
      }
      node = node.parent;
    }
  }
}

function onWheel(event: WheelEvent): void {
  if (!big.value) return;
  event.preventDefault();
  distT = clamp(distT + Math.sign(event.deltaY) * 0.75, 3.0, 12);
  poke();
}

function onKey(event: KeyboardEvent): void {
  if (event.key === "Escape") {
    if (big.value) {
      closeBig();
      event.preventDefault();
    } else if (selectedId.value && rootEl.value?.contains(event.target as Node)) {
      stepBack();
      event.preventDefault();
    }
    return;
  }
  // Arrow and zoom keys only turn the World when the World itself has focus.
  if (event.target !== event.currentTarget) return;
  let handled = true;
  switch (event.key) {
    case "ArrowLeft":
      yawT = clamp(yawT + 0.16, -0.95, 0.95);
      break;
    case "ArrowRight":
      yawT = clamp(yawT - 0.16, -0.95, 0.95);
      break;
    case "ArrowUp":
      pitchT = clamp(pitchT + 0.07, 0.0, 0.5);
      break;
    case "ArrowDown":
      pitchT = clamp(pitchT - 0.07, 0.0, 0.5);
      break;
    case "+":
    case "=":
      distT = clamp(distT - 0.7, 3.0, 12);
      break;
    case "-":
    case "_":
      distT = clamp(distT + 0.7, 3.0, 12);
      break;
    default:
      handled = false;
  }
  if (handled) {
    event.preventDefault();
    if (!props.motion) snapCamera();
    poke();
  }
}

function onWindowKey(event: KeyboardEvent): void {
  if (event.key !== "Escape" || !big.value) return;
  const target = event.target as HTMLElement | null;
  if (target?.closest?.(".wb-sheet")) return;
  event.preventDefault();
  closeBig();
}

// ---------- render loop ----------
function active(): boolean {
  return !disposed && visible && pageVisible && !props.paused && Boolean(renderer);
}

function startLoop(): void {
  if (raf || !active() || !props.motion) return;
  lastTime = performance.now();
  fpsStart = lastTime;
  fpsFrames = 0;
  raf = requestAnimationFrame(frame);
}

function stopLoop(): void {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}

// With motion off (Pause motion or reduced motion), draw one still frame on demand.
function poke(): void {
  if (!active() || raf) return;
  if (props.motion) startLoop();
  else frame(performance.now());
}

function updateRunning(): void {
  running = active();
  if (!running) {
    stopLoop();
    return;
  }
  if (props.motion) startLoop();
  else if (!raf) frame(performance.now());
}

function resize(): void {
  const host = hostEl.value;
  if (!host || !renderer || !camera) return;
  const w = Math.max(host.clientWidth, 1);
  const h = Math.max(host.clientHeight, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality.worldDpr));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function applyShadowLevel(): void {
  if (!renderer || !keyLight) return;
  const level = quality.shadows;
  const on = level !== "off";
  renderer.shadowMap.enabled = on;
  keyLight.castShadow = on;
  const size = level === "low" ? 512 : 1024;
  keyLight.shadow.mapSize.set(size, size);
  if (keyLight.shadow.map) {
    keyLight.shadow.map.dispose();
    keyLight.shadow.map = null;
  }
  keyLight.shadow.needsUpdate = true;
  renderer.shadowMap.needsUpdate = true;
}

// Label sizes are read once per build/resize so the render loop never forces layout.
function measureLabels(): void {
  const sizes: Array<{ w: number; h: number }> = [];
  for (let i = 0; i < standNodes.length; i += 1) {
    const el = labelEls[i];
    sizes[i] = { w: el?.offsetWidth || 160, h: el?.offsetHeight || 44 };
  }
  labelSizes = sizes;
}

function projectLabels(w: number, h: number): void {
  if (!camera) return;
  const v = new THREE.Vector3();
  // Below 640 px labels sit in fixed 2x2 corners, so they never swap places or overlap while the camera turns.
  const narrow = w < 640;
  type Item = { el: HTMLElement; x: number; y: number; w: number; h: number; z: number };
  const items: Item[] = [];
  for (let i = 0; i < standNodes.length; i += 1) {
    const el = labelEls[i];
    if (!el) continue;
    v.copy(standNodes[i].anchor).project(camera);
    const cached = labelSizes[i];
    const lw = cached?.w || el.offsetWidth || 160;
    const lh = cached?.h || el.offsetHeight || 44;
    if (narrow) {
      const left = i % 2 === 0;
      const row = Math.floor(i / 2) % 2;
      const x = left ? lw / 2 + 8 : Math.max(lw / 2 + 8, w - lw / 2 - 8);
      const y = 8 + lh + row * (lh + 6);
      el.style.transform = `translate(-50%, -100%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      el.style.opacity = v.z < 1 ? "1" : "0";
    } else {
      items.push({ el, x: (v.x * 0.5 + 0.5) * w, y: (-v.y * 0.5 + 0.5) * h, w: lw, h: lh, z: v.z });
    }
  }
  if (narrow || !items.length) return;
  const clampX = (it: { x: number; w: number }) => Math.min(Math.max(it.x, it.w / 2 + 4), Math.max(it.w / 2 + 4, w - it.w / 2 - 4));
  const clampY = (it: { y: number; h: number }) => Math.min(Math.max(it.y, it.h + 2), Math.max(it.h + 2, h - 4));
  // Two tiers: even indices lower, odd indices higher. Within a tier, neighbours push apart smoothly.
  const tiers: Item[][] = [[], []];
  for (let i = 0; i < items.length; i += 1) {
    const it = items[i];
    it.x = clampX(it);
    it.y = clampY(it);
    tiers[i % 2].push(it);
  }
  for (const tier of tiers) {
    if (tier.length < 2) continue;
    tier.sort((a, b) => a.x - b.x);
    for (let k = 1; k < tier.length; k += 1) {
      const a = tier[k - 1];
      const b = tier[k];
      const need = (a.w + b.w) / 2 + 8;
      if (b.x - a.x < need) {
        const mid = (a.x + b.x) / 2;
        a.x = mid - need / 2;
        b.x = mid + need / 2;
      }
    }
    for (const it of tier) it.x = clampX(it);
    for (let k = 1; k < tier.length; k += 1) {
      const a = tier[k - 1];
      const b = tier[k];
      const need = (a.w + b.w) / 2 + 8;
      if (b.x < a.x + need) {
        b.x = a.x + need;
        if (b.x > w - b.w / 2 - 4) {
          b.x = w - b.w / 2 - 4;
          a.x = Math.max(a.w / 2 + 4, b.x - need);
        }
      }
    }
  }
  // Keep the two tiers apart vertically too.
  const low = tiers[0];
  const high = tiers[1];
  if (low.length && high.length) {
    const lowTop = Math.min(...low.map((it) => it.y - it.h));
    const clash = Math.max(...high.map((it) => it.y)) - (lowTop - 6);
    if (clash > 0) {
      for (const it of high) it.y = clampY({ y: it.y - clash, h: it.h });
      const left = Math.max(...high.map((it) => it.y)) - (lowTop - 6);
      if (left > 0) for (const it of low) it.y = clampY({ y: it.y + left, h: it.h });
    }
  }
  for (const it of items) {
    it.el.style.transform = `translate(-50%, -100%) translate(${it.x.toFixed(1)}px, ${it.y.toFixed(1)}px)`;
    it.el.style.opacity = it.z < 1 ? "1" : "0";
  }
}

function frame(now: number): void {
  raf = 0;
  if (!active() || !renderer || !scene || !camera) {
    running = false;
    return;
  }
  const dt = Math.min(0.06, Math.max(0.001, (now - lastTime) / 1000));
  lastTime = now;
  const time = now / 1000;
  const motion = props.motion;
  const k = motion ? 1 - Math.exp(-dt * 4.2) : 1;

  const desiredSway = motion && turning && !dragging ? Math.sin(time * 0.32) * 0.4 : 0;
  sway += (desiredSway - sway) * (motion ? Math.min(1, dt * 2.4) : 1);
  // Turning: gentle auto-turn while nothing is picked; stops when Pause motion is on.
  if (motion && turning && !dragging && !selectedId.value) {
    yawT = clamp(yawT + dt * 0.1 * autoDir, -0.95, 0.95);
    if (yawT >= 0.95) autoDir = -1;
    else if (yawT <= -0.95) autoDir = 1;
  }
  yaw += (yawT - yaw) * k;
  pitch += (pitchT - pitch) * k;
  dist += (distT - dist) * k;
  lookTarget.lerp(lookTargetT, k);

  const camYaw = yaw + sway;
  const cx = lookTarget.x + Math.sin(camYaw) * Math.cos(pitch) * dist;
  const cy = lookTarget.y + Math.sin(pitch) * dist;
  const cz = lookTarget.z + Math.cos(camYaw) * Math.cos(pitch) * dist;
  camera.position.set(cx, cy, cz);
  camera.lookAt(lookTarget);

  if (motion) {
    for (const node of standNodes) {
      const job = stands.value.find((item) => item.id === node.id);
      if (job?.status === "working") {
        const pulse = 0.5 + 0.5 * Math.sin(time * 2.1 + node.phase);
        node.ringMat.emissiveIntensity = 1.2 + pulse * 0.9;
        node.beamMat.opacity = node.beamBase * (0.75 + pulse * 0.5);
        node.glowMat.opacity = 0.4 + pulse * 0.28;
      } else if (job?.status === "needs-ok") {
        const pulse = 0.5 + 0.5 * Math.sin(time * 1.1 + node.phase);
        node.ringMat.emissiveIntensity = 1.5 + pulse * 0.35;
      }
    }
    place?.update?.(time, true);
  }

  const w = renderer.domElement.clientWidth || 1;
  const h = renderer.domElement.clientHeight || 1;
  renderer.render(scene, camera);
  projectLabels(w, h);
  if (rootEl.value) {
    const yawText = yawT.toFixed(2);
    if (rootEl.value.dataset.yaw !== yawText) rootEl.value.dataset.yaw = yawText;
    const distText = distT.toFixed(2);
    if (rootEl.value.dataset.dist !== distText) rootEl.value.dataset.dist = distText;
  }

  if (motion && pageVisible) {
    fpsFrames += 1;
    const elapsed = now - fpsStart;
    if (elapsed >= 1000) {
      const value = Math.round((fpsFrames * 1000) / elapsed);
      fps.value = value;
      if (rootEl.value) rootEl.value.dataset.fps = String(value);
      emit("fps", value);
      reportFps("world", value);
      fpsFrames = 0;
      fpsStart = now;
    }
  }
  if (motion) raf = requestAnimationFrame(frame);
  else running = false;
}

// ---------- lifecycle ----------
function onVisibility(): void {
  pageVisible = document.visibilityState !== "hidden";
  updateRunning();
}
function onResize(): void {
  resize();
  measureLabels();
  poke();
}

function setup(): void {
  const host = hostEl.value;
  if (!host) return;
  webgl2.value = detectWebGL2();
  if (!webgl2.value) {
    showStill.value = true;
    return;
  }
  try {
    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: "high-performance" });
  } catch {
    webgl2.value = false;
    showStill.value = true;
    return;
  }
  renderer.setClearColor(0x070b1e, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.className = "world-canvas";
  host.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x070b1e);
  camera = new THREE.PerspectiveCamera(38, 1, 0.1, 140);

  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    envTexture = pmrem.fromScene(room, 0.04).texture;
    scene.environment = envTexture;
    room.dispose();
    pmrem.dispose();
  } catch {
    // Reflections are a bonus; the scene still lights with its own lamps.
  }

  const hemi = new THREE.HemisphereLight(0xbcd0ff, 0x1a1f4a, 0.85);
  scene.add(hemi);
  keyLight = new THREE.DirectionalLight(0xfff1e0, 2.4);
  keyLight.position.set(4.5, 7.5, 6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.left = -7.5;
  keyLight.shadow.camera.right = 7.5;
  keyLight.shadow.camera.top = 7;
  keyLight.shadow.camera.bottom = -3;
  keyLight.shadow.camera.near = 1;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.bias = -0.0006;
  scene.add(keyLight);
  scene.add(keyLight.target);
  keyLight.target.position.set(0, 0.8, 0);
  const rimCool = new THREE.DirectionalLight(0x9db7ff, 1.5);
  rimCool.position.set(-5.5, 4, -5);
  scene.add(rimCool);
  const rimWarm = new THREE.DirectionalLight(0xffb27a, 1.0);
  rimWarm.position.set(5.5, 3, -3);
  scene.add(rimWarm);

  stageRoot = new THREE.Group();
  scene.add(stageRoot);
  placeRoot = new THREE.Group();
  stageRoot.add(placeRoot);
  standsRoot = new THREE.Group();
  stageRoot.add(standsRoot);

  glowTexture = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,255,255,0.85)");
    g.addColorStop(0.4, "rgba(255,255,255,0.28)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });

  yaw = yawT = OVERVIEW.yaw;
  pitch = pitchT = OVERVIEW.pitch;
  dist = distT = overviewDist();
  lookTarget.set(OVERVIEW.tx, OVERVIEW.ty, OVERVIEW.tz);
  lookTargetT.copy(lookTarget);
  turning = props.motion;

  resize();
  applyShadowLevel();
  rebuildStands();
  void loadPlace(placeId.value);
}

watch(
  () => props.jobs.map((job) => `${job.id}:${job.status}:${job.step}:${job.result ?? ""}:${job.title}`).join("|"),
  () => {
    if (renderer) rebuildStands();
  },
);

watch(
  () => [quality.worldDpr, quality.shadows] as const,
  () => {
    if (!renderer) return;
    resize();
    applyShadowLevel();
    poke();
  },
);

watch(
  () => props.paused,
  () => updateRunning(),
);
watch(
  () => props.motion,
  (on) => {
    if (on) turning = true;
    if (!on) snapCamera();
    updateRunning();
  },
);
watch(big, () => {
  if (selectedId.value) {
    const index = stands.value.findIndex((job) => job.id === selectedId.value);
    if (index >= 0) {
      const slot = SLOTS[index] ?? SLOTS[0];
      lookTargetT.set(slot.x, 1.2, slot.z);
    }
    distT = big.value ? 3.2 : 4.25;
  } else {
    distT = overviewDist();
  }
  if (!props.motion) snapCamera();
  poke();
});

onMounted(() => {
  rootEl.value?.addEventListener("wheel", onWheel, { passive: false });
  window.addEventListener("keydown", onWindowKey);
  document.addEventListener("visibilitychange", onVisibility);
  pageVisible = document.visibilityState !== "hidden";
  setup();
  if (rootEl.value && typeof IntersectionObserver !== "undefined") {
    intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        updateRunning();
      },
      { threshold: 0.02 },
    );
    intersectionObserver.observe(rootEl.value);
  }
  if (hostEl.value && typeof ResizeObserver !== "undefined") {
    resizeObserver = new ResizeObserver(onResize);
    resizeObserver.observe(hostEl.value);
  }
  updateRunning();
});

onBeforeUnmount(() => {
  disposed = true;
  placeSeq += 1;
  rootEl.value?.removeEventListener("wheel", onWheel);
  window.removeEventListener("keydown", onWindowKey);
  document.removeEventListener("visibilitychange", onVisibility);
  resizeObserver?.disconnect();
  intersectionObserver?.disconnect();
  stopLoop();
  if (place) {
    placeRoot?.remove(place.group);
    place.dispose();
    place = null;
  }
  if (standsRoot) disposeTree(standsRoot);
  envTexture?.dispose();
  glowTexture?.dispose();
  renderer?.dispose();
  renderer?.domElement.remove();
  renderer = null;
  scene = null;
  camera = null;
});
</script>

<template>
  <!-- When made big the section moves to <body> so it sits above the dock, Claudia and the Workbench button. -->
  <Teleport to="body" :disabled="!big">
  <section
    ref="rootEl"
    class="world"
    :class="{ 'is-big': big, 'is-fallback': !webgl2 }"
    tabindex="0"
    role="region"
    aria-label="Live 3D World. Use the arrow keys to turn, plus and minus to zoom, and Escape to step back."
    :data-place="placeId"
    :data-big="big ? 'true' : 'false'"
    :data-turning="turning && motion ? 'on' : 'off'"
    @keydown="onKey"
  >
    <div class="world-head">
      <div class="world-heading">
        <span class="world-title">Live 3D World</span>
        <span class="world-place-name">{{ placeName }}</span>
        <span v-if="practice" class="world-tag">Practice jobs</span>
      </div>
      <button ref="bigBtnEl" type="button" class="btn-pink world-big" @click="toggleBig">
        {{ big ? "Make it small" : "Make it big" }}
      </button>
    </div>

    <div class="world-stage">
      <div
        ref="hostEl"
        class="world-host"
        aria-hidden="true"
        @pointerdown="onPointerDown"
        @pointermove="onPointerMove"
        @pointerup="onPointerUp"
        @pointercancel="onPointerUp"
      ></div>
      <img class="world-still" :class="{ shown: showStill || !webgl2 }" :src="stillSrc" alt="" draggable="false" />
      <div class="world-shade" aria-hidden="true"></div>

      <p v-if="!webgl2" class="world-note">
        3D is off on this PC. Showing still pictures. The place buttons still work.
      </p>
      <p v-else-if="placeError" class="world-note">{{ placeError }}</p>

      <div v-if="stands.length === 0" class="world-empty">
        <strong>Your jobs will stand here</strong>
        <span>Nothing is in the Queue yet.</span>
      </div>

      <div v-if="webgl2 && stands.length" class="world-labels" aria-hidden="true">
        <button
          v-for="(job, index) in stands"
          :key="job.id"
          :ref="(el) => setLabelEl(el, index)"
          type="button"
          class="world-float"
          :class="{ picked: job.id === selectedId }"
          :style="{ '--c': statusView(job.status).color }"
          tabindex="-1"
          @click="pick(job.id)"
        >
          <span class="world-float-name">{{ job.title }}</span>
          <span class="world-float-state">
            <StatusMark :shape="statusView(job.status).shape" :color="statusView(job.status).color" :size="18" />
            {{ statusView(job.status).word }}
          </span>
        </button>
      </div>

      <p v-if="overflow > 0" class="world-more">{{ overflowWords }}</p>

      <aside v-if="selectedJob" ref="panelEl" class="world-panel" role="dialog" aria-label="Job details" tabindex="-1">
        <header class="world-panel-head">
          <h3>{{ selectedJob.title }}</h3>
          <span class="world-state" :style="{ '--c': statusView(selectedJob.status).color }">
            <StatusMark :shape="statusView(selectedJob.status).shape" :color="statusView(selectedJob.status).color" :size="20" />
            {{ statusView(selectedJob.status).word }}
          </span>
        </header>
        <p v-if="selectedJob.message" class="world-panel-msg">{{ selectedJob.message }}</p>
        <div v-if="selectedJob.status === 'working' || selectedJob.status === 'needs-ok' || selectedJob.status === 'kept'" class="world-progress">
          <div class="world-progress-label">
            <span>Progress</span>
            <strong>{{ Math.round(clampProgress(selectedJob.progress) * 100) }}%</strong>
          </div>
          <div
            class="world-bar"
            role="progressbar"
            aria-label="Job progress"
            aria-valuemin="0"
            aria-valuemax="100"
            :aria-valuenow="Math.round(clampProgress(selectedJob.progress) * 100)"
          >
            <span :style="{ width: `${clampProgress(selectedJob.progress) * 100}%` }"></span>
          </div>
        </div>
        <p v-if="selectedJob.proof" class="world-line"><b>What was checked:</b> {{ selectedJob.proof }}</p>
        <p v-if="selectedJob.error" class="world-line world-err"><b>Error:</b> {{ selectedJob.error }}</p>
        <div class="world-actions">
          <template v-if="selectedJob.status === 'needs-ok'">
            <button type="button" class="btn-teal" @click="emit('keep', selectedJob.id)">Keep it</button>
            <button type="button" class="btn-soft" @click="emit('change', selectedJob.id)">Change it</button>
          </template>
          <button type="button" class="btn-soft" @click="stepBack">Step back</button>
        </div>
      </aside>
    </div>

    <div class="world-below">
      <button
        v-if="mainJob"
        ref="mainBtnEl"
        type="button"
        class="world-main"
        :style="{ '--c': statusView(mainJob.status).color }"
        @click="mainPress"
      >
        <StatusMark :shape="statusView(mainJob.status).shape" :color="statusView(mainJob.status).color" :size="24" />
        <span class="world-main-name">{{ mainJob.title }}</span>
        <em>{{ statusView(mainJob.status).word }}</em>
      </button>
      <span v-else class="world-main is-empty">No job to look at yet</span>

      <div class="world-places" role="group" aria-label="Places">
        <button
          v-for="item in PLACE_LIST"
          :key="item.id"
          type="button"
          class="world-place"
          :class="{ on: placeId === item.id }"
          :aria-pressed="placeId === item.id"
          @click="setPlace(item.id)"
        >
          <img :src="item.still" alt="" draggable="false" />
          <span>{{ item.name }}</span>
        </button>
      </div>

      <button type="button" class="world-turn" :aria-pressed="turning && motion" :disabled="!motion" @click="toggleTurn">
        <span class="turn-dot" :class="{ on: turning && motion }" aria-hidden="true"></span>
        Turning {{ turning && motion ? "on" : "off" }}
      </button>
    </div>
  </section>
  </Teleport>
</template>

<style scoped>
.world {
  position: relative;
  border-radius: 26px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
  padding: 14px;
  outline: none;
}
.world:focus-visible {
  box-shadow: 0 0 0 4px #f8bcc6;
}
.world-panel:focus-visible {
  outline: 4px solid #fbf6ea;
  outline-offset: 2px;
}
.world.is-big {
  position: fixed;
  inset: 0;
  z-index: 320;
  border-radius: 0;
  border: none;
  display: flex;
  flex-direction: column;
  background: #070b1e;
}
.world-stage {
  position: relative;
  aspect-ratio: 16 / 8.6;
  border-radius: 18px;
  overflow: hidden;
  background: #070b1e;
  isolation: isolate;
}
.is-big .world-head {
  flex: none;
  margin: 0 0 8px;
}
.is-big .world-stage {
  flex: 1;
  aspect-ratio: auto;
  border-radius: 0;
  min-height: 0;
}
.world-host {
  position: absolute;
  inset: 0;
  touch-action: pan-y;
  cursor: grab;
}
.is-big .world-host {
  touch-action: none;
}
.world-host:active {
  cursor: grabbing;
}
.world-host :deep(.world-canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
.world-still {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  pointer-events: none;
  transition: opacity 260ms ease;
}
.world-still.shown {
  opacity: 1;
}
.world-shade {
  position: absolute;
  inset: 0;
  pointer-events: none;
  background:
    linear-gradient(180deg, rgba(7, 11, 30, 0.55), transparent 26%),
    linear-gradient(0deg, rgba(7, 11, 30, 0.6), transparent 34%);
}
.world-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
  margin-bottom: 10px;
}
.world-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
  padding: 6px 14px;
  border-radius: 999px;
  background: #0f143a;
  border: 2px solid rgba(251, 246, 234, 0.22);
}
.world-title {
  font-weight: 800;
  font-size: 20px;
  color: #fbf6ea;
  letter-spacing: 0.01em;
}
.world-place-name {
  color: #c9cfea;
  font-size: 20px;
}
.world-tag {
  padding: 2px 10px;
  border-radius: 999px;
  background: #1a1e5c;
  color: #f6c453;
  font-size: 20px;
  font-weight: 700;
  border: 1px solid rgba(246, 196, 83, 0.5);
}
.world-note {
  position: absolute;
  left: 50%;
  top: 22%;
  transform: translateX(-50%);
  max-width: min(520px, 84%);
  margin: 0;
  padding: 10px 16px;
  border-radius: 14px;
  background: rgba(10, 14, 34, 0.9);
  border: 1px solid rgba(246, 196, 83, 0.5);
  color: #fbf6ea;
  font-size: 20px;
  text-align: center;
}
.world-empty {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
  text-align: center;
  pointer-events: none;
  background: rgba(7, 11, 30, 0.35);
}
.world-empty strong {
  font-size: clamp(24px, 3vw, 36px);
  color: #fbf6ea;
}
.world-empty span {
  color: #c9cfea;
  font-size: 20px;
}
.world-labels {
  position: absolute;
  inset: 0;
  pointer-events: none;
  overflow: hidden;
}
.world-float {
  position: absolute;
  left: 0;
  top: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0;
  padding: 3px 8px;
  border-radius: 12px;
  border: 1px solid color-mix(in srgb, var(--c) 70%, transparent);
  background: rgba(10, 14, 34, 0.92);
  color: #fbf6ea;
  pointer-events: auto;
  cursor: pointer;
  font-size: 17px;
  line-height: 1.12;
  white-space: nowrap;
  max-width: 206px;
  will-change: transform;
  opacity: 0;
  z-index: 2;
}
.world-float.picked {
  border-color: var(--c);
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 50%, transparent);
}
.world-float-name {
  font-weight: 700;
  font-size: 17px;
  max-width: 186px;
  overflow: hidden;
  text-overflow: ellipsis;
}
.world-float-state {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  color: var(--c);
  font-weight: 700;
  font-size: 16px;
  line-height: 1.1;
}
.world-more {
  position: absolute;
  right: 14px;
  bottom: 14px;
  margin: 0;
  padding: 6px 14px;
  border-radius: 999px;
  background: rgba(10, 14, 34, 0.88);
  border: 1px solid rgba(251, 246, 234, 0.24);
  color: #fbf6ea;
  font-size: 20px;
  pointer-events: none;
}
.world-panel {
  position: absolute;
  right: 12px;
  top: 12px;
  width: min(348px, calc(100% - 24px));
  max-height: calc(100% - 24px);
  overflow: auto;
  padding: 12px 14px;
  border-radius: 18px;
  background: #0b1028;
  border: 2px solid rgba(251, 246, 234, 0.3);
  box-shadow: 0 18px 40px rgba(0, 0, 0, 0.45);
  display: flex;
  flex-direction: column;
  gap: 7px;
  z-index: 3;
}
.world-panel-head {
  display: flex;
  flex-direction: column;
  gap: 3px;
}
.world-panel h3 {
  margin: 0;
  font-size: 21px;
  color: #fbf6ea;
  line-height: 1.15;
}
.world-state {
  display: inline-flex;
  align-items: center;
  gap: 7px;
  color: var(--c);
  font-weight: 800;
  font-size: 19px;
}
.world-panel-msg {
  margin: 0;
  color: #e3e7f7;
  font-size: 19px;
  line-height: 1.2;
}
.world-progress-label {
  display: flex;
  justify-content: space-between;
  font-size: 18px;
  color: #c9cfea;
  margin-bottom: 3px;
}
.world-progress-label strong {
  color: #fbf6ea;
}
.world-bar {
  height: 11px;
  border-radius: 999px;
  background: #1a1e5c;
  overflow: hidden;
  border: 1px solid rgba(251, 246, 234, 0.2);
}
.world-bar span {
  display: block;
  height: 100%;
  background: #4470f2;
  border-radius: 999px;
}
.world-line {
  margin: 0;
  font-size: 18px;
  line-height: 1.2;
  color: #e3e7f7;
}
.world-line b {
  color: #fbf6ea;
}
.world-err {
  color: #ffb4a8;
}
.world-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-top: 0;
}
.world-actions button {
  min-height: 44px;
  padding: 6px 14px;
  font-size: 18px;
}
.world-below {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  margin-top: 12px;
}
.is-big .world-below {
  padding: 12px 16px;
  margin-top: 0;
  background: #070b1e;
}
.world-main {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  min-height: 56px;
  padding: 10px 20px;
  border-radius: 999px;
  border: 2px solid var(--c);
  background: #141a4a;
  color: #fbf6ea;
  font-size: 20px;
  font-weight: 700;
  cursor: pointer;
  flex: 1 1 280px;
  min-width: 0;
  text-align: left;
}
.world-main-name {
  flex: 1 1 auto;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.world-main em {
  font-style: normal;
  color: var(--c);
  white-space: nowrap;
}
.world-main.is-empty {
  border-color: rgba(251, 246, 234, 0.24);
  color: #c9cfea;
  cursor: default;
}
.world-places {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.world-place {
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  min-height: 48px;
  padding: 6px 8px;
  border-radius: 14px;
  border: 2px solid transparent;
  background: #141a4a;
  color: #e3e7f7;
  font-size: 20px;
  cursor: pointer;
  line-height: 1.15;
}
.world-place img {
  width: 84px;
  height: 48px;
  object-fit: cover;
  border-radius: 8px;
  display: block;
}
.world-place.on {
  border-color: #f8bcc6;
  color: #fbf6ea;
  background: #1a1e5c;
}
.world-turn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 2px solid rgba(251, 246, 234, 0.26);
  background: #0a0e22;
  color: #fbf6ea;
  font-size: 20px;
  cursor: pointer;
}
.world-turn:disabled {
  opacity: 0.55;
  cursor: not-allowed;
}
.turn-dot {
  width: 14px;
  height: 14px;
  border-radius: 50%;
  border: 3px solid #c9cfea;
  display: inline-block;
}
.turn-dot.on {
  border-color: #63cdc4;
  background: #63cdc4;
}
.btn-pink,
.btn-teal,
.btn-soft {
  min-height: 48px;
  padding: 8px 18px;
  border-radius: 999px;
  font-size: 20px;
  font-weight: 800;
  cursor: pointer;
}
.btn-pink {
  background: #f8bcc6;
  color: #171a55;
  border: 2px solid #f8bcc6;
}
.btn-teal {
  background: #63cdc4;
  color: #171a55;
  border: 2px solid #63cdc4;
}
.btn-teal:hover {
  background: #8bded6;
}
.btn-pink:hover {
  background: #ffd3da;
}
.btn-soft {
  background: #1a1e5c;
  color: #fbf6ea;
  border: 2px solid rgba(251, 246, 234, 0.3);
}
.btn-soft:hover {
  border-color: #fbf6ea;
}
@media (max-width: 1100px) {
  .world-float {
    font-size: 16px;
    padding: 2px 6px;
    max-width: 190px;
  }
  .world-float-name {
    font-size: 16px;
    max-width: 172px;
  }
}
@media (max-width: 760px) {
  .world {
    padding: 10px;
    border-radius: 20px;
  }
  .world-stage {
    aspect-ratio: 4 / 3.5;
  }
  .world-head {
    gap: 6px 8px;
    margin-bottom: 8px;
  }
  .world-heading {
    gap: 6px;
    padding: 4px 10px;
  }
  .world-place-name {
    display: none;
  }
  .world-float {
    font-size: 15px;
    padding: 2px 5px;
    max-width: 134px;
  }
  .world-float-name {
    font-size: 15px;
    max-width: 122px;
  }
  .world-float-state {
    font-size: 14px;
  }
  .world-float-state :deep(.status-mark) {
    width: 15px;
    height: 15px;
  }
  .world-panel {
    top: 8px;
    right: 8px;
    padding: 12px 14px;
  }
  .world-main {
    flex-basis: 100%;
  }
  .world-place img {
    width: 64px;
    height: 40px;
  }
}
</style>
