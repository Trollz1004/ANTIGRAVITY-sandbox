// Draws the figure: she breathes, blinks and turns her head toward the mouse,
// wherever on the screen it is. The figure is one .glb or .vrm file.

import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { BLINK_MS, blinkAmount, lookAngles, nextBlinkDelay } from "/app/motion.js";

const shell = window.shell;
const canvas = document.getElementById("stage");
const note = document.getElementById("note");
const still = window.matchMedia("(prefers-reduced-motion: reduce)");

function cannotDraw() {
  note.hidden = false;
  shell.ready({ failed: true });
}

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, premultipliedAlpha: true });
} catch (error) {
  // No 3D on this PC: the sign and Close keep working from their own file.
  cannotDraw();
  throw error;
}
renderer.setClearColor(0x000000, 0);
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.05, 50);
scene.add(new THREE.HemisphereLight(0xffffff, 0x30343c, 1.5));
const key = new THREE.DirectionalLight(0xfff1dd, 2.4);
key.position.set(1.2, 2.2, 2.6);
const rim = new THREE.DirectionalLight(0xff8a3c, 1.6);
rim.position.set(-1.6, 1.4, -2.2);
scene.add(key, rim);

function resize() {
  const width = canvas.clientWidth;
  const height = canvas.clientHeight;
  renderer.setSize(width, height, false);
  camera.aspect = width / height;
  camera.updateProjectionMatrix();
}

/** Blink, look and breathing each find what this figure has; a figure without a part just skips it. */
const figure = { root: null, vrm: null, mixer: null, head: null, neck: null, chest: null, eyes: [], rest: new Map(), box: new THREE.Box3(), headAt: new THREE.Vector3() };

// Bone names as plain rigs and Blender's game rigs write them ("head", "DEF-head", "mixamorig:Head").
// The loader drops the colon, so "mixamorig:Head" arrives as "mixamorigHead".
const NAMES = { head: /(^|[-_.:]|mixamorig)head$/i, neck: /(^|[-_.:]|mixamorig)neck$/i, chest: /(^|[-_.:])(upperchest|chest)$/i, eye: /^(left|right)eye$/i };
const IDLE = [/^idle(_loop)?$/i, /idle/i];

function adopt(gltf) {
  const vrm = gltf.userData.vrm ?? null;
  const root = vrm ? vrm.scene : gltf.scene;
  if (vrm) {
    VRMUtils.rotateVRM0(vrm);
    figure.head = vrm.humanoid?.getNormalizedBoneNode("head") ?? null;
    figure.neck = vrm.humanoid?.getNormalizedBoneNode("neck") ?? null;
    figure.chest = vrm.humanoid?.getNormalizedBoneNode("chest") ?? null;
    for (const side of ["leftUpperArm", "rightUpperArm"]) {
      const arm = vrm.humanoid?.getNormalizedBoneNode(side);
      if (arm) arm.rotation.z = side.startsWith("left") ? 1.2 : -1.2;
    }
  } else {
    root.traverse((node) => {
      if (NAMES.head.test(node.name)) figure.head = node;
      else if (NAMES.neck.test(node.name)) figure.neck = node;
      else if (NAMES.chest.test(node.name) && !figure.chest) figure.chest = node;
      else if (NAMES.eye.test(node.name)) figure.eyes.push(node);
    });
  }
  root.traverse((node) => {
    node.frustumCulled = false;
  });
  for (const bone of [figure.head, figure.neck, figure.chest, ...figure.eyes]) {
    if (bone) figure.rest.set(bone, { q: bone.quaternion.clone(), s: bone.scale.clone() });
  }
  // A figure that brings its own standing motion plays it; the head turn is laid over it each frame.
  const clips = gltf.animations ?? [];
  const idle = IDLE.map((name) => clips.find((clip) => name.test(clip.name))).find(Boolean);
  if (idle && !vrm) {
    figure.mixer = new THREE.AnimationMixer(root);
    figure.mixer.clipAction(idle).play();
    figure.mixer.update(0);
  }
  figure.root = root;
  figure.vrm = vrm;
  scene.add(root);
  frame();
}

/** Stands the camera so the whole figure fills the stage, head near the top. */
function frame() {
  figure.root.updateWorldMatrix(true, true);
  // Measured as she stands now, not as she was modelled with her arms out.
  figure.root.traverse((node) => {
    if (node.isSkinnedMesh) node.computeBoundingBox();
  });
  figure.box.setFromObject(figure.root);
  const size = figure.box.getSize(new THREE.Vector3());
  const middle = figure.box.getCenter(new THREE.Vector3());
  const half = THREE.MathUtils.degToRad(camera.fov / 2);
  const tall = (size.y * 1.08) / 2 / Math.tan(half);
  const wide = (size.x * 1.08) / 2 / Math.tan(half) / camera.aspect;
  camera.position.set(middle.x, middle.y, figure.box.max.z + Math.max(tall, wide));
  camera.lookAt(middle);
}

const point = new THREE.Vector3();
function toScreen(v) {
  point.copy(v).project(camera);
  return { x: (point.x * 0.5 + 0.5) * canvas.clientWidth, y: (-point.y * 0.5 + 0.5) * canvas.clientHeight };
}

/** Tells the app where she and the buttons are; a click anywhere else goes to whatever is underneath. */
function reportHot() {
  const rects = [];
  if (figure.root) {
    const { min, max } = figure.box;
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const x of [min.x, max.x]) for (const y of [min.y, max.y]) for (const z of [min.z, max.z]) {
      const p = toScreen(point.set(x, y, z).clone());
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y);
    }
    const inset = (x1 - x0) * 0.12;
    rects.push({ x: x0 + inset, y: y0, width: x1 - x0 - inset * 2, height: y1 - y0 });
  }
  shell.hot("figure", rects);
}

// ---- motion ----

let cursor = null;
let look = { yaw: 0, pitch: 0 };
let blinkAt = performance.now() + 2500;
let heldBlink = null;
const parentQ = new THREE.Quaternion();
const turn = new THREE.Quaternion();
const base = new THREE.Quaternion();
const euler = new THREE.Euler(0, 0, 0, "YXZ");

function blinkNow(now) {
  if (heldBlink !== null) return heldBlink;
  // With reduced motion on, a blink is slow.
  const slow = still.matches ? 4 : 1;
  const since = (now - blinkAt) / slow;
  if (since >= BLINK_MS) blinkAt = now + nextBlinkDelay(Math.random()) * slow;
  return blinkAmount(since);
}

/** Turns a bone by a world-space angle, so it works whichever way the figure's bones were drawn. */
function turnBone(bone, yaw, pitch) {
  const rest = figure.rest.get(bone);
  if (!rest) return;
  // With a motion playing, the turn is added to this frame's pose; without one, to the resting pose.
  base.copy(posed.get(bone) ?? rest.q);
  bone.parent.getWorldQuaternion(parentQ);
  turn.setFromEuler(euler.set(pitch, yaw, 0));
  bone.quaternion.copy(parentQ).invert().multiply(turn).multiply(parentQ).multiply(base);
}

// This frame's pose of the head and neck before the turn. A motion that leaves a bone alone
// on some frame would otherwise have the last turn added to itself.
const posed = new Map();
function playMotion(dt) {
  for (const bone of [figure.neck, figure.head]) {
    if (bone && posed.has(bone)) bone.quaternion.copy(posed.get(bone));
  }
  figure.mixer.update(dt);
  for (const bone of [figure.neck, figure.head]) {
    if (!bone) continue;
    if (!posed.has(bone)) posed.set(bone, new THREE.Quaternion());
    posed.get(bone).copy(bone.quaternion);
  }
}

let last = performance.now();
function draw(now) {
  requestAnimationFrame(draw);
  if (now - last < 30) return;
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  if (!figure.root) return;

  let wantYaw = 0;
  let wantPitch = 0;
  // With reduced motion on, she does not follow the mouse.
  if (cursor && figure.head && !still.matches) {
    const head = toScreen(figure.head.getWorldPosition(figure.headAt));
    ({ yaw: wantYaw, pitch: wantPitch } = lookAngles(cursor.x - head.x, cursor.y - head.y));
  }
  const ease = 1 - Math.exp(-dt * 7);
  look.yaw += (wantYaw - look.yaw) * ease;
  look.pitch += (wantPitch - look.pitch) * ease;

  const t = now / 1000;
  const breath = still.matches ? 0 : Math.sin(t * 1.5);
  if (figure.mixer) {
    playMotion(still.matches ? 0 : dt);
    figure.root.updateWorldMatrix(true, true);
  } else {
    figure.root.position.y = still.matches ? 0 : Math.sin(t * 0.9) * 0.006;
  }
  if (figure.chest && !figure.mixer) {
    const rest = figure.rest.get(figure.chest);
    figure.chest.scale.copy(rest.s).multiplyScalar(1 + breath * 0.008);
  }
  if (figure.neck) turnBone(figure.neck, look.yaw * 0.35, look.pitch * 0.3);
  if (figure.head) turnBone(figure.head, look.yaw * (figure.neck ? 0.65 : 1), look.pitch * (figure.neck ? 0.7 : 1));

  const shut = blinkNow(now);
  if (figure.vrm) {
    figure.vrm.expressionManager?.setValue("blink", shut);
    figure.vrm.update(dt);
  } else {
    for (const eye of figure.eyes) {
      const rest = figure.rest.get(eye);
      eye.scale.copy(rest.s);
      eye.scale.z *= 1 - shut * 0.92;
    }
  }
  renderer.render(scene, camera);
}

// ---- hands on ----

canvas.addEventListener("pointerdown", (event) => {
  if (event.button !== 0) return;
  canvas.setPointerCapture(event.pointerId);
  canvas.classList.add("dragging");
  shell.drag(true);
});
const drop = () => {
  canvas.classList.remove("dragging");
  shell.drag(false);
};
canvas.addEventListener("pointerup", drop);
canvas.addEventListener("pointercancel", drop);
canvas.addEventListener("lostpointercapture", drop);

shell.onCursor((p) => {
  cursor = p;
});
shell.onPose((pose) => {
  heldBlink = pose?.blink ? 1 : null;
});
resize();
reportHot();
window.addEventListener("resize", () => {
  resize();
  if (figure.root) frame();
  reportHot();
});

const loader = new GLTFLoader();
loader.register((parser) => new VRMLoaderPlugin(parser));
loader.load(
  "/avatar/model",
  (gltf) => {
    adopt(gltf);
    reportHot();
    requestAnimationFrame(draw);
    setTimeout(() => shell.ready({ bones: { head: Boolean(figure.head), neck: Boolean(figure.neck), eyes: figure.eyes.length, vrm: Boolean(figure.vrm), idle: Boolean(figure.mixer) } }), 300);
  },
  undefined,
  cannotDraw,
);
