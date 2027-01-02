<script setup lang="ts">
/**
 * Night sea behind every page: sky, moon and water as three layers in three.js.
 * Gentle pointer parallax, slow water shimmer, subtle twinkling stars.
 * Three moods (Blue night, Pink dawn, Deep teal) blend over about two seconds.
 * No WebGL2 or paused motion: still picture, drawn once, no shimmer.
 */
import { onBeforeUnmount, onMounted, ref, watch } from "vue";

export type SeaMood = "blue" | "pink" | "teal";

const props = withDefaults(
  defineProps<{
    mood?: SeaMood;
    motion?: boolean;
  }>(),
  { mood: "blue", motion: true },
);

interface Palette {
  skyTop: [number, number, number];
  skyMid: [number, number, number];
  horizon: [number, number, number];
  waterNear: [number, number, number];
  waterFar: [number, number, number];
  glint: [number, number, number];
  moon: [number, number, number];
}
const hex = (value: string): [number, number, number] => {
  const n = parseInt(value.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};
const PALETTES: Record<SeaMood, Palette> = {
  blue: {
    skyTop: hex("#060A20"),
    skyMid: hex("#1C2F9E"),
    horizon: hex("#4470F2"),
    waterNear: hex("#050818"),
    waterFar: hex("#1C2F9E"),
    glint: hex("#FBF6EA"),
    moon: hex("#FBF6EA"),
  },
  pink: {
    skyTop: hex("#171A55"),
    skyMid: hex("#6A356E"),
    horizon: hex("#F8BCC6"),
    waterNear: hex("#12133C"),
    waterFar: hex("#7A4478"),
    glint: hex("#F8BCC6"),
    moon: hex("#FFE9D6"),
  },
  teal: {
    skyTop: hex("#03101E"),
    skyMid: hex("#0B3B4A"),
    horizon: hex("#63CDC4"),
    waterNear: hex("#03151E"),
    waterFar: hex("#125460"),
    glint: hex("#BFF4EE"),
    moon: hex("#E8FFF9"),
  },
};
const CSS_MOOD: Record<SeaMood, string> = {
  blue: "linear-gradient(180deg, #060A20 0%, #1C2F9E 40%, #4470F2 56%, #0A1030 58%, #050818 100%)",
  pink: "linear-gradient(180deg, #171A55 0%, #6A356E 40%, #F8BCC6 56%, #2A1F55 58%, #12133C 100%)",
  teal: "linear-gradient(180deg, #03101E 0%, #0B3B4A 40%, #63CDC4 56%, #082C36 58%, #03151E 100%)",
};

// horizon line at 58% from the top, in clip space y (top = +1, bottom = -1)
const HORIZON = 1 - 2 * 0.58; // -0.16

const rootEl = ref<HTMLElement | null>(null);
const webgl2 = ref(true);
const palette = ref<SeaMood>(props.mood);
const cssMood = ref<SeaMood>(props.mood);

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
let THREE: Any = null;
let renderer: Any = null;
let scene: Any = null;
let camera: Any = null;
let mats: Any = null;
let skyMesh: Any = null;
let starPoints: Any = null;
let moonMesh: Any = null;
let waterMesh: Any = null;
let raf = 0;
let disposed = false;
let visible = true;
let pageVisible = true;
let lastNow = 0;
let time = 0;
let parallaxX = 0;
let parallaxY = 0;
let targetX = 0;
let targetY = 0;
let mixT = 1;
let current: Palette = clonePalette(PALETTES[props.mood]);
let from: Palette = clonePalette(PALETTES[props.mood]);
let target: Palette = clonePalette(PALETTES[props.mood]);
let resizeObserver: ResizeObserver | null = null;
let intersectionObserver: IntersectionObserver | null = null;

function clonePalette(p: Palette): Palette {
  const copy = {} as Palette;
  for (const key of Object.keys(p) as Array<keyof Palette>) copy[key] = [...p[key]] as [number, number, number];
  return copy;
}
function lerpPalette(a: Palette, b: Palette, k: number): Palette {
  const out = {} as Palette;
  for (const key of Object.keys(a) as Array<keyof Palette>) {
    out[key] = [
      a[key][0] + (b[key][0] - a[key][0]) * k,
      a[key][1] + (b[key][1] - a[key][1]) * k,
      a[key][2] + (b[key][2] - a[key][2]) * k,
    ];
  }
  return out;
}
function detectWebGL2(): boolean {
  try {
    return Boolean(document.createElement("canvas").getContext("webgl2"));
  } catch {
    return false;
  }
}

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

const FRAG_SKY = /* glsl */ `
precision highp float;
uniform vec3 uTop;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform float uHorizonY;
varying vec2 vUv;
void main() {
  float y = 1.0 - vUv.y; // 0 at the top, 1 at the bottom
  float h = 1.0 - (uHorizonY + 1.0) * 0.5; // horizon measured from the top
  vec3 col = mix(uTop, uMid, smoothstep(0.0, h * 0.86, y));
  col = mix(col, uHorizon, smoothstep(h * 0.72, h, y) * 0.85);
  float wash = exp(-pow((vUv.x - 0.66) * 2.2, 2.0)) * smoothstep(h - 0.22, h, y);
  col += uHorizon * wash * 0.18;
  float edge = smoothstep(0.0, 0.4, vUv.x) * smoothstep(1.0, 0.6, vUv.x);
  col *= 0.84 + 0.16 * edge;
  if (y > h) col = vec3(0.0);
  gl_FragColor = vec4(col, 1.0);
}
`;

const FRAG_MOON = /* glsl */ `
precision highp float;
uniform vec3 uMoon;
uniform vec3 uHorizon;
uniform float uTime;
uniform float uMotion;
varying vec2 vUv;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  c.y = -c.y;
  float r = length(c);
  float breathe = 0.95 + 0.05 * sin(uTime * 0.6) * uMotion;
  float halo = exp(-r * 5.6) * 0.5 + exp(-r * 2.3) * 0.16;
  vec3 col = uMoon * halo * breathe;
  col += uHorizon * exp(-r * 2.0) * 0.06 * uMotion;
  float disc = smoothstep(0.118, 0.112, r);
  vec3 moonCol = uMoon;
  float m1 = smoothstep(0.034, 0.024, length(c - vec2(-0.036, 0.028)));
  float m2 = smoothstep(0.026, 0.018, length(c - vec2(0.032, 0.04)));
  float m3 = smoothstep(0.022, 0.014, length(c - vec2(0.008, -0.044)));
  float m4 = smoothstep(0.016, 0.01, length(c - vec2(-0.056, -0.032)));
  float maria = m1 * 0.2 + m2 * 0.16 + m3 * 0.15 + m4 * 0.12;
  moonCol = mix(moonCol, moonCol * vec3(0.76, 0.8, 0.92), maria);
  moonCol *= 0.93 + 0.07 * smoothstep(-0.12, 0.12, c.y);
  col = mix(col, moonCol, disc);
  float a = clamp(max(max(col.r, col.g), col.b) + disc, 0.0, 1.0);
  gl_FragColor = vec4(col, a);
}
`;

const FRAG_WATER = /* glsl */ `
precision highp float;
uniform vec3 uNear;
uniform vec3 uFar;
uniform vec3 uGlint;
uniform vec3 uMoon;
uniform vec3 uHorizon;
uniform float uTime;
uniform float uMotion;
uniform float uAspect;
uniform float uMoonU;
uniform float uHorizonV;
varying vec2 vUv;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main() {
  // vUv.y = 1 at the water mesh top (just above the horizon), 0 at the bottom
  float depth = clamp((uHorizonV - vUv.y) / max(uHorizonV, 0.001), 0.0, 1.0);
  float d = 1.0 - depth; // 0 at the horizon, 1 at the bottom of the screen
  vec3 col = mix(uFar, uNear, pow(d, 0.62));
  col = mix(col, uHorizon, (1.0 - smoothstep(0.0, 0.05, d)) * 0.5);

  // slow shimmering rows: thin light streaks drifting sideways at different speeds
  float rowF = vUv.y * 64.0;
  float row = floor(rowF);
  float fy = fract(rowF);
  float rowSeed = hash(vec2(row, 3.7));
  float band = smoothstep(0.3, 0.5, fy) * smoothstep(0.72, 0.5, fy);
  float speed = 0.06 + rowSeed * 0.07;
  float xs = vUv.x * (10.0 + rowSeed * 6.0) * uAspect + uTime * speed + rowSeed * 30.0;
  float streak = pow(max(0.0, sin(xs * 6.2831 + sin(xs * 2.1 + rowSeed * 9.0) * 1.4)), 9.0);
  float shimmer = band * streak * (0.25 + 0.75 * rowSeed) * smoothstep(0.02, 0.22, d) * smoothstep(0.98, 0.9, vUv.y);
  shimmer *= mix(0.3, 1.0, clamp(uMotion, 0.0, 1.0));
  col += uGlint * shimmer * 0.34;

  // moon glitter column under the moon: wider near the viewer, soft fine sparkles
  float dx = abs(vUv.x - uMoonU) / max(uAspect * 0.55, 0.6);
  float spread = 0.012 + d * 0.085;
  float colMask = exp(-pow(dx / spread, 2.0));
  float g1 = pow(max(0.0, sin(vUv.y * 260.0 + uTime * 1.1 + sin(vUv.x * 34.0) * 2.2)), 8.0);
  float g2 = pow(max(0.0, sin(vUv.x * 150.0 * uAspect + uTime * 0.8 + row * 1.7)), 5.0);
  float glint = g1 * g2 * colMask * smoothstep(0.015, 0.09, d);
  glint *= mix(0.3, 1.0, clamp(uMotion, 0.0, 1.0));
  float pulse = 0.78 + 0.22 * sin(uTime * 1.1 + vUv.y * 38.0) * uMotion;
  col += uMoon * glint * 0.85 * pulse;

  // a few faint star reflections close to the horizon
  float sRow = floor(vUv.y * 190.0);
  float sSeed = hash(vec2(sRow, 9.1));
  float sX = sin(vUv.x * (90.0 + sSeed * 60.0) * uAspect + sSeed * 50.0);
  float stars = smoothstep(0.985, 1.0, sSeed) * smoothstep(0.985, 1.0, sX) * smoothstep(0.15, 0.45, d) * 0.5;
  stars *= mix(0.35, 1.0, clamp(uMotion, 0.0, 1.0));
  col += uGlint * stars * 0.4;

  col *= 0.84 + 0.16 * (1.0 - smoothstep(0.5, 1.0, d));
  gl_FragColor = vec4(col, 1.0);
}
`;

const VERT_STARS = /* glsl */ `
uniform float uTime;
uniform float uMotion;
uniform float uPixel;
attribute float aPhase;
attribute float aSize;
attribute vec3 aTint;
varying float vAlpha;
varying vec3 vTint;
void main() {
  vTint = aTint;
  float tw = 0.55 + 0.45 * sin(uTime * (0.6 + aPhase * 1.7) + aPhase * 40.0);
  vAlpha = mix(0.7, 0.3 + 0.7 * tw, clamp(uMotion, 0.0, 1.0));
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_PointSize = aSize * uPixel * (0.85 + 0.3 * tw * uMotion);
}
`;
const FRAG_STARS = /* glsl */ `
precision highp float;
uniform vec3 uStar;
varying float vAlpha;
varying vec3 vTint;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.05, d) * vAlpha;
  gl_FragColor = vec4(uStar * vTint, a);
}
`;

function setPaletteUniforms(p: Palette): void {
  if (!mats) return;
  const set = (key: string, value: [number, number, number]) => mats[key].value.set(value[0], value[1], value[2]);
  set("uTop", p.skyTop);
  set("uMid", p.skyMid);
  set("uHorizon", p.horizon);
  set("uNear", p.waterNear);
  set("uFar", p.waterFar);
  set("uGlint", p.glint);
  set("uMoon", p.moon);
  set("uStar", p.moon);
}

function buildScene(): void {
  const host = rootEl.value;
  if (!host || !THREE) return;
  renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "low-power" });
  renderer.setClearColor(0x060a20, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.className = "sea-canvas";
  host.appendChild(renderer.domElement);

  scene = new THREE.Scene();
  camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10);
  camera.position.set(0, 0, 5);
  camera.lookAt(0, 0, 0);

  mats = {
    uTop: { value: new THREE.Vector3() },
    uMid: { value: new THREE.Vector3() },
    uHorizon: { value: new THREE.Vector3() },
    uNear: { value: new THREE.Vector3() },
    uFar: { value: new THREE.Vector3() },
    uGlint: { value: new THREE.Vector3() },
    uMoon: { value: new THREE.Vector3() },
    uStar: { value: new THREE.Vector3() },
  };

  const skyMat = new THREE.ShaderMaterial({
    uniforms: { uTop: mats.uTop, uMid: mats.uMid, uHorizon: mats.uHorizon, uHorizonY: { value: HORIZON } },
    vertexShader: VERT,
    fragmentShader: FRAG_SKY,
    depthTest: false,
    depthWrite: false,
  });
  skyMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), skyMat);
  skyMesh.scale.set(1.7, 1.5, 1);
  scene.add(skyMesh);

  const starCount = 150;
  const starGeo = new THREE.BufferGeometry();
  const pos = new Float32Array(starCount * 3);
  const phase = new Float32Array(starCount);
  const size = new Float32Array(starCount);
  const tint = new Float32Array(starCount * 3);
  let seed = 1234567;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  for (let i = 0; i < starCount; i += 1) {
    pos[i * 3] = (rand() * 2 - 1) * 1.45;
    pos[i * 3 + 1] = HORIZON + 0.05 + rand() * 1.4;
    pos[i * 3 + 2] = 0;
    phase[i] = rand();
    size[i] = 1.3 + Math.pow(rand(), 3) * 3.4;
    const warm = rand();
    tint[i * 3] = 0.86 + warm * 0.14;
    tint[i * 3 + 1] = 0.9 + (1 - warm) * 0.08;
    tint[i * 3 + 2] = 1.0;
  }
  starGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(phase, 1));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(size, 1));
  starGeo.setAttribute("aTint", new THREE.BufferAttribute(tint, 3));
  const starMat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uMotion: { value: 1 }, uPixel: { value: 1 }, uStar: mats.uStar },
    vertexShader: VERT_STARS,
    fragmentShader: FRAG_STARS,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  starPoints = new THREE.Points(starGeo, starMat);
  starPoints.frustumCulled = false;
  scene.add(starPoints);

  const moonMat = new THREE.ShaderMaterial({
    uniforms: {
      uMoon: mats.uMoon,
      uHorizon: mats.uHorizon,
      uTime: { value: 0 },
      uMotion: { value: 1 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG_MOON,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  moonMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), moonMat);
  moonMesh.scale.set(1.2, 1.7, 1);
  scene.add(moonMesh);

  const waterMat = new THREE.ShaderMaterial({
    uniforms: {
      uNear: mats.uNear,
      uFar: mats.uFar,
      uGlint: mats.uGlint,
      uMoon: mats.uMoon,
      uHorizon: mats.uHorizon,
      uTime: { value: 0 },
      uMotion: { value: 1 },
      uAspect: { value: 16 / 9 },
      uMoonU: { value: 0.5 },
      uHorizonV: { value: 0.5 },
    },
    vertexShader: VERT,
    fragmentShader: FRAG_WATER,
    depthTest: false,
    depthWrite: false,
  });
  waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), waterMat);
  scene.add(waterMesh);

  scene.userData.mats = {
    sky: skyMat,
    star: starMat,
    moon: moonMat,
    water: waterMat,
  };

  current = clonePalette(PALETTES[palette.value]);
  from = clonePalette(current);
  target = clonePalette(current);
  mixT = 1;
  setPaletteUniforms(current);
  resize();
}

function resize(): void {
  const host = rootEl.value;
  if (!host || !renderer || !scene) return;
  const w = Math.max(1, host.clientWidth);
  const h = Math.max(1, host.clientHeight);
  const aspect = w / h;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25));
  renderer.setSize(w, h, false);
  const shaders = scene.userData.mats as Any;
  shaders.water.uniforms.uAspect.value = aspect;
  shaders.star.uniforms.uPixel.value = Math.max(1, h / 900);

  // moon: upper right, kept inside narrow screens; x scale is divided by the
  // aspect so the disc stays round on wide screens.
  const moonX = Math.min(0.6, 0.46 * aspect + 0.12);
  const moonY = Math.min(0.76, 0.3 * aspect + 0.24);
  moonMesh.scale.set(1.7 / Math.max(0.6, aspect), 1.7, 1);
  moonMesh.position.set(moonX, moonY, 0);

  // water: top edge a little above the horizon so parallax never shows a gap
  const top = HORIZON + 0.12;
  const bottom = -1.4;
  const waterH = top - bottom;
  waterMesh.scale.set(1.7, waterH / 2, 1);
  waterMesh.position.set(0, (top + bottom) / 2, 0);
  shaders.water.uniforms.uHorizonV.value = (HORIZON - waterMesh.position.y) / waterH + 0.5;
  updateMoonU();
}

function updateMoonU(): void {
  if (!scene || !waterMesh || !moonMesh) return;
  const shaders = scene.userData.mats as Any;
  shaders.water.uniforms.uMoonU.value = (moonMesh.position.x - waterMesh.position.x) / (waterMesh.scale.x / 2) / 2 + 0.5;
}

function renderOnce(): void {
  if (!renderer || !scene || !camera) return;
  renderer.render(scene, camera);
}

function loopActive(): boolean {
  return !disposed && visible && pageVisible && Boolean(renderer) && props.motion;
}
function startLoop(): void {
  if (raf || !loopActive()) return;
  lastNow = performance.now();
  raf = requestAnimationFrame(frame);
}
function stopLoop(): void {
  if (raf) cancelAnimationFrame(raf);
  raf = 0;
}
function updateLoop(): void {
  if (loopActive()) startLoop();
  else stopLoop();
}

function applyScene(now: number, withMotion: boolean): void {
  const shaders = scene.userData.mats as Any;
  shaders.star.uniforms.uTime.value = withMotion ? time : 12.3;
  shaders.moon.uniforms.uTime.value = withMotion ? time : 12.3;
  shaders.water.uniforms.uTime.value = withMotion ? time : 12.3;
  shaders.star.uniforms.uMotion.value = withMotion ? 1 : 0;
  shaders.moon.uniforms.uMotion.value = withMotion ? 1 : 0;
  shaders.water.uniforms.uMotion.value = withMotion ? 1 : 0;
  const px = withMotion ? parallaxX : 0;
  const py = withMotion ? parallaxY : 0;
  skyMesh.position.set(px * 0.014, py * -0.008, 0);
  starPoints.position.set(px * 0.03, py * -0.016, 0);
  const liveAspect = (rootEl.value?.clientWidth || 16) / Math.max(1, rootEl.value?.clientHeight || 9);
  moonMesh.position.x = Math.min(0.6, 0.46 * liveAspect + 0.12) + px * 0.055;
  moonMesh.position.y = Math.min(0.76, 0.3 * liveAspect + 0.24) + py * -0.03;
  waterMesh.position.x = px * 0.085;
  waterMesh.position.y = (waterMesh.userData.baseY ?? waterMesh.position.y) + py * -0.03;
  updateMoonU();
  void now;
}

function frame(now: number): void {
  raf = 0;
  if (!loopActive()) return;
  const dt = Math.min(0.06, Math.max(0.001, (now - lastNow) / 1000));
  lastNow = now;
  time += dt;
  parallaxX += (targetX - parallaxX) * Math.min(1, dt * 2.2);
  parallaxY += (targetY - parallaxY) * Math.min(1, dt * 2.2);
  if (mixT < 1) {
    mixT = Math.min(1, mixT + dt / 2.0);
    const k = mixT * mixT * (3 - 2 * mixT);
    current = lerpPalette(from, target, k);
    setPaletteUniforms(current);
  }
  applyScene(now, true);
  renderOnce();
  raf = requestAnimationFrame(frame);
}

function renderStill(): void {
  if (!renderer || !scene) return;
  if (mixT < 1) {
    current = clonePalette(target);
    mixT = 1;
    setPaletteUniforms(current);
  }
  targetX = 0;
  targetY = 0;
  parallaxX = 0;
  parallaxY = 0;
  applyScene(0, false);
  renderOnce();
}

function onPointer(event: PointerEvent): void {
  if (!props.motion) return;
  const w = window.innerWidth || 1;
  const h = window.innerHeight || 1;
  targetX = (event.clientX / w) * 2 - 1;
  targetY = (event.clientY / h) * 2 - 1;
}

function onVisibility(): void {
  pageVisible = document.visibilityState !== "hidden";
  updateLoop();
}

function setMood(next: SeaMood): void {
  cssMood.value = next;
  if (next === palette.value && mixT >= 1) return;
  palette.value = next;
  if (!renderer) return;
  if (!props.motion) {
    current = clonePalette(PALETTES[next]);
    from = clonePalette(current);
    target = clonePalette(current);
    mixT = 1;
    setPaletteUniforms(current);
    renderStill();
  } else {
    from = clonePalette(current);
    target = clonePalette(PALETTES[next]);
    mixT = 0;
    updateLoop();
  }
}

watch(
  () => props.mood,
  (next) => setMood(next),
);

watch(
  () => props.motion,
  (on) => {
    if (!renderer) return;
    if (on) updateLoop();
    else {
      stopLoop();
      renderStill();
    }
  },
);

onMounted(async () => {
  pageVisible = document.visibilityState !== "hidden";
  webgl2.value = detectWebGL2();
  if (!webgl2.value) return;
  try {
    THREE = await import("three");
    if (disposed) return;
    buildScene();
  } catch {
    webgl2.value = false;
    return;
  }
  window.addEventListener("pointermove", onPointer, { passive: true });
  document.addEventListener("visibilitychange", onVisibility);
  if (rootEl.value) {
    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        resize();
        waterMesh.userData.baseY = waterMesh.position.y;
        if (!props.motion) renderStill();
      });
      resizeObserver.observe(rootEl.value);
    }
    if (typeof IntersectionObserver !== "undefined") {
      intersectionObserver = new IntersectionObserver(
        (entries) => {
          visible = entries.some((entry) => entry.isIntersecting);
          updateLoop();
        },
        { threshold: 0.01 },
      );
      intersectionObserver.observe(rootEl.value);
    }
  }
  resize();
  waterMesh.userData.baseY = waterMesh.position.y;
  setMood(props.mood);
  updateLoop();
  if (!props.motion) renderStill();
});

onBeforeUnmount(() => {
  disposed = true;
  stopLoop();
  window.removeEventListener("pointermove", onPointer);
  document.removeEventListener("visibilitychange", onVisibility);
  resizeObserver?.disconnect();
  intersectionObserver?.disconnect();
  if (renderer) {
    renderer.dispose();
    renderer.domElement.remove();
    renderer = null;
  }
  scene = null;
  camera = null;
  mats = null;
});
</script>

<template>
  <div
    ref="rootEl"
    class="sea"
    :class="{ 'is-css': !webgl2 }"
    :style="!webgl2 ? { background: CSS_MOOD[cssMood] } : undefined"
    aria-hidden="true"
  >
    <template v-if="!webgl2">
      <span class="sea-css-moon" :class="`mood-${cssMood}`"></span>
      <span class="sea-css-water"></span>
    </template>
  </div>
</template>

<style scoped>
.sea {
  position: absolute;
  inset: 0;
  overflow: hidden;
  z-index: 0;
  pointer-events: none;
  background: #060a20;
}
.sea :deep(.sea-canvas) {
  display: block;
  width: 100%;
  height: 100%;
}
.sea.is-css {
  background-size: 100% 100%;
}
.sea-css-moon {
  position: absolute;
  right: 12%;
  top: 9%;
  width: min(18vw, 140px);
  aspect-ratio: 1;
  border-radius: 50%;
  background: radial-gradient(circle at 40% 38%, #fffdf4 0 42%, #e9ecfb 58%, #fbf6ea 100%);
  box-shadow: 0 0 60px 24px rgba(251, 246, 234, 0.28);
}
.sea-css-moon.mood-pink {
  background: radial-gradient(circle at 40% 38%, #fff6ec 0 42%, #ffe0d0 60%, #ffe9d6 100%);
  box-shadow: 0 0 60px 24px rgba(248, 188, 198, 0.3);
}
.sea-css-moon.mood-teal {
  background: radial-gradient(circle at 40% 38%, #f4fffc 0 42%, #c9f4ee 60%, #e8fff9 100%);
  box-shadow: 0 0 60px 24px rgba(99, 205, 196, 0.28);
}
.sea-css-water {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  height: 42%;
  background: repeating-linear-gradient(180deg, rgba(251, 246, 234, 0.08) 0 2px, transparent 2px 14px);
  opacity: 0.8;
}
</style>
