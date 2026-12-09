<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";
import { claudiaSheet, materialColor } from "../characters/sheet.ts";

const props = withDefaults(defineProps<{ motion?: boolean }>(), { motion: true });
const host = ref<HTMLDivElement | null>(null);

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let observer: ResizeObserver | null = null;
let raf = 0;

let figure: THREE.Group | null = null;
let head: THREE.Group | null = null;
let eyeLeft: THREE.Mesh | null = null;
let eyeRight: THREE.Mesh | null = null;
let scanA: THREE.Mesh | null = null;
let scanB: THREE.Mesh | null = null;
let motes: THREE.Points | null = null;
let ringGroup: THREE.Group | null = null;
let tabletBars: THREE.Mesh[] = [];

const pointer = { x: 0, y: 0 };
const eased = { x: 0, y: 0 };

// Colours come from Claudia's character sheet, not from this component.
const COAT = materialColor(claudiaSheet, "coat", "#27515f");
const COAT_LIGHT = materialColor(claudiaSheet, "coatLight", "#356a7a");
const COAT_DARK = materialColor(claudiaSheet, "coatDark", "#18343e");
const SHELL = materialColor(claudiaSheet, "shell", "#bfe2e6");
const VISOR = materialColor(claudiaSheet, "visor", "#06141b");
const CYAN = materialColor(claudiaSheet, "cyan", "#7fd4ff");
const AMBER = materialColor(claudiaSheet, "amber", "#ffc44d");

function standard(color: number, extra: THREE.MeshStandardMaterialParameters = {}) {
  return new THREE.MeshStandardMaterial({ color, metalness: 0.45, roughness: 0.42, ...extra });
}

function put(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function buildFigure(root: THREE.Group) {
  const coat = standard(COAT, { emissive: 0x0a2f3a, emissiveIntensity: 0.4, metalness: 0.5 });
  const coatLight = standard(COAT_LIGHT, { emissive: 0x103845, emissiveIntensity: 0.35 });
  const coatDark = standard(COAT_DARK, { metalness: 0.6, roughness: 0.38 });
  const shell = standard(SHELL, { metalness: 0.6, roughness: 0.3, emissive: 0x1c4d58, emissiveIntensity: 0.4 });
  const visor = standard(VISOR, { metalness: 0.75, roughness: 0.16 });
  const glow = new THREE.MeshBasicMaterial({ color: CYAN });
  const amber = new THREE.MeshBasicMaterial({ color: AMBER });

  figure = new THREE.Group();
  root.add(figure);

  // Boots and legs stay fully covered: this is a long coat and trousers, no skin.
  for (const side of [-1, 1]) {
    const boot = put(
      figure,
      new THREE.BoxGeometry(0.24, 0.16, 0.38),
      coatDark,
      side * 0.2,
      0.09,
      0.05,
    );
    boot.rotation.y = side * 0.04;
    put(figure, new THREE.BoxGeometry(0.24, 0.018, 0.07), amber, side * 0.2, 0.035, 0.22);
    put(
      figure,
      new THREE.CapsuleGeometry(0.088, 0.82, 6, 14),
      coatDark,
      side * 0.2,
      0.58,
      0,
    );
    put(figure, new THREE.TorusGeometry(0.09, 0.011, 8, 20), glow, side * 0.2, 0.98, 0).rotation.x =
      Math.PI / 2;
  }

  // Hips, then the coat skirt that reaches mid-thigh.
  put(figure, new THREE.SphereGeometry(0.28, 28, 18), coat, 0, 1.16, 0).scale.set(1.15, 0.72, 0.82);
  const skirt = put(
    figure,
    new THREE.CylinderGeometry(0.41, 0.49, 0.94, 48, 1, true),
    coat,
    0,
    1.22,
    0,
  );
  (skirt.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;

  // Torso: shoulders wider than the waist, high collar, two lapels.
  put(figure, new THREE.CylinderGeometry(0.5, 0.36, 0.64, 40), coatLight, 0, 1.98, 0);
  put(figure, new THREE.SphereGeometry(0.16, 22, 16), coat, -0.46, 2.26, 0).scale.set(1.1, 0.72, 0.9);
  put(figure, new THREE.SphereGeometry(0.16, 22, 16), coat, 0.46, 2.26, 0).scale.set(1.1, 0.72, 0.9);
  const collar = put(figure, new THREE.CylinderGeometry(0.25, 0.29, 0.14, 32, 1, true), coatDark, 0, 2.41, 0);
  (collar.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;

  for (const side of [-1, 1]) {
    const lapel = put(figure, new THREE.BoxGeometry(0.09, 0.42, 0.025), coatLight, side * 0.115, 2.12, 0.4);
    lapel.rotation.z = side * 0.32;
  }

  // Belt, badge and a chest seam.
  put(figure, new THREE.TorusGeometry(0.375, 0.014, 8, 40), amber, 0, 1.69, 0).rotation.x = Math.PI / 2;
  put(figure, new THREE.CylinderGeometry(0.06, 0.06, 0.02, 24), amber, 0, 2.14, 0.462).rotation.x =
    Math.PI / 2;
  put(figure, new THREE.CylinderGeometry(0.02, 0.02, 0.02, 16), glow, 0, 2.14, 0.474).rotation.x =
    Math.PI / 2;

  // Arms: long sleeves angled in to a two-handed operator tablet.
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Vector3(side * 0.48, 2.24, 0);
    const elbow = new THREE.Vector3(side * 0.55, 1.8, 0.02);
    const hand = new THREE.Vector3(side * 0.235, 1.45, 0.39);
    put(figure, new THREE.SphereGeometry(0.13, 20, 14), coat, shoulder.x, shoulder.y, shoulder.z).scale.set(
      1,
      0.82,
      1,
    );
    const upperDir = elbow.clone().sub(shoulder);
    const upper = put(
      figure,
      new THREE.CapsuleGeometry(0.095, upperDir.length() - 0.19, 6, 14),
      coat,
      (shoulder.x + elbow.x) / 2,
      (shoulder.y + elbow.y) / 2,
      (shoulder.z + elbow.z) / 2,
    );
    upper.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), upperDir.normalize());
    const foreDir = hand.clone().sub(elbow);
    const fore = put(
      figure,
      new THREE.CapsuleGeometry(0.078, foreDir.length() - 0.156, 6, 14),
      coatLight,
      (elbow.x + hand.x) / 2,
      (elbow.y + hand.y) / 2,
      (elbow.z + hand.z) / 2,
    );
    fore.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), foreDir.normalize());
    put(figure, new THREE.SphereGeometry(0.094, 18, 14), coatDark, hand.x, hand.y, hand.z);
  }

  // Neck and head. The head is a smooth machine shell with a visor and a headset.
  put(figure, new THREE.CylinderGeometry(0.09, 0.105, 0.14, 20), coatDark, 0, 2.4, 0);
  head = new THREE.Group();
  head.position.set(0, 2.66, 0);
  figure.add(head);

  const skull = put(head, new THREE.IcosahedronGeometry(0.31, 3), shell, 0, 0, 0);
  skull.scale.set(0.92, 1.02, 0.9);

  // Visor band, two soft eyes and a small smile: friendly, not a human face.
  put(head, new THREE.BoxGeometry(0.4, 0.145, 0.07), visor, 0, 0.03, 0.225);
  eyeLeft = put(head, new THREE.SphereGeometry(0.042, 18, 12), glow, -0.082, 0.045, 0.266);
  eyeRight = put(head, new THREE.SphereGeometry(0.042, 18, 12), glow, 0.082, 0.045, 0.266);
  const smile = put(head, new THREE.TorusGeometry(0.075, 0.007, 8, 30, Math.PI), amber, 0, -0.035, 0.263);
  smile.rotation.z = Math.PI;

  // Headset band and ear pods, in the house amber.
  put(head, new THREE.TorusGeometry(0.305, 0.014, 8, 40, Math.PI), amber, 0, 0, 0);
  for (const side of [-1, 1]) {
    const pod = put(head, new THREE.CylinderGeometry(0.055, 0.055, 0.05, 18), coatDark, side * 0.29, -0.02, 0.01);
    pod.rotation.z = Math.PI / 2;
    put(head, new THREE.TorusGeometry(0.055, 0.008, 8, 20), amber, side * 0.316, -0.02, 0.01).rotation.y =
      Math.PI / 2;
  }

  // A small operator tablet in her right hand. It is geometry, not a texture.
  const tablet = new THREE.Group();
  tablet.position.set(0, 1.5, 0.48);
  tablet.rotation.set(-0.35, 0, 0);
  figure.add(tablet);
  put(tablet, new THREE.BoxGeometry(0.46, 0.3, 0.022), coatDark, 0, 0, 0);
  put(tablet, new THREE.BoxGeometry(0.4, 0.24, 0.006), new THREE.MeshBasicMaterial({ color: 0x2a8fa8 }), 0, 0, 0.014);
  tabletBars = [];
  for (let index = 0; index < 3; index += 1) {
    const bar = put(
      tablet,
      new THREE.BoxGeometry(0.16 + index * 0.04, 0.014, 0.003),
      new THREE.MeshBasicMaterial({ color: CYAN }),
      -0.03,
      0.06 - index * 0.05,
      0.018,
    );
    tabletBars.push(bar);
  }

  // A bright hem and a front seam keep the long coat readable at stream size.
  put(figure, new THREE.TorusGeometry(0.49, 0.009, 8, 48), glow, 0, 0.75, 0).rotation.x = Math.PI / 2;
  put(figure, new THREE.BoxGeometry(0.016, 0.56, 0.012), amber, 0, 2.0, 0.478);

  // The hologram shell: rising motes and two scan rings, no cage of wires.
  const moteGeometry = new THREE.BufferGeometry();
  const count = 110;
  const positions = new Float32Array(count * 3);
  for (let index = 0; index < count; index += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.45 + Math.random() * 0.55;
    positions[index * 3] = Math.cos(angle) * radius;
    positions[index * 3 + 1] = 0.15 + Math.random() * 2.75;
    positions[index * 3 + 2] = Math.sin(angle) * radius;
  }
  moteGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  motes = new THREE.Points(
    moteGeometry,
    new THREE.PointsMaterial({ color: CYAN, size: 0.02, transparent: true, opacity: 0.55, depthWrite: false }),
  );
  root.add(motes);

  scanA = put(
    root,
    new THREE.TorusGeometry(0.62, 0.006, 8, 64),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.24, depthWrite: false }),
    0,
    0.5,
    0,
  );
  scanB = put(
    root,
    new THREE.TorusGeometry(0.56, 0.005, 8, 64),
    new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: 0.16, depthWrite: false }),
    0,
    1.7,
    0,
  );
  scanA.rotation.x = Math.PI / 2;
  scanB.rotation.x = Math.PI / 2;
}

function buildStage(root: THREE.Group) {
  put(
    root,
    new THREE.CylinderGeometry(1.62, 1.82, 0.26, 64),
    standard(0x0c1216, { metalness: 0.88, roughness: 0.32 }),
    0,
    -0.16,
    0,
  );

  put(
    root,
    new THREE.CylinderGeometry(1.48, 1.48, 0.05, 64),
    new THREE.MeshStandardMaterial({
      color: 0x0a2a34,
      emissive: 0x1f6f83,
      emissiveIntensity: 0.7,
      metalness: 0.6,
      roughness: 0.3,
    }),
    0,
    0,
    0,
  );

  const rim = put(
    root,
    new THREE.TorusGeometry(1.5, 0.018, 10, 120),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.55 }),
    0,
    0.04,
    0,
  );
  rim.rotation.x = Math.PI / 2;

  ringGroup = new THREE.Group();
  root.add(ringGroup);
  for (let index = 0; index < 3; index += 1) {
    const ring = put(
      ringGroup,
      new THREE.TorusGeometry(1.05 + index * 0.14, 0.007, 8, 110),
      new THREE.MeshBasicMaterial({
        color: index === 1 ? AMBER : CYAN,
        transparent: true,
        opacity: index === 1 ? 0.28 : 0.3,
        depthWrite: false,
      }),
      0,
      0.06,
      0,
    );
    ring.rotation.x = Math.PI / 2;
  }

  put(
    root,
    new THREE.TorusGeometry(2.1, 0.004, 8, 140),
    new THREE.MeshBasicMaterial({ color: CYAN, transparent: true, opacity: 0.12, depthWrite: false }),
    0,
    -0.02,
    0,
  ).rotation.x = Math.PI / 2;
}

function draw(time: number) {
  if (!renderer || !scene || !camera) return;
  const t = time / 1000;

  eased.x += (pointer.x - eased.x) * 0.06;
  eased.y += (pointer.y - eased.y) * 0.06;
  if (head) {
    head.rotation.y = Math.sin(t * 0.55) * 0.07 + eased.x * 0.2;
    head.rotation.x = Math.sin(t * 0.4) * 0.02 - eased.y * 0.08;
  }
  if (figure) figure.position.y = Math.sin(t * 0.9) * 0.012;
  if (eyeLeft && eyeRight) {
    const blinking = t % 4.4 > 4.24;
    eyeLeft.scale.y = blinking ? 0.12 : 1;
    eyeRight.scale.y = blinking ? 0.12 : 1;
  }
  if (ringGroup) ringGroup.rotation.y = t * 0.12;
  if (scanA && scanB) {
    scanA.position.y = 0.35 + ((t * 0.24) % 2.5);
    scanB.position.y = 0.35 + ((t * 0.24 + 1.25) % 2.5);
    (scanA.material as THREE.MeshBasicMaterial).opacity = 0.06 + Math.max(0, 1 - Math.abs((scanA.position.y - 1.5) / 1.3)) * 0.2;
    (scanB.material as THREE.MeshBasicMaterial).opacity = 0.05 + Math.max(0, 1 - Math.abs((scanB.position.y - 1.5) / 1.3)) * 0.13;
  }
  if (motes) {
    const positions = motes.geometry.getAttribute("position") as THREE.BufferAttribute;
    for (let index = 0; index < positions.count; index += 1) {
      let y = positions.getY(index) + 0.0018;
      if (y > 2.95) y = 0.12;
      positions.setY(index, y);
    }
    positions.needsUpdate = true;
  }
  tabletBars.forEach((bar, index) => {
    bar.scale.x = 0.82 + Math.sin(t * 1.4 + index) * 0.14;
  });

  renderer.render(scene, camera);

  // A read-only measurement for the proof set: the same numbers the renderer
  // just drew, without exposing the renderer itself.
  if (host.value && !host.value.dataset.triangles) {
    host.value.dataset.triangles = String(renderer.info.render.triangles);
    host.value.dataset.drawCalls = String(renderer.info.render.calls);
  }
}

function loop(time: number) {
  draw(time);
  raf = requestAnimationFrame(loop);
}

function build() {
  const el = host.value;
  if (!el) return;

  scene = new THREE.Scene();
  const width = el.clientWidth;
  const height = el.clientHeight;
  camera = new THREE.PerspectiveCamera(36, width / Math.max(height, 1), 0.1, 60);
  camera.position.set(0, 2.05, 7);
  camera.lookAt(0, 1.5, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(width, height);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.15;
  el.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0x9fd8ff, 1.1));
  const key = new THREE.PointLight(0x8fe3ff, 46, 24, 1.7);
  key.position.set(3.4, 5.2, 4.6);
  scene.add(key);
  const warm = new THREE.PointLight(0xffc44d, 24, 18, 2);
  warm.position.set(-4.2, 2.4, 2.6);
  scene.add(warm);
  const rim = new THREE.DirectionalLight(0x6fd0e8, 1.6);
  rim.position.set(-1, 3, -4);
  scene.add(rim);
  const face = new THREE.DirectionalLight(0xbfe8ff, 0.7);
  face.position.set(0, 2.6, 5);
  scene.add(face);

  const root = new THREE.Group();
  scene.add(root);
  buildStage(root);
  buildFigure(root);

  observer = new ResizeObserver(() => {
    if (!renderer || !camera || !host.value) return;
    const nextWidth = host.value.clientWidth;
    const nextHeight = Math.max(host.value.clientHeight, 1);
    renderer.setSize(nextWidth, nextHeight);
    camera.aspect = nextWidth / nextHeight;
    camera.updateProjectionMatrix();
    draw(performance.now());
  });
  observer.observe(el);

  renderer.domElement.addEventListener("pointermove", onPointerMove);
  renderer.domElement.addEventListener("pointerleave", onPointerLeave);

  draw(0);
  if (props.motion) raf = requestAnimationFrame(loop);
}

function onPointerMove(event: PointerEvent) {
  if (!props.motion || !renderer) return;
  const rect = renderer.domElement.getBoundingClientRect();
  pointer.x = ((event.clientX - rect.left) / rect.width) * 2 - 1;
  pointer.y = ((event.clientY - rect.top) / rect.height) * 2 - 1;
}

function onPointerLeave() {
  pointer.x = 0;
  pointer.y = 0;
}

onMounted(build);

watch(
  () => props.motion,
  (on) => {
    cancelAnimationFrame(raf);
    if (on) raf = requestAnimationFrame(loop);
    else draw(0);
  },
);

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  if (renderer) {
    renderer.domElement.removeEventListener("pointermove", onPointerMove);
    renderer.domElement.removeEventListener("pointerleave", onPointerLeave);
  }
  scene?.traverse((object) => {
    if (object instanceof THREE.Mesh || object instanceof THREE.Points) {
      object.geometry.dispose();
      const materials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of materials) material.dispose();
    }
  });
  renderer?.dispose();
  renderer?.domElement.remove();
  renderer = null;
  scene = null;
  camera = null;
  observer = null;
  figure = null;
  head = null;
  eyeLeft = null;
  eyeRight = null;
  scanA = null;
  scanB = null;
  motes = null;
  ringGroup = null;
  tabletBars = [];
});
</script>

<template>
  <div
    class="canvas-wrap claudia-stage"
    role="img"
    aria-label="Claudia, an original non-human holographic operator in a long coat, standing on a lit pedestal"
  >
    <div ref="host" class="claudia-canvas"></div>
    <div class="claudia-plate">
      <strong>CLAUDIA</strong>
      <span>Mission OS operator</span>
    </div>
    <div class="canvas-note">
      <span class="badge pass">all-audience</span>
      <span class="badge info">original · no external asset</span>
    </div>
  </div>
</template>

<style scoped>
.claudia-stage {
  height: 520px;
}
.claudia-canvas {
  width: 100%;
  height: 100%;
}
.claudia-plate {
  position: absolute;
  left: 18px;
  top: 16px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  pointer-events: none;
}
.claudia-plate strong {
  color: #eaf7ff;
  font-size: 1.5rem;
  letter-spacing: 0.2em;
}
.claudia-plate span {
  color: var(--text-dim);
  font-size: 0.82rem;
}
@media (max-width: 720px) {
  .claudia-stage {
    height: auto;
  }
  .claudia-canvas {
    height: 400px;
  }
  .claudia-plate strong {
    font-size: 1.2rem;
  }
  .claudia-stage .canvas-note {
    position: static;
    flex-wrap: wrap;
    padding: 10px 12px 14px;
  }
}
</style>
