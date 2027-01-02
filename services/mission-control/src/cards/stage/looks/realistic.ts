import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three/examples/jsm/libs/meshopt_decoder.module.js";
import type { LookFrame, LookHandle } from "./look.ts";
import { REAL_MORPH_NAMES, realFaceWeights, realViseme } from "./realFace.ts";
import { disposeTree } from "../../world/kit.ts";

/**
 * Realistic Claudia: the pack's MakeHuman/MPFB model (CC0 parts, own hair),
 * packed with meshoptimizer. She has real face morph targets (15 visemes,
 * brows, lids, cheeks, jaw), real eye bones, blinking, breathing, eye darts,
 * head turns and soft studio lights with shadows. When motion is off she
 * holds one clean still frame with no blink, sway, darts or mouth movement.
 */
const MODEL_URL = "/claudia/models/claudia-real.glb";

let modelBuffer: Promise<ArrayBuffer> | null = null;
function loadModelBuffer(): Promise<ArrayBuffer> {
  if (!modelBuffer) {
    modelBuffer = fetch(MODEL_URL)
      .then((response) => {
        if (!response.ok) throw new Error(`Realistic model fetch failed: ${response.status}`);
        return response.arrayBuffer();
      })
      .catch((error) => {
        modelBuffer = null;
        throw error;
      });
  }
  return modelBuffer;
}

function clamp01(value: number): number {
  return Math.min(1, Math.max(0, value));
}
function clamp(value: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, value));
}

export async function createRealistic(): Promise<LookHandle> {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder as never);
  const gltf = await loader.parseAsync(await loadModelBuffer(), "");

  const root = new THREE.Group();
  root.name = "claudia-realistic";
  const model = gltf.scene;
  root.add(model);

  const morphMeshes: THREE.Mesh[] = [];
  const bones: Record<string, THREE.Bone> = {};
  const restQuat: Record<string, THREE.Quaternion> = {};

  model.traverse((object) => {
    const bone = object as THREE.Bone;
    if (bone.isBone) {
      bones[bone.name] = bone;
      restQuat[bone.name] = bone.quaternion.clone();
    }
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    if (mesh.morphTargetDictionary) morphMeshes.push(mesh);
    const material = mesh.material as THREE.MeshStandardMaterial;
    if (!material || Array.isArray(material)) return;
    const name = material.name;
    if (name === "skin") {
      const skin = new THREE.MeshPhysicalMaterial({
        map: material.map ?? null,
        roughness: 0.52,
        metalness: 0,
        specularIntensity: 0.55,
        sheen: 0.35,
        sheenRoughness: 0.5,
        sheenColor: new THREE.Color("#ff9a80"),
      });
      skin.name = "skin";
      if (skin.map) skin.map.anisotropy = 8;
      mesh.material = skin;
    } else if (name === "strand") {
      if (material.map) material.map.anisotropy = 8;
      material.transparent = false;
      material.depthWrite = true;
      material.alphaTest = 0.3;
      material.alphaToCoverage = true;
      material.roughness = 0.46;
      material.metalness = 0;
      material.side = THREE.DoubleSide;
      material.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <alphatest_fragment>",
          [
            "vec2 hs = vec2(textureSize(map, 0));",
            "vec2 hx = dFdx(vMapUv) * hs, hy = dFdy(vMapUv) * hs;",
            "float lod = max(0.0, 0.5 * log2(max(dot(hx, hx), dot(hy, hy))));",
            "diffuseColor.a *= 1.0 + lod * 0.55;",
            "#include <alphatest_fragment>",
          ].join("\n"),
        );
      };
      material.needsUpdate = true;
    } else if (name === "eyes") {
      material.transparent = true;
      material.depthWrite = true;
      material.roughness = 0.08;
      material.envMapIntensity = 2;
      material.alphaTest = 0.02;
      material.needsUpdate = true;
    } else if (name === "suit") {
      material.color.setScalar(1.7);
      material.roughness = 0.85;
      if (material.map) material.map.anisotropy = 8;
    } else if (name === "teeth") {
      material.roughness = 0.3;
      material.color.set("#b0a6a0");
    } else if (name === "tongue") {
      material.color.set("#a86a66");
    } else if (name === "under") {
      material.color.set("#4a1d0c");
    }
  });

  // Soft studio key, fill and two colored rims (from the pack's real.js).
  const addLight = (color: string, intensity: number, x: number, y: number, z: number): THREE.DirectionalLight => {
    const light = new THREE.DirectionalLight(color, intensity);
    light.position.set(x, y + 1.5, z);
    light.target.position.set(0, 1.5, 0);
    root.add(light, light.target);
    return light;
  };
  const keyLight = addLight("#fff0e2", 2.7, -1, 0.95, 1.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  Object.assign(keyLight.shadow.camera, { left: -0.42, right: 0.42, top: 0.42, bottom: -0.5, near: 0.5, far: 3.5 });
  keyLight.shadow.camera.updateProjectionMatrix();
  keyLight.shadow.bias = -0.0006;
  keyLight.shadow.normalBias = 0.0015;
  keyLight.shadow.radius = 4;
  addLight("#bcd4ff", 0.45, 1.5, 0.1, 1.1);
  const warmLight = addLight("#ff8240", 2.2, 1, 0.6, -1.1);
  const coolLight = addLight("#58b8ff", 1.6, -1.1, 0.4, -1.1);
  for (const light of [warmLight, coolLight]) {
    light.castShadow = true;
    light.shadow.mapSize.set(512, 512);
    Object.assign(light.shadow.camera, { left: -0.42, right: 0.42, top: 0.42, bottom: -0.5, near: 0.3, far: 3.5 });
    light.shadow.camera.updateProjectionMatrix();
    light.shadow.bias = -0.001;
    light.shadow.normalBias = 0.002;
    light.shadow.radius = 3;
  }

  // World-axis bone turns so the pose works whatever way each bone is aimed.
  model.updateMatrixWorld(true);
  const worldQuat: Record<string, THREE.Quaternion> = {};
  for (const name of Object.keys(bones)) {
    worldQuat[name] = bones[name].getWorldQuaternion(new THREE.Quaternion());
  }
  const q = new THREE.Quaternion();
  const pq = new THREE.Quaternion();
  const euler = new THREE.Euler();
  function turn(name: string, x: number, y: number, z: number): void {
    const bone = bones[name];
    if (!bone || !worldQuat[name]) return;
    q.setFromEuler(euler.set(x, y, z, "YXZ"));
    pq.copy(worldQuat[name]).invert().multiply(q).multiply(worldQuat[name]);
    bone.quaternion.copy(restQuat[name]).multiply(pq);
  }

  const morphNames = new Set<string>(REAL_MORPH_NAMES);
  for (const mesh of morphMeshes) {
    for (const name of Object.keys(mesh.morphTargetDictionary ?? {})) morphNames.add(name);
  }
  const state: Record<string, number> = {};
  const targets: Record<string, number> = {};
  for (const name of morphNames) {
    state[name] = 0;
    targets[name] = 0;
  }

  let lastTime = -1;
  let ownTime = 0;
  let blink = 0;
  let nextBlink = 2.2;
  let rng = 7;
  let dartTargetX = 0;
  let dartTargetY = 0;
  let dartX = 0;
  let dartY = 0;
  let nextDart = 1.1;
  let gazeX = 0;
  let gazeY = 0;
  let nod = 0;

  function rand(): number {
    rng = (rng * 16807) % 2147483647;
    return rng / 2147483647;
  }

  function update(frame: LookFrame): void {
    const dt = lastTime < 0 ? 0.016 : Math.min(0.06, Math.max(0.001, frame.time - lastTime));
    lastTime = frame.time;
    const faceName = frame.forceFace ?? frame.face;
    const forced = frame.forceFace !== undefined || frame.forceMouth !== undefined;
    const motionOn = frame.motion && frame.forceFace === undefined;
    if (frame.motion) ownTime += dt;
    const t = ownTime;

    // Blink: fast close, slightly slower open; no blink while motion is off.
    if (frame.blinkOverride !== undefined) {
      blink = clamp01(frame.blinkOverride);
    } else if (motionOn) {
      if (t > nextBlink) {
        blink = Math.min(1, blink + dt * 12);
        if (blink >= 1) nextBlink = t + 2.2 + rand() * 3.4;
      } else {
        blink = Math.max(0, blink - dt * 8);
      }
    } else {
      blink = 0;
    }

    // Eye darts and the page look-at target.
    if (motionOn) {
      if (t > nextDart) {
        nextDart = t + 0.9 + rand() * 2.6;
        dartTargetX = (rand() - 0.5) * 0.2;
        dartTargetY = (rand() - 0.5) * 0.08;
      }
      const dk = 1 - Math.exp(-dt * 16);
      dartX += (dartTargetX - dartX) * dk;
      dartY += (dartTargetY - dartY) * dk;
    } else {
      dartTargetX = 0;
      dartTargetY = 0;
      dartX = 0;
      dartY = 0;
    }
    const lookX = frame.lookAt ? clamp(frame.lookAt.x, -1, 1) : 0;
    const lookY = frame.lookAt ? clamp(frame.lookAt.y, -1, 1) : 0;
    let eyeX = lookX * 0.24 + dartX;
    let eyeY = lookY * 0.14 + dartY;
    if (faceName === "rolling") eyeY = -0.42;
    const eyeK = !frame.motion || forced ? 1 : 1 - Math.exp(-dt * 16);
    gazeX += (eyeX - gazeX) * eyeK;
    gazeY += (eyeY - gazeY) * eyeK;

    // Head, neck and spine: idle sway and breathing, plus a small nod while talking.
    const talking = frame.speaking && frame.motion && frame.forceFace === undefined;
    nod += ((talking ? 1 : 0) - nod) * (frame.motion ? 1 - Math.exp(-dt * 3) : 1);
    let headX = 0;
    let headY = 0;
    let headZ = 0;
    if (motionOn) {
      headY = 0.05 * Math.sin(t * 0.43) + 0.035 * Math.sin(t * 0.91 + 1) + 0.03 * nod * Math.sin(t * 1.9);
      headX = 0.018 * Math.sin(t * 0.7) + 0.035 * nod * Math.sin(t * 3.1);
      headZ = 0.022 * Math.sin(t * 0.37 + 2) + 0.02 * nod * Math.sin(t * 1.3);
    }
    if (faceName === "smug") headZ += 0.05;
    if (faceName === "tired") headZ -= 0.025;
    headY += lookX * 0.22;
    headX += lookY * 0.08;
    turn("neck01", headX * 0.4, headY * 0.4, headZ * 0.4);
    turn("head", headX * 0.6, headY * 0.6, headZ * 0.6);
    turn("eyeL", gazeY - headX * 0.6, gazeX - headY * 0.6, 0);
    turn("eyeR", gazeY - headX * 0.6, gazeX - headY * 0.6, 0);
    const breath = motionOn ? Math.sin(t * 1.35) : 0;
    turn("spine01", -0.006 * breath, 0, 0.004 * (motionOn ? Math.sin(t * 0.3) : 0));

    // Morph targets: expression + viseme + lid state.
    for (const name of morphNames) targets[name] = 0;
    const faceWeights = realFaceWeights(faceName);
    for (const name of Object.keys(faceWeights)) {
      targets[name] = faceWeights[name as keyof typeof faceWeights] ?? 0;
    }
    if (talking) {
      targets.browInnerUp = Math.max(targets.browInnerUp, 0.18 + 0.18 * Math.sin(t * 2.3));
    }
    if (frame.forceMouth) {
      const vis = realViseme(frame.forceMouth.shape, frame.forceMouth.weight);
      if (vis) targets[vis.target] = Math.max(targets[vis.target], vis.value);
    } else if (frame.motion) {
      const vis = realViseme(frame.mouth.shape, frame.mouth.weight);
      if (vis) targets[vis.target] = Math.max(targets[vis.target], vis.value);
    }
    const lid = Math.max(blink, targets.eyeBlinkLeft, targets.eyeBlinkRight);
    targets.eyeBlinkLeft = lid;
    targets.eyeBlinkRight = lid;

    for (const name of morphNames) {
      const target = targets[name];
      if (forced || !frame.motion) {
        state[name] = target;
      } else {
        const rate = name.startsWith("viseme") ? 17 : 7;
        state[name] += (target - state[name]) * (1 - Math.exp(-dt * rate));
      }
    }

    // Mood light: Stream runs a little warmer and brighter than Work.
    const stream = frame.mood === "stream";
    const lk = forced || !frame.motion ? 1 : 1 - Math.exp(-dt * 2.5);
    keyLight.intensity += ((stream ? 2.95 : 2.7) - keyLight.intensity) * lk;
    warmLight.intensity += ((stream ? 2.9 : 2.2) - warmLight.intensity) * lk;
    coolLight.intensity += ((stream ? 2.1 : 1.6) - coolLight.intensity) * lk;

    for (const mesh of morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const influences = mesh.morphTargetInfluences;
      if (!dict || !influences) continue;
      for (const name of Object.keys(dict)) influences[dict[name]] = state[name] ?? 0;
    }
  }

  return {
    kind: "realistic",
    object: root,
    focus: { center: new THREE.Vector3(0, 1.45, 0.02), height: 0.9, width: 0.72 },
    toneMapping: THREE.NeutralToneMapping,
    toneMappingExposure: 1,
    environmentIntensity: 0.3,
    shadows: true,
    update,
    dispose() {
      disposeTree(root);
    },
  };
}
