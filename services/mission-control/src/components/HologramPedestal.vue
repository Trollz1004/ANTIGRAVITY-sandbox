<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import * as THREE from "three";

const props = defineProps<{ motion: boolean; unlocked: boolean }>();
const host = ref<HTMLDivElement | null>(null);

let renderer: THREE.WebGLRenderer | null = null;
let scene: THREE.Scene | null = null;
let camera: THREE.PerspectiveCamera | null = null;
let rings: THREE.Mesh[] = [];
let particles: THREE.Points | null = null;
let overlayPlane: THREE.Mesh | null = null;
let raf = 0;
let observer: ResizeObserver | null = null;

function draw(time: number) {
  if (!renderer || !scene || !camera) return;
  const t = time / 1000;
  rings.forEach((ring, index) => {
    ring.rotation.z = t * (0.25 + index * 0.12) * (index % 2 === 0 ? 1 : -1);
    const material = ring.material as THREE.MeshBasicMaterial;
    material.opacity = 0.35 + Math.sin(t * 1.6 + index) * 0.18;
  });
  if (particles && props.motion) {
    particles.rotation.y = t * 0.16;
    particles.rotation.x = Math.sin(t * 0.2) * 0.08;
  }
  if (overlayPlane) {
    const material = overlayPlane.material as THREE.MeshBasicMaterial;
    material.opacity = props.unlocked ? 0.35 + Math.sin(t * 2) * 0.1 : 0.12 + Math.sin(t * 1.2) * 0.04;
  }
  renderer.render(scene, camera);
}

function loop(time: number) {
  draw(time);
  raf = requestAnimationFrame(loop);
}

function build() {
  const el = host.value;
  if (!el) return;

  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(46, el.clientWidth / Math.max(el.clientHeight, 1), 0.1, 100);
  camera.position.set(0, 1.5, 6.2);
  camera.lookAt(0, 0.7, 0);

  renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(el.clientWidth, el.clientHeight);
  el.appendChild(renderer.domElement);

  scene.add(new THREE.AmbientLight(0x88e0ff, 0.6));
  const key = new THREE.PointLight(0x7fd4ff, 70, 26);
  key.position.set(2.5, 4, 4);
  scene.add(key);
  const rim = new THREE.PointLight(0xffc44d, 30, 22);
  rim.position.set(-3, 1.5, -2);
  scene.add(rim);

  const pedestal = new THREE.Mesh(
    new THREE.CylinderGeometry(1.65, 1.9, 0.42, 64),
    new THREE.MeshStandardMaterial({ color: 0x14161a, metalness: 0.85, roughness: 0.35 }),
  );
  pedestal.position.y = -0.35;
  scene.add(pedestal);

  const disc = new THREE.Mesh(
    new THREE.CylinderGeometry(1.55, 1.55, 0.04, 64),
    new THREE.MeshStandardMaterial({
      color: props.unlocked ? 0x1d6f8c : 0x3a2530,
      emissive: props.unlocked ? 0x2ea8d8 : 0x6b2a2a,
      emissiveIntensity: 0.75,
      roughness: 0.3,
    }),
  );
  disc.position.y = -0.12;
  scene.add(disc);

  rings = [];
  for (let index = 0; index < 3; index += 1) {
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(1.35 + index * 0.16, 0.012, 10, 140),
      new THREE.MeshBasicMaterial({
        color: index === 1 ? 0xffc44d : 0x7fd4ff,
        transparent: true,
        opacity: 0.5,
      }),
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = -0.05 + index * 0.08;
    scene.add(ring);
    rings.push(ring);
  }

  const geometry = new THREE.BufferGeometry();
  const count = 260;
  const positions = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * Math.PI * 2;
    const radius = 0.6 + Math.random() * 2.6;
    const height = Math.random() * 3.1;
    positions[i * 3] = Math.cos(angle) * radius;
    positions[i * 3 + 1] = height - 0.2;
    positions[i * 3 + 2] = Math.sin(angle) * radius;
  }
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  particles = new THREE.Points(
    geometry,
    new THREE.PointsMaterial({ color: 0x7fd4ff, size: 0.035, transparent: true, opacity: 0.75 }),
  );
  scene.add(particles);

  // The transparent WebM overlay mounts on this plane once the gate opens.
  overlayPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 2.4),
    new THREE.MeshBasicMaterial({
      color: props.unlocked ? 0x7fd4ff : 0x8a5b5b,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      wireframe: !props.unlocked,
    }),
  );
  overlayPlane.position.y = 1.35;
  scene.add(overlayPlane);

  const frame = new THREE.Mesh(
    new THREE.BoxGeometry(2.0, 2.5, 0.02),
    new THREE.MeshBasicMaterial({ color: props.unlocked ? 0x3f6a80 : 0x6b3a3a, wireframe: true, transparent: true, opacity: 0.5 }),
  );
  frame.position.y = 1.35;
  scene.add(frame);

  observer = new ResizeObserver(() => {
    if (!renderer || !camera) return;
    const width = el.clientWidth;
    const height = el.clientHeight;
    renderer.setSize(width, height);
    camera.aspect = width / Math.max(height, 1);
    camera.updateProjectionMatrix();
    draw(performance.now());
  });
  observer.observe(el);
}

onMounted(() => {
  build();
  if (props.motion) raf = requestAnimationFrame(loop);
  else draw(0);
});

watch(
  () => props.motion,
  (on) => {
    cancelAnimationFrame(raf);
    if (on) raf = requestAnimationFrame(loop);
    else draw(performance.now());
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
  rings = [];
  particles = null;
  overlayPlane = null;
});
</script>

<template>
  <div class="canvas-wrap" style="height: 400px">
    <div ref="host" style="width: 100%; height: 100%"></div>
    <div class="canvas-note">
      <span class="badge" :class="unlocked ? 'pass' : 'fail'">
        {{ unlocked ? "overlay mount authorised" : "mount locked — hash + fable sign-off required" }}
      </span>
      <span class="badge info">transparent WebM plane</span>
    </div>
  </div>
</template>
