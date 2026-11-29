<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";
import type { MemoryNode } from "../types";

const props = defineProps<{ nodes: MemoryNode[]; motion: boolean; selected: string | null }>();
const emit = defineEmits<{ select: [id: string] }>();

const host = ref<HTMLDivElement | null>(null);
let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let raf = 0;
let group: THREE.Group | null = null;
let observer: ResizeObserver | null = null;
const pickables: Array<{ mesh: THREE.Mesh; id: string }> = [];

const COLORS: Record<MemoryNode["state"], number> = {
  verified: 0x5ce6a0,
  blocked: 0xff9a94,
  partial: 0xffc44d,
  unverified: 0x8a90a0,
};

function draw() {
  if (renderer && scene && camera && group) {
    group.rotation.y += 0.0035;
    const pulse = 1 + Math.sin(performance.now() / 900) * 0.03;
    group.scale.setScalar(pulse);
    renderer.render(scene, camera);
  }
}

function loop() {
  draw();
  raf = requestAnimationFrame(loop);
}

function build() {
  const el = host.value;
  if (!el) return;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(45, el.clientWidth / Math.max(el.clientHeight, 1), 0.1, 100);
  camera.position.set(0, 0.6, 6.4);
  camera.lookAt(0, 0, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(el.clientWidth, el.clientHeight);
  el.appendChild(renderer.domElement);

  group = new THREE.Group();
  scene.add(group);

  scene.add(new THREE.AmbientLight(0x9fd8ff, 0.7));
  const key = new THREE.PointLight(0x7fd4ff, 60, 30);
  key.position.set(3, 4, 5);
  scene.add(key);
  const warm = new THREE.PointLight(0xffc44d, 26, 24);
  warm.position.set(-4, -2, 3);
  scene.add(warm);

  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1.15, 1),
    new THREE.MeshBasicMaterial({ color: 0x7fd4ff, wireframe: true, transparent: true, opacity: 0.55 }),
  );
  group.add(core);
  const shell = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.86, 0),
    new THREE.MeshStandardMaterial({
      color: 0x123a4a,
      emissive: 0x1d6f8c,
      emissiveIntensity: 0.7,
      metalness: 0.4,
      roughness: 0.35,
    }),
  );
  group.add(shell);

  for (const radius of [2.3, 3.05]) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius, 0.006, 8, 120),
      new THREE.MeshBasicMaterial({ color: 0x3f6a80, transparent: true, opacity: 0.55 }),
    );
    ring.rotation.x = Math.PI / 2.35;
    group.add(ring);
  }

  pickables.length = 0;
  props.nodes.forEach((node, index) => {
    const ringIndex = index % 2;
    const radius = ringIndex === 0 ? 2.3 : 3.05;
    const spread = props.nodes.length;
    const angle = (index / spread) * Math.PI * 2 + ringIndex * 0.6;
    const y = ringIndex === 0 ? Math.sin(angle * 1.6) * 0.5 : Math.cos(angle * 1.3) * 0.85;
    const mesh = new THREE.Mesh(
      new THREE.SphereGeometry(0.14, 18, 18),
      new THREE.MeshStandardMaterial({
        color: COLORS[node.state],
        emissive: COLORS[node.state],
        emissiveIntensity: node.state === "blocked" ? 0.9 : 0.55,
        roughness: 0.4,
      }),
    );
    mesh.position.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
    mesh.userData.nodeId = node.id;
    group!.add(mesh);
    pickables.push({ mesh, id: node.id });

    const tether = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), mesh.position.clone()]),
      new THREE.LineBasicMaterial({ color: COLORS[node.state], transparent: true, opacity: 0.22 }),
    );
    group!.add(tether);
  });

  const canvas = renderer.domElement;
  canvas.addEventListener("pointerdown", (event: PointerEvent) => {
    const rect = canvas.getBoundingClientRect();
    const pointer = new THREE.Vector2(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    const raycaster = new THREE.Raycaster();
    raycaster.setFromCamera(pointer, camera!);
    const hits = raycaster.intersectObjects(pickables.map((p) => p.mesh));
    if (hits.length > 0) {
      const id = hits[0].object.userData.nodeId as string | undefined;
      if (id) emit("select", id);
    }
  });
  canvas.style.cursor = "pointer";

  observer = new ResizeObserver(() => {
    if (!renderer || !camera) return;
    const width = el.clientWidth;
    const height = el.clientHeight;
    renderer.setSize(width, height);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    draw();
  });
  observer.observe(el);
}

onMounted(() => {
  build();
  if (props.motion) loop();
  else draw();
});

watch(
  () => props.motion,
  (on) => {
    cancelAnimationFrame(raf);
    if (on) loop();
    else draw();
  },
);

watch(
  () => props.selected,
  (id) => {
    if (!group) return;
    for (const pick of pickables) {
      const active = pick.id === id;
      const material = pick.mesh.material as THREE.MeshStandardMaterial;
      material.emissiveIntensity = active ? 1.6 : 0.55;
      pick.mesh.scale.setScalar(active ? 1.45 : 1);
    }
    draw();
  },
);

onBeforeUnmount(() => {
  cancelAnimationFrame(raf);
  observer?.disconnect();
  renderer?.dispose();
  const el = host.value;
  if (el && renderer?.domElement.parentNode === el) el.removeChild(renderer.domElement);
  renderer = null;
  scene = null;
  camera = null;
  group = null;
});
</script>

<template>
  <div ref="host" class="canvas-wrap" style="height: 380px" role="img" aria-label="Memmy avatar orbited by memory nodes"></div>
</template>
