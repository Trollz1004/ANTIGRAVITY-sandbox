import * as THREE from "three";
import { faceParams, visemeParams, workedUp } from "./params.ts";
import type { LookHandle, MouthState } from "./look.ts";
import { canvasTexture, disposeTree } from "../../world/kit.ts";

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}
function mulberry(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a += 0x6d2b79f5;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const VERT = /* glsl */ `
uniform float uTime;
uniform float uMotion;
uniform float uPointBase;
uniform float uFocusDist;
uniform float uMouthOpen;
uniform float uMouthWidth;
uniform float uMouthRound;
uniform float uTeeth;
uniform float uTeethOnLip;
uniform float uTongue;
uniform float uFaceSmile;
uniform float uJaw;
uniform float uEyeOpen;
uniform float uSquint;
uniform float uBlink;
uniform float uBrowRaise;
uniform float uBrowAngle;
uniform float uBrowAsym;
uniform float uLookUp;
uniform float uWorked;
attribute float aKind;
attribute vec3 aParam;
attribute float aSeed;
attribute float aSize;
attribute vec3 aColor;
varying vec3 vColor;
varying float vAlpha;

void main() {
  vec3 pos = position;
  vec3 col = aColor;
  float alpha = aParam.x >= -9.0 ? 1.0 : 1.0;
  float flicker = 0.78 + 0.22 * sin(uTime * 5.2 + aSeed * 47.0);
  float mouthY = 1.50 + uJaw * 0.05;
  float halfW = mix(0.17, 0.34, uMouthWidth) * mix(1.0, 0.56, uMouthRound);
  float halfH = 0.005 + 0.165 * uMouthOpen * mix(1.0, 1.26, uMouthRound);
  float smile = uFaceSmile * 0.045;
  vec3 headCenter = vec3(0.0, 1.64, 0.0);

  if (aKind < 0.5) {
    // Fire body: region 0 face cloud, 1 hair/flame plume, 2 shoulders.
    float region = aParam.y;
    float plume = aParam.z;
    vec3 dir = normalize(pos - headCenter + vec3(0.0001));
    float wob = sin(uTime * 2.7 + aSeed * 33.0) * uMotion;
    float wob2 = sin(uTime * 1.9 + aSeed * 17.0) * uMotion;
    if (region < 0.5) {
      pos += dir * wob * 0.01;
      col *= (0.62 + 0.28 * wob2 + 0.2 * uWorked);
    } else if (region < 1.5) {
      pos += dir * wob * (0.02 + 0.09 * plume);
      pos.y += (0.04 + 0.1 * plume) * wob2;
      pos.x += 0.03 * plume * wob;
      float heat = clamp(plume * 0.8 + 0.25 + 0.25 * uWorked, 0.0, 1.0);
      col = mix(vec3(1.0, 0.3, 0.07), vec3(1.0, 0.82, 0.38), heat * flicker);
    } else {
      pos += dir * wob * 0.012;
      col *= (0.6 + 0.2 * wob2 + 0.25 * uWorked);
    }
    alpha = 0.6 + 0.28 * uWorked;
  } else if (aKind < 1.5) {
    // Lips.
    pos = vec3(position.x * halfW, mouthY + position.y * halfH + smile * (position.x * position.x - 0.2), 0.345);
    col = vec3(1.0, 0.74, 0.36) * (0.9 + 0.1 * flicker);
  } else if (aKind < 2.5) {
    // Inside of the open mouth.
    pos = vec3(position.x * halfW * 0.84, mouthY + position.y * halfH * 0.82 + smile * (position.x * position.x - 0.2), 0.335);
    alpha = smoothstep(0.06, 0.16, uMouthOpen);
    col = vec3(0.5, 0.08, 0.03);
  } else if (aKind < 3.5) {
    // Teeth.
    pos = vec3(position.x * halfW * 0.76, mouthY + halfH * (0.2 + 0.5 * position.y) + smile * (position.x * position.x - 0.2), 0.34);
    float openGate = uTeethOnLip > 0.5 ? 1.0 : smoothstep(0.03, 0.1, uMouthOpen);
    alpha = smoothstep(0.05, 0.2, uTeeth) * openGate;
    col = vec3(1.0, 0.94, 0.76);
  } else if (aKind < 4.5) {
    // Tongue.
    pos = vec3(position.x * halfW * 0.36, mouthY + mix(-halfH * 0.35, halfH * 0.35, uTongue) + position.y * halfH * 0.3, 0.342);
    alpha = smoothstep(0.15, 0.4, uTongue) * smoothstep(0.04, 0.12, uMouthOpen);
    col = vec3(1.0, 0.46, 0.38);
  } else if (aKind < 5.5) {
    // Eyes: bright points.
    float side = aParam.x;
    float open = max(uEyeOpen * (1.0 - uBlink), 0.0);
    float eyeH = 0.055 * max(open, 0.05) * (1.0 - uSquint * 0.4);
    if (open < 0.08) eyeH = 0.0045;
    pos = vec3(side * 0.135 + position.x * 0.078, 1.765 + uLookUp * 0.035 + position.y * eyeH, 0.345);
    col = aParam.y > 0.5 ? vec3(1.0, 0.96, 0.8) : vec3(1.0, 0.7, 0.26) * (0.85 + 0.15 * flicker);
    alpha = 1.0;
  } else if (aKind < 6.5) {
    // Brows.
    float side = aParam.x;
    float u = position.x;
    float y = 1.885 + 0.055 * uBrowRaise + uBrowAngle * (-u) * 0.065 + (aParam.y > 0.5 ? uBrowAsym * 0.045 : 0.0) + position.y * 0.012;
    pos = vec3(side * (0.135 + u * 0.095), y, 0.348);
    col = vec3(1.0, 0.62, 0.22) * (0.9 + 0.1 * flicker);
  } else if (aKind < 7.5) {
    // Nose hint.
    pos = vec3(position.x * 0.032, 1.74 - (position.y * 0.5 + 0.5) * 0.14, 0.36);
    col = vec3(0.95, 0.44, 0.18);
    alpha = 0.45;
  } else {
    // Rising embers.
    pos.y = 0.3 + mod(position.y - 0.3 + uTime * (0.14 + aSeed * 0.26), 3.1);
    pos.x += sin(uTime * 0.8 + aSeed * 31.0) * 0.14 * uMotion;
    alpha = 0.25 + 0.75 * abs(sin(uTime * 2.0 + aSeed * 19.0));
    col = vec3(1.0, 0.72, 0.3) * (0.8 + 0.2 * uWorked);
  }

  vColor = col;
  vAlpha = alpha;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * uPointBase * (uFocusDist / max(0.6, -mv.z));
}
`;

const FRAG = /* glsl */ `
varying vec3 vColor;
varying float vAlpha;
void main() {
  float d = length(gl_PointCoord - vec2(0.5));
  if (d > 0.5) discard;
  float a = smoothstep(0.5, 0.04, d);
  gl_FragColor = vec4(vColor, vAlpha * a);
}
`;

const TOTAL = 138900;

/**
 * Fire Claudia: about 139,000 points of fire shaped as an adult woman's face and
 * flame hair, 8 faces, 3 orbiting fireballs. Mouth shapes move the mouth points.
 */
export function createFire(): LookHandle {
  const root = new THREE.Group();
  root.name = "claudia-fire";

  const positions = new Float32Array(TOTAL * 3);
  const kinds = new Float32Array(TOTAL);
  const params = new Float32Array(TOTAL * 3);
  const seeds = new Float32Array(TOTAL);
  const sizes = new Float32Array(TOTAL);
  const colors = new Float32Array(TOTAL * 3);
  let cursor = 0;
  const push = (kind: number, x: number, y: number, z: number, px: number, py: number, pz: number, size: number, r: number, g: number, b: number, seed: number) => {
    if (cursor >= TOTAL) return;
    const i = cursor++;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    kinds[i] = kind;
    params[i * 3] = px;
    params[i * 3 + 1] = py;
    params[i * 3 + 2] = pz;
    sizes[i] = size;
    colors[i * 3] = r;
    colors[i * 3 + 1] = g;
    colors[i * 3 + 2] = b;
    seeds[i] = seed;
  };

  const rand = mulberry(20270102);
  const center = new THREE.Vector3(0, 1.64, 0);

  // 1. Face cloud (60,000)
  for (let i = 0; i < 60000; i += 1) {
    const cy = rand() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - cy * cy));
    const ph = rand() * Math.PI * 2;
    let dx = Math.cos(ph) * s;
    let dz = Math.sin(ph) * s;
    if (rand() < 0.72 && dz < 0) dz = -dz;
    const shell = 0.9 + rand() * 0.16;
    const x = center.x + dx * 0.36 * shell;
    const y = center.y + cy * 0.45 * shell;
    const z = center.z + dz * 0.35 * shell;
    const shade = 0.55 + 0.45 * rand() + 0.2 * Math.max(0, dz);
    push(0, x, y, z, 0, 0, 0, 0.8 + rand() * 0.6, 0.95 * shade, 0.36 * shade, 0.11 * shade, rand());
  }

  // 2. Flame hair (45,000)
  for (let i = 0; i < 45000; i += 1) {
    const a = rand() * Math.PI * 2;
    const yDir = -0.1 + rand() * 1.1;
    const s = Math.sqrt(Math.max(0.02, 1 - Math.min(1, yDir * yDir)));
    // a = 0 means the back of the head; hair leans back and up.
    const rx = Math.sin(a) * s;
    const rz = -Math.cos(a) * s;
    const rootX = center.x + rx * 0.37;
    const rootY = 1.66 + Math.max(-0.12, yDir) * 0.42;
    const rootZ = center.z + rz * 0.36;
    const backness = 0.25 + 0.75 * Math.max(0, -rz);
    const plume = Math.pow(rand(), 1.5);
    const len = plume * (0.35 + 0.85 * backness) + 0.04;
    const dirX = rx * 0.5 + (rand() - 0.5) * 0.35;
    const dirZ = rz * 0.45 - 0.08;
    const x = rootX + dirX * len + Math.sin(plume * 6.0 + a) * 0.1 * plume;
    const y = rootY + (0.65 + 0.5 * backness) * len + rand() * 0.05;
    const z = rootZ + dirZ * len;
    const heat = clamp01(plume * 0.7 + rand() * 0.3);
    push(0, x, y, z, 0, 1, plume, 0.75 + rand() * 0.75, lerp(1.0, 1.0, heat), lerp(0.3, 0.8, heat), lerp(0.07, 0.34, heat), rand());
  }

  // 3. Shoulders (18,000)
  let bodyCount = 0;
  while (bodyCount < 18000) {
    const cy = rand() * 2 - 1;
    const s = Math.sqrt(Math.max(0, 1 - cy * cy));
    const ph = rand() * Math.PI * 2;
    const dx = Math.cos(ph) * s;
    let dz = Math.sin(ph) * s;
    if (rand() < 0.8 && dz < 0) dz = -dz;
    const shell = 0.9 + rand() * 0.14;
    const x = dx * 0.82 * shell;
    const y = 0.6 + cy * 0.6 * shell;
    const z = -0.02 + dz * 0.3 * shell;
    if (y < 0.08) continue;
    bodyCount += 1;
    const shade = 0.5 + rand() * 0.35;
    push(0, x, y, z, 0, 2, 0, 0.75 + rand() * 0.5, 0.9 * shade, 0.27 * shade, 0.1 * shade, rand());
  }

  // 4. Mouth outline (1,200)
  for (let i = 0; i < 1200; i += 1) {
    const ang = rand() * Math.PI * 2;
    const thick = 0.86 + rand() * 0.18;
    push(1, Math.cos(ang) * thick, Math.sin(ang) * thick, 0, 0, 0, 0, 1.25 + rand() * 0.4, 1.0, 0.76, 0.4, rand());
  }
  // 5. Mouth inside (2,000)
  for (let i = 0; i < 2000; i += 1) {
    const r = Math.sqrt(rand()) * 0.86;
    const ang = rand() * Math.PI * 2;
    push(2, Math.cos(ang) * r, Math.sin(ang) * r, 0, 0, 0, 0, 1.0 + rand() * 0.4, 0.5, 0.08, 0.03, rand());
  }
  // 6. Teeth (700)
  for (let i = 0; i < 700; i += 1) {
    push(3, rand() * 2 - 1, rand(), 0, 0, 0, 0, 1.15 + rand() * 0.35, 1.0, 0.94, 0.78, rand());
  }
  // 7. Tongue (500)
  for (let i = 0; i < 500; i += 1) {
    const r = Math.sqrt(rand());
    const ang = rand() * Math.PI * 2;
    push(4, Math.cos(ang) * r, Math.sin(ang) * r, 0, 0, 0, 0, 1.2 + rand() * 0.35, 1.0, 0.46, 0.38, rand());
  }
  // 8. Eyes (2,400)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 1200; i += 1) {
      const r = Math.sqrt(rand());
      const ang = rand() * Math.PI * 2;
      const u = Math.cos(ang) * r;
      const v = Math.sin(ang) * r;
      const pupil = r < 0.42 ? 1 : 0;
      push(5, u, v, 0, side, pupil, r, pupil ? 1.3 + rand() * 0.4 : 1.1 + rand() * 0.4, pupil ? 1.0 : 1.0, pupil ? 0.96 : 0.7, pupil ? 0.8 : 0.28, rand());
    }
  }
  // 9. Brows (800)
  for (const side of [-1, 1]) {
    for (let i = 0; i < 400; i += 1) {
      const u = rand() * 2 - 1;
      const v = rand() * 2 - 1;
      push(6, u, v, 0, side, 0, 0, 1.15 + rand() * 0.3, 1.0, 0.62, 0.24, rand());
    }
  }
  // 10. Nose hint (300)
  for (let i = 0; i < 300; i += 1) {
    push(7, rand() * 2 - 1, rand(), 0, 0, 0, 0, 0.9 + rand() * 0.3, 0.95, 0.44, 0.2, rand());
  }
  // 11. Embers (8,000)
  for (let i = 0; i < 8000; i += 1) {
    push(8, (rand() - 0.5) * 2.8, 0.3 + rand() * 3.0, (rand() - 0.5) * 1.5, 0, 0, 0, 0.6 + rand() * 0.9, 1.0, 0.72, 0.3, rand());
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute("aKind", new THREE.BufferAttribute(kinds, 1));
  geometry.setAttribute("aParam", new THREE.BufferAttribute(params, 3));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1.6, 0), 3.4);

  const uniformBase: Record<string, THREE.IUniform> = {
    uTime: { value: 0 },
    uMotion: { value: 1 },
    uPointBase: { value: 2 },
    uFocusDist: { value: 4.2 },
    uMouthOpen: { value: 0.05 },
    uMouthWidth: { value: 0.5 },
    uMouthRound: { value: 0.15 },
    uTeeth: { value: 0 },
    uTeethOnLip: { value: 0 },
    uTongue: { value: 0 },
    uFaceSmile: { value: 0.35 },
    uJaw: { value: 0.02 },
    uEyeOpen: { value: 0.95 },
    uSquint: { value: 0.05 },
    uBlink: { value: 0 },
    uBrowRaise: { value: 0.15 },
    uBrowAngle: { value: 0 },
    uBrowAsym: { value: 0 },
    uLookUp: { value: 0 },
    uWorked: { value: 0 },
  };
  const material = new THREE.ShaderMaterial({
    uniforms: uniformBase,
    vertexShader: VERT,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    depthTest: true,
    blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  root.add(points);

  // soft back glow
  const glowTex = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,120,50,0.85)");
    g.addColorStop(0.45, "rgba(255,90,30,0.3)");
    g.addColorStop(1, "rgba(255,90,30,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  const backGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: 0xff7a3a, transparent: true, opacity: 0.36, depthWrite: false, blending: THREE.AdditiveBlending }));
  backGlow.scale.set(3.8, 4.0, 1);
  backGlow.position.set(0, 1.6, -0.6);
  root.add(backGlow);

  // three orbiting fireballs
  const fireballGlow = canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(255,246,220,1)");
    g.addColorStop(0.18, "rgba(255,196,90,0.95)");
    g.addColorStop(0.45, "rgba(255,120,40,0.5)");
    g.addColorStop(1, "rgba(255,80,20,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  interface Fireball {
    group: THREE.Group;
    radius: number;
    speed: number;
    tilt: number;
    phase: number;
    wobble: number;
  }
  const fireballs: Fireball[] = [];
  const specs: Array<[number, number, number, number, number]> = [
    [0.95, 1.15, 0.35, 0.2, 0.62],
    [1.18, -0.9, -0.4, 2.3, 0.5],
    [0.78, 1.55, 0.9, 4.1, 0.46],
  ];
  for (const [radius, speed, tilt, phase, size] of specs) {
    const group = new THREE.Group();
    const outer = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireballGlow, color: 0xff8a3c, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
    outer.scale.set(size, size, 1);
    group.add(outer);
    const inner = new THREE.Sprite(new THREE.SpriteMaterial({ map: fireballGlow, color: 0xfff0c0, transparent: true, opacity: 0.95, depthWrite: false, blending: THREE.AdditiveBlending }));
    inner.scale.set(size * 0.45, size * 0.45, 1);
    group.add(inner);
    root.add(group);
    fireballs.push({ group, radius, speed, tilt, phase, wobble: 0 });
  }

  // ---------- state ----------
  let lastTime = -1;
  let snap = true;
  let frozen = 0;
  let curOpen = 0.05;
  let curWidth = 0.5;
  let curRound = 0.15;
  let curTeeth = 0;
  let curTeethOnLip = 0;
  let curTongue = 0;
  let curSmile = 0.35;
  let curJaw = 0.02;
  let curEyeOpen = 0.95;
  let curSquint = 0.05;
  let curBrowRaise = 0.15;
  let curBrowAngle = 0;
  let curBrowAsym = 0;
  let curLookUp = 0;
  let curWorked = 0;
  let blink = 0;
  let nextBlink = 2.4;
  let blinkPhase = -1;
  let orbit = 0;
  let orbitSpeed = 1;

  function mouthTarget(state: MouthState) {
    const p = visemeParams(state.shape);
    const w = clamp01(state.weight);
    return {
      open: lerp(0.05, p.open, w),
      width: lerp(0.5, p.width, w),
      round: lerp(0.15, p.round, w),
      teeth: p.teeth * w,
      tongue: p.tongue * w,
      teethOnLip: p.teethOnLip && w > 0.2 ? 1 : 0,
    };
  }

  function update(frame: Parameters<LookHandle["update"]>[0]): void {
    const dt = lastTime < 0 ? 0.016 : Math.min(0.06, Math.max(0.001, frame.time - lastTime));
    lastTime = frame.time;
    const motion = frame.motion;
    if (motion) frozen = frame.time;
    const t = frozen;
    const face = faceParams(frame.forceFace ?? frame.face);
    const mouth = mouthTarget(frame.forceMouth ?? frame.mouth);
    const fast = snap || frame.forceMouth ? 1 : Math.min(1, dt * 20);
    const faceK = snap || frame.forceFace ? 1 : Math.min(1, dt * 9);

    curOpen = lerp(curOpen, mouth.open, fast);
    curWidth = lerp(curWidth, mouth.width, fast);
    curRound = lerp(curRound, mouth.round, fast);
    curTeeth = lerp(curTeeth, mouth.teeth, fast);
    curTeethOnLip = lerp(curTeethOnLip, mouth.teethOnLip, fast);
    curTongue = lerp(curTongue, mouth.tongue, fast);

    curSmile = lerp(curSmile, face.smile, faceK);
    curJaw = lerp(curJaw, face.jaw, faceK);
    curEyeOpen = lerp(curEyeOpen, face.eyeOpen, faceK);
    curSquint = lerp(curSquint, face.squint, faceK);
    curBrowRaise = lerp(curBrowRaise, face.browRaise, faceK);
    curBrowAngle = lerp(curBrowAngle, face.browAngle, faceK);
    curBrowAsym = lerp(curBrowAsym, face.browAsym, faceK);
    curLookUp = lerp(curLookUp, face.lookUp, faceK);

    if (motion && !frame.forceFace && !frame.forceMouth) {
      nextBlink -= dt;
      if (blinkPhase < 0 && t > nextBlink) blinkPhase = 0;
      if (blinkPhase >= 0) {
        blinkPhase += dt;
        if (blinkPhase < 0.09) blink = blinkPhase / 0.09;
        else if (blinkPhase < 0.14) blink = 1;
        else if (blinkPhase < 0.3) blink = 1 - (blinkPhase - 0.14) / 0.16;
        else {
          blink = 0;
          blinkPhase = -1;
          nextBlink = t + 3.1 + ((Math.sin(t * 11.37) + 1) / 2) * 2.8;
        }
      }
    } else if (frame.blinkOverride !== undefined) {
      blink = clamp01(frame.blinkOverride);
    } else if (frame.forceFace || frame.forceMouth) {
      blink = 0;
    }
    const blinkNow = frame.blinkOverride !== undefined ? clamp01(frame.blinkOverride) : blink;

    const workedTarget = frame.forceFace || frame.forceMouth ? workedUp(frame.forceFace ?? frame.face, { shape: "rest", weight: 0 }, false) : workedUp(frame.face, frame.mouth, frame.speaking);
    curWorked = lerp(curWorked, workedTarget, snap ? 1 : Math.min(1, dt * 4));

    const u = uniformBase;
    u.uTime.value = t;
    u.uMotion.value = motion ? 1 : 0;
    u.uPointBase.value = Math.max(0.4, 0.0105 * frame.pixelsPerUnit);
    u.uFocusDist.value = frame.focusDist;
    u.uMouthOpen.value = clamp01(curOpen + curJaw * 0.4);
    u.uMouthWidth.value = curWidth;
    u.uMouthRound.value = curRound;
    u.uTeeth.value = curTeeth;
    u.uTeethOnLip.value = curTeethOnLip;
    u.uTongue.value = curTongue;
    u.uFaceSmile.value = curSmile;
    u.uJaw.value = curJaw;
    u.uEyeOpen.value = curEyeOpen;
    u.uSquint.value = curSquint;
    u.uBlink.value = blinkNow;
    u.uBrowRaise.value = curBrowRaise;
    u.uBrowAngle.value = curBrowAngle;
    u.uBrowAsym.value = curBrowAsym;
    u.uLookUp.value = curLookUp;
    u.uWorked.value = curWorked;

    if (motion) {
      orbitSpeed = 1 + curWorked * 3.4;
      orbit += dt * orbitSpeed;
    }
    for (let i = 0; i < fireballs.length; i += 1) {
      const fb = fireballs[i];
      const a = fb.phase + orbit * fb.speed;
      const r = fb.radius * (1 + 0.08 * Math.sin(t * 1.7 + i) * (motion ? 1 : 0));
      fb.group.position.set(Math.cos(a) * r, 1.72 + Math.sin(a * 1.4 + fb.tilt) * r * 0.42, Math.sin(a) * r * 0.62 + 0.1);
      const pulse = 1 + 0.12 * Math.sin(t * 6 + i * 2) * (motion ? 1 : 0);
      fb.group.scale.setScalar(pulse * (1 + curWorked * 0.25));
    }
    (backGlow.material as THREE.SpriteMaterial).opacity = 0.3 + 0.1 * curWorked + (motion ? 0.04 * Math.sin(t * 2) : 0);

    if (motion && !frame.forceFace) {
      root.position.y = Math.sin(t * 0.9) * 0.015;
      root.rotation.y = Math.sin(t * 0.4) * 0.03 + (frame.lookAt ? frame.lookAt.x * 0.05 : 0);
    } else {
      root.position.y = 0;
      root.rotation.y = 0;
    }
    snap = false;
  }

  return {
    kind: "fire",
    object: root,
    focus: { center: new THREE.Vector3(0, 1.55, 0), height: 2.85, width: 2.5 },
    update,
    dispose() {
      geometry.dispose();
      material.dispose();
      glowTex.dispose();
      fireballGlow.dispose();
      disposeTree(root);
    },
  };
}
