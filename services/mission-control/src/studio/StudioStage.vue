<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";
import { VRMUtils } from "@pixiv/three-vrm";
import { loadCharacter, type CharacterAudit, type LoadedCharacter } from "./load-character.ts";

import lod0Url from "../../../../assets/studio/mannequin/mannequin-lod0.glb?url";
import lod1Url from "../../../../assets/studio/mannequin/mannequin-lod1.glb?url";
import lod2Url from "../../../../assets/studio/mannequin/mannequin-lod2.glb?url";

const props = defineProps<{ motion: boolean; source?: { url: string; label: string } | null }>();
const emit = defineEmits<{ audit: [CharacterAudit | null]; fps: [number | null] }>();

const LODS = [
  { label: "LOD0 · 6,400", url: lod0Url },
  { label: "LOD1 · 3,200", url: lod1Url },
  { label: "LOD2 · 1,600", url: lod2Url },
];

const host = ref<HTMLDivElement | null>(null);
const lod = ref(0);
const audit = ref<CharacterAudit | null>(null);
const status = ref<"idle" | "loading" | "ready" | "error">("idle");
const failure = ref("");
const fps = ref<number | null>(null);

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let figure: THREE.Group | null = null;
let observer: ResizeObserver | null = null;
let raf = 0;
let frames = 0;
let sampleStart = 0;
let disposed = false;
let loadSequence = 0;

function disposeLoaded(loaded: LoadedCharacter) {
  VRMUtils.deepDispose(loaded.scene);
}

function disposeFigure() {
  if (!figure) return;
  if (scene) scene.remove(figure);
  VRMUtils.deepDispose(figure);
  figure = null;
}

async function loadUrl(url: string) {
  const request = ++loadSequence;
  status.value = "loading";
  failure.value = "";
  fps.value = null;
  emit("fps", null);
  disposeFigure();
  try {
    const loaded = await loadCharacter(url, { restrictResources: Boolean(props.source) });
    if (disposed || request !== loadSequence) {
      disposeLoaded(loaded);
      return;
    }
    figure = loaded.scene;
    figure.name = "StudioMannequin";
    scene?.add(figure);
    audit.value = loaded.audit;
    emit("audit", loaded.audit);
    status.value = "ready";
    draw(performance.now());
    if (props.motion) startLoop();
  } catch (error) {
    if (request !== loadSequence) return;
    audit.value = null;
    emit("audit", null);
    status.value = "error";
    const message = error instanceof Error ? error.message : String(error);
    const outside = /outside resource/i.test(message);
    failure.value = props.source && !outside && /JSON|Unexpected token|glTF|magic|parse/i.test(message)
      ? "This file is not a valid GLB or VRM."
      : message;
  }
}

async function showLod(index: number) {
  lod.value = index;
  await loadUrl(LODS[index].url);
}

function draw(time: number) {
  if (!renderer || !scene || !camera) return;
  if (props.motion && figure) figure.rotation.y = (time / 1000) * 0.25;
  renderer.render(scene, camera);
  if (host.value) {
    host.value.dataset.triangles = String(renderer.info.render.triangles);
    host.value.dataset.drawCalls = String(renderer.info.render.calls);
  }
}

function loop(time: number) {
  draw(time);
  frames += 1;
  if (!sampleStart) sampleStart = time;
  const elapsed = time - sampleStart;
  if (elapsed > 2000) {
    // The tab was hidden or the device slept. Start a new sample window.
    frames = 0;
    sampleStart = time;
  } else if (elapsed >= 1000) {
    fps.value = Math.round((frames * 1000) / elapsed);
    emit("fps", fps.value);
    frames = 0;
    sampleStart = time;
  }
  raf = requestAnimationFrame(loop);
}

function startLoop() {
  cancelAnimationFrame(raf);
  frames = 0;
  sampleStart = 0;
  raf = requestAnimationFrame(loop);
}

function build() {
  const el = host.value;
  if (!el) return;

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1013);

  const width = Math.max(el.clientWidth, 1);
  const height = Math.max(el.clientHeight, 1);
  camera = new THREE.PerspectiveCamera(32, width / height, 0.1, 60);
  camera.position.set(1.75, 1.45, 2.45);
  camera.lookAt(0, 0.98, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.1;
  el.appendChild(renderer.domElement);

  scene.add(new THREE.HemisphereLight(0x9fd8ff, 0x0a1418, 1.5));
  const key = new THREE.DirectionalLight(0xbfe8ff, 2.7);
  key.position.set(2.5, 4, 3.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight(0xdff3ff, 0.9);
  fill.position.set(0, 1.8, 5);
  scene.add(fill);
  const rim = new THREE.DirectionalLight(0xffc44d, 1.2);
  rim.position.set(-3, 2.5, -3);
  scene.add(rim);

  const grid = new THREE.GridHelper(7, 28, 0x2f7f92, 0x16323a);
  grid.position.y = 0.001;
  scene.add(grid);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(0.55, 0.62, 0.08, 48),
    new THREE.MeshStandardMaterial({ color: 0x0d1519, metalness: 0.8, roughness: 0.35 }),
  );
  pedestal.position.y = 0.04;
  scene.add(pedestal);

  observer = new ResizeObserver(() => {
    if (!renderer || !camera || !host.value) return;
    const nextWidth = Math.max(host.value.clientWidth, 1);
    const nextHeight = Math.max(host.value.clientHeight, 1);
    renderer.setSize(nextWidth, nextHeight);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    draw(performance.now());
  });
  observer.observe(el);

  void showLod(0);
}

watch(
  () => props.source,
  (source) => {
    if (source) {
      lod.value = -1;
      void loadUrl(source.url);
    } else {
      void showLod(0);
    }
  },
);

watch(
  () => props.motion,
  (on) => {
    cancelAnimationFrame(raf);
    if (on) startLoop();
    else {
      fps.value = null;
      emit("fps", null);
      draw(performance.now());
    }
  },
);

onMounted(build);

onBeforeUnmount(() => {
  disposed = true;
  loadSequence += 1;
  cancelAnimationFrame(raf);
  observer?.disconnect();
  disposeFigure();
  renderer?.dispose();
  renderer?.domElement.remove();
  renderer = null;
  scene = null;
  camera = null;
  observer = null;
});
</script>

<template>
  <div class="studio-stage">
    <div ref="host" class="studio-canvas" role="img" aria-label="Character loaded from a GLB or VRM file"></div>
    <div class="studio-plate">
      {{ props.source ? "LOCAL PREVIEW" : "RIG FIXTURE · NOT AN AVATAR" }}
    </div>
    <div class="studio-load" v-if="status === 'loading'">Loading the file…</div>
    <div class="studio-fail" v-if="status === 'error'">{{ failure }}</div>
    <div class="studio-lods" v-if="!props.source" role="group" aria-label="Level of detail">
      <button
        v-for="(entry, index) in LODS"
        :key="entry.url"
        class="badge"
        :class="lod === index ? 'pass' : 'info'"
        :aria-pressed="lod === index"
        @click="showLod(index)"
      >
        {{ entry.label }}
      </button>
    </div>
  </div>
</template>

<style scoped>
.studio-stage {
  position: relative;
  height: 460px;
  border-radius: 10px;
  overflow: hidden;
  background: #0b1013;
}
.studio-canvas {
  width: 100%;
  height: 100%;
}
.studio-plate {
  position: absolute;
  left: 14px;
  top: 12px;
  padding: 4px 8px;
  background: rgba(7, 12, 15, 0.82);
  border: 1px solid rgba(255, 196, 77, 0.45);
  border-radius: 999px;
  color: #ffc44d;
  font-size: 0.66rem;
  letter-spacing: 0.12em;
  pointer-events: none;
}
.studio-load,
.studio-fail {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 20px;
  color: #bfe2e6;
  font-size: 0.9rem;
  background: rgba(7, 12, 15, 0.7);
  text-align: center;
}
.studio-fail {
  color: #ffb4a8;
}
.studio-lods {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  gap: 6px;
  flex-wrap: wrap;
}
.studio-lods button {
  border: 1px solid rgba(127, 212, 255, 0.35);
  cursor: pointer;
}
@media (max-width: 720px) {
  .studio-stage {
    height: 360px;
  }
}
</style>
