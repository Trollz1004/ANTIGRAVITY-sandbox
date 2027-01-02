<script setup lang="ts">
/**
 * Draws a row of still tiles from ONE look on one WebGL canvas, then releases
 * the canvas. Used by ?show=mouths|faces|eyes to prove every shape and face.
 */
import { computed, onBeforeUnmount, onMounted, ref } from "vue";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { loadLook } from "./looks/index.ts";
import type { LookHandle, MouthState } from "./looks/look.ts";
import type { ClaudiaFace, VisemeShape } from "./types.ts";
import { FACES_8, LOOK_LABELS, MOUTH_SHAPES_8, shapeLabel, type LookId } from "./looks/params.ts";

const props = withDefaults(
  defineProps<{
    look?: LookId;
    mode?: "mouths" | "faces" | "eyes";
  }>(),
  { look: "realistic", mode: "mouths" },
);

const tiles = ref<Array<{ label: string; src: string }>>([]);
const state = ref<"drawing" | "done" | "nowebgl">("drawing");
const error = ref("");
let disposed = false;
let handle: LookHandle | null = null;
let renderer: THREE.WebGLRenderer | null = null;

const MODE_TITLE: Record<string, string> = {
  mouths: "8 mouth shapes",
  faces: "8 faces",
  eyes: "Eyes open and eyes shut",
};

const heading = computed(() => `${MODE_TITLE[props.mode]} — ${LOOK_LABELS[props.look]}`);

interface Tile {
  label: string;
  mouth?: MouthState;
  face?: ClaudiaFace;
  blink?: number;
  signText?: string;
}

function tileList(): Tile[] {
  if (props.mode === "mouths") {
    return MOUTH_SHAPES_8.map((shape) => ({
      label: shapeLabel(shape as VisemeShape),
      mouth: { shape: shape as VisemeShape, weight: 1 },
      face: "calm" as ClaudiaFace,
      signText: "HI!",
    }));
  }
  if (props.mode === "faces") {
    return FACES_8.map((face) => ({
      label: face.charAt(0).toUpperCase() + face.slice(1),
      face,
      mouth: { shape: "rest" as VisemeShape, weight: 0 },
      signText: "HI!",
    }));
  }
  return [
    { label: "Eyes open", blink: 0, face: "calm" as ClaudiaFace, mouth: { shape: "rest" as VisemeShape, weight: 0 } },
    { label: "Eyes shut", blink: 1, face: "calm" as ClaudiaFace, mouth: { shape: "rest" as VisemeShape, weight: 0 } },
  ];
}

function framing(): { cx: number; cy: number; height: number; width: number } {
  if (props.mode === "mouths") {
    if (props.look === "fire") return { cx: 0, cy: 1.62, height: 1.4, width: 1.6 };
    if (props.look === "redhair") return { cx: 0.02, cy: 1.56, height: 1.02, width: 1.18 };
    return { cx: 0, cy: 1.47, height: 0.48, width: 0.48 };
  }
  if (props.mode === "faces") {
    if (props.look === "fire") return { cx: 0, cy: 1.66, height: 1.75, width: 1.65 };
    return { cx: 0, cy: 1.5, height: 0.6, width: 0.6 };
  }
  return { cx: 0, cy: 1.545, height: 0.32, width: 0.32 };
}

async function draw(): Promise<void> {
  const canvas = document.createElement("canvas");
  let context: WebGL2RenderingContext | null = null;
  try {
    context = canvas.getContext("webgl2", { antialias: true, preserveDrawingBuffer: true });
  } catch {
    context = null;
  }
  if (!context) {
    state.value = "nowebgl";
    return;
  }
  const size = 384;
  renderer = new THREE.WebGLRenderer({ canvas, context, antialias: true, alpha: false });
  renderer.setPixelRatio(1);
  renderer.setSize(size, size, false);
  renderer.setClearColor(0x0b1030, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0b1030);
  try {
    const pmrem = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    const env = pmrem.fromScene(room, 0.04).texture;
    scene.environment = env;
    scene.environmentIntensity = 0.55;
    room.dispose();
    pmrem.dispose();
  } catch {
    // optional
  }
  scene.add(new THREE.HemisphereLight(0xdbe6ff, 0x2a2350, 0.32));

  handle = await loadLook(props.look);
  if (disposed) {
    handle.dispose();
    return;
  }
  scene.add(handle.object);
  renderer.toneMapping = handle.toneMapping ?? THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = handle.toneMappingExposure ?? 1.08;
  if (handle.environmentIntensity !== undefined) scene.environmentIntensity = handle.environmentIntensity;
  renderer.shadowMap.enabled = Boolean(handle.shadows);
  if (handle.shadows) renderer.shadowMap.type = THREE.PCFShadowMap;

  const FOV = 26;
  const camera = new THREE.PerspectiveCamera(FOV, 1, 0.05, 60);
  const frame = framing();
  const tan = Math.tan(((FOV / 2) * Math.PI) / 180);
  const dist = Math.max(frame.height / 2 / tan, frame.width / 2 / tan) * 1.06;
  const pixelsPerUnit = size / (2 * tan * dist);
  camera.position.set(frame.cx, frame.cy + 0.01, dist);
  camera.lookAt(frame.cx, frame.cy, 0);

  const out: Array<{ label: string; src: string }> = [];
  const list = tileList();
  let time = 1.2;
  for (const tile of list) {
    time += 0.4;
    handle.update({
      time,
      mouth: tile.mouth ?? { shape: "rest", weight: 0 },
      face: tile.face ?? "calm",
      mood: "work",
      speaking: false,
      motion: false,
      lookAt: null,
      signText: tile.signText ?? "HI!",
      forceMouth: tile.mouth,
      forceFace: tile.face,
      blinkOverride: tile.blink,
      hideSign: props.look === "redhair" && props.mode === "mouths",
      pixelsPerUnit,
      focusDist: dist,
    });
    renderer.render(scene, camera);
    out.push({ label: tile.label, src: canvas.toDataURL("image/jpeg", 0.9) });
  }
  tiles.value = out;
  state.value = "done";
}

onMounted(() => {
  void draw().catch((err) => {
    error.value = String((err as Error)?.message ?? err);
    state.value = "nowebgl";
  });
});

onBeforeUnmount(() => {
  disposed = true;
  if (handle) {
    handle.dispose();
    handle = null;
  }
  if (renderer) {
    renderer.dispose();
    renderer = null;
  }
});
</script>

<template>
  <section class="lookrow" :class="[`mode-${mode}`, `look-${look}`]" :aria-label="heading">
    <h2>{{ heading }}</h2>
    <p v-if="state === 'drawing'" class="lookrow-note">Drawing…</p>
    <p v-else-if="state === 'nowebgl'" class="lookrow-note">
      3D is off on this PC, so these tiles could not be drawn. {{ error }}
    </p>
    <div v-else class="lookrow-tiles">
      <figure v-for="tile in tiles" :key="tile.label" class="lookrow-tile">
        <img :src="tile.src" :alt="`${LOOK_LABELS[look]}: ${tile.label}`" draggable="false" />
        <figcaption>{{ tile.label }}</figcaption>
      </figure>
    </div>
  </section>
</template>

<style scoped>
.lookrow {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.lookrow h2 {
  margin: 0;
  font-size: 24px;
  color: #fbf6ea;
}
.lookrow-note {
  margin: 0;
  font-size: 20px;
  color: #d9def5;
}
.lookrow-tiles {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
}
.lookrow-tile {
  min-width: 0;
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  align-items: stretch;
}
.lookrow-tile img {
  width: 100%;
  aspect-ratio: 1;
  object-fit: cover;
  border-radius: 14px;
  border: 2px solid rgba(251, 246, 234, 0.24);
  background: #0b1030;
  display: block;
}
.lookrow-tile figcaption {
  align-self: center;
  max-width: 100%;
  padding: 3px 12px;
  border-radius: 999px;
  background: rgba(7, 11, 30, 0.82);
  border: 1px solid rgba(251, 246, 234, 0.18);
  font-size: 18px;
  line-height: 1.2;
  color: #fbf6ea;
  font-weight: 700;
  text-align: center;
}
.lookrow.mode-eyes .lookrow-tiles {
  display: flex;
  flex-wrap: nowrap;
  gap: 12px;
  overflow-x: auto;
}
.lookrow.mode-eyes .lookrow-tile {
  flex: 0 0 auto;
  width: min(420px, 46vw);
}
.lookrow.mode-eyes .lookrow-tile figcaption {
  font-size: 22px;
}
@media (max-width: 760px) {
  .lookrow-tiles {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px;
  }
  .lookrow.mode-eyes .lookrow-tiles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    overflow: visible;
  }
  .lookrow.mode-eyes .lookrow-tile {
    width: auto;
  }
}
</style>
