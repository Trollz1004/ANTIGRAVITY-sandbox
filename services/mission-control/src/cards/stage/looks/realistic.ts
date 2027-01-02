import * as THREE from "three";
import { faceParams, visemeParams } from "./params.ts";
import type { LookHandle, MouthState } from "./look.ts";
import { disposeTree, canvasTexture } from "../../world/kit.ts";

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

/**
 * Realistic Claudia: an original three.js adult woman with red hair and a dark
 * striped suit. Soft key light, warm edge one side, cool edge the other.
 * Her mouth runs all 15 viseme shapes, and her face has eight gentle moods.
 */
export function createRealistic(): LookHandle {
  const root = new THREE.Group();
  root.name = "claudia-realistic";

  const skin = new THREE.MeshStandardMaterial({ color: 0xf0c3a8, roughness: 0.58, metalness: 0 });
  const skinShade = new THREE.MeshStandardMaterial({ color: 0xdaa58c, roughness: 0.62, metalness: 0 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0xb84a56, roughness: 0.38, metalness: 0.02 });
  const interiorMat = new THREE.MeshStandardMaterial({ color: 0x2a0a12, roughness: 0.85, metalness: 0 });
  const teethMat = new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.28, metalness: 0 });
  const tongueMat = new THREE.MeshStandardMaterial({ color: 0xd9737f, roughness: 0.45, metalness: 0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xb5402a, roughness: 0.44, metalness: 0.06 });
  const hairDark = new THREE.MeshStandardMaterial({ color: 0x8d2d1d, roughness: 0.5, metalness: 0.04 });
  const hairLight = new THREE.MeshStandardMaterial({ color: 0xd45c34, roughness: 0.4, metalness: 0.08 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0x7d2a1d, roughness: 0.6, metalness: 0 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf7f2e8, roughness: 0.24, metalness: 0 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x3c847b, roughness: 0.2, metalness: 0.05 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0e111d, roughness: 0.2, metalness: 0 });
  const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xe9b79c, roughness: 0.6, metalness: 0 });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x3a1c16, roughness: 0.6, metalness: 0 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.7, metalness: 0 });
  const tieMat = new THREE.MeshStandardMaterial({ color: 0x171a55, roughness: 0.5, metalness: 0.1 });
  const lapelMat = new THREE.MeshStandardMaterial({ color: 0x12172c, roughness: 0.52, metalness: 0.12 });

  const stripe = canvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = "#1a2036";
    ctx.fillRect(0, 0, w, h);
    for (let x = 4; x < w; x += 14) {
      ctx.fillStyle = "#4d5a8f";
      ctx.fillRect(x, 0, 2, h);
    }
    for (let x = 10; x < w; x += 14) {
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(x, 0, 1, h);
    }
  });
  stripe.wrapS = stripe.wrapT = THREE.RepeatWrapping;
  stripe.repeat.set(5, 2);
  const suitMat = new THREE.MeshStandardMaterial({ map: stripe, roughness: 0.5, metalness: 0.15 });

  // ---------- body (static) ----------
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.31, 0.58, 0.9, 36), suitMat);
  torso.scale.z = 0.62;
  torso.position.y = 0.5;
  body.add(torso);
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.24, 24, 18), suitMat);
    shoulder.scale.set(1.1, 0.82, 0.86);
    shoulder.position.set(side * 0.38, 0.87, 0);
    body.add(shoulder);
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.105, 0.62, 8, 16), suitMat);
    arm.position.set(side * 0.55, 0.5, 0);
    arm.rotation.z = side * 0.06;
    body.add(arm);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.13, 0.3, 24), skin);
  neck.position.y = 1.18;
  body.add(neck);

  const vShape = new THREE.Shape();
  vShape.moveTo(-0.17, 0.97);
  vShape.lineTo(0.17, 0.97);
  vShape.lineTo(0.035, 0.54);
  vShape.lineTo(-0.035, 0.54);
  vShape.closePath();
  const shirt = new THREE.Mesh(new THREE.ShapeGeometry(vShape), shirtMat);
  shirt.position.set(0, 0, 0.226);
  body.add(shirt);
  for (const side of [-1, 1]) {
    const lapel = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.44, 0.03), lapelMat);
    lapel.position.set(side * 0.125, 0.79, 0.243);
    lapel.rotation.z = side * 0.24;
    body.add(lapel);
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.07, 0.025), shirtMat);
    collar.position.set(side * 0.085, 0.955, 0.232);
    collar.rotation.z = side * -0.5;
    body.add(collar);
  }
  const tie = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.34, 0.02), tieMat);
  tie.position.set(0, 0.77, 0.248);
  body.add(tie);
  const knot = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.06, 0.03), tieMat);
  knot.position.set(0, 0.95, 0.25);
  body.add(knot);

  // ---------- head pivot ----------
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.24, 0);
  root.add(headPivot);
  const headCore = new THREE.Group();
  headCore.position.set(0, -1.24, 0);
  headPivot.add(headCore);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.34, 48, 36), skin);
  head.scale.set(0.926, 1.1, 0.97);
  head.position.set(0, 1.64, 0);
  headCore.add(head);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.2, 28, 20), skin);
  chin.scale.set(0.9, 0.72, 0.72);
  chin.position.set(0, 1.38, 0.11);
  headCore.add(chin);
  for (const side of [-1, 1]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.06, 16, 12), skinShade);
    ear.scale.set(0.5, 1, 0.8);
    ear.position.set(side * 0.305, 1.655, 0.0);
    headCore.add(ear);
    const cheek = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), skin);
    cheek.scale.set(1, 0.8, 0.55);
    cheek.position.set(side * 0.145, 1.6, 0.235);
    headCore.add(cheek);
  }

  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.036, 0.1, 6, 12), skinShade);
  nose.position.set(0, 1.655, 0.315);
  nose.rotation.x = -0.16;
  headCore.add(nose);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.04, 16, 12), skin);
  noseTip.position.set(0, 1.612, 0.345);
  headCore.add(noseTip);

  // ---------- hair ----------
  const hair = new THREE.Group();
  headCore.add(hair);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.385, 40, 22, 0, Math.PI * 2, 0, Math.PI * 0.34), hairMat);
  cap.scale.set(0.98, 1.08, 1.03);
  cap.position.set(0, 1.63, -0.02);
  hair.add(cap);
  const backShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.39, 40, 26, Math.PI / 2 + 0.86, Math.PI * 2 - 1.72, Math.PI * 0.24, Math.PI * 0.66),
    hairMat,
  );
  backShell.scale.set(0.98, 1.12, 1.04);
  backShell.position.set(0, 1.62, -0.03);
  hair.add(backShell);
  const backVolume = new THREE.Mesh(new THREE.SphereGeometry(0.3, 28, 20), hairDark);
  backVolume.scale.set(1.06, 1.16, 0.78);
  backVolume.position.set(0, 1.66, -0.22);
  hair.add(backVolume);
  const backFall = new THREE.Mesh(new THREE.CapsuleGeometry(0.2, 0.42, 8, 16), hairDark);
  backFall.scale.set(1.25, 1, 0.62);
  backFall.position.set(0, 1.22, -0.2);
  hair.add(backFall);

  // wavy side locks
  for (const side of [-1, 1]) {
    const knots: Array<[number, number, number, number, THREE.Material]> = [
      [0.31, 1.83, 0.08, 0.16, hairLight],
      [0.36, 1.68, 0.06, 0.15, hairMat],
      [0.345, 1.52, 0.07, 0.14, hairLight],
      [0.33, 1.37, 0.05, 0.13, hairMat],
      [0.3, 1.24, 0.02, 0.11, hairDark],
    ];
    for (const [x, y, z, r, mat] of knots) {
      const lock = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), mat);
      lock.scale.set(0.86, 1.18, 0.92);
      lock.position.set(side * x, y, z);
      lock.rotation.z = side * 0.18;
      hair.add(lock);
    }
  }
  // swept fringe across the forehead
  for (const [x, y, z, r, rx, rz, mat] of [
    [-0.2, 1.885, 0.2, 0.13, 0.45, 0.25, hairLight],
    [-0.04, 1.9, 0.25, 0.13, 0.4, 0.05, hairMat],
    [0.13, 1.9, 0.23, 0.12, 0.38, -0.2, hairLight],
    [0.26, 1.84, 0.13, 0.105, 0.3, -0.55, hairMat],
    [-0.29, 1.82, 0.1, 0.1, 0.3, 0.6, hairMat],
  ] as const) {
    const strand = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), mat);
    strand.scale.set(1.25, 0.62, 0.8);
    strand.position.set(x, y, z);
    strand.rotation.set(rx, 0, rz);
    hair.add(strand);
  }
  // crown lift and a shine streak
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.19, 22, 16), hairLight);
  crown.scale.set(1.35, 0.55, 0.95);
  crown.position.set(0.06, 2.01, 0.03);
  crown.rotation.z = -0.15;
  hair.add(crown);
  const crest = new THREE.Mesh(new THREE.SphereGeometry(0.14, 18, 14), hairMat);
  crest.scale.set(1.1, 0.7, 0.8);
  crest.position.set(-0.13, 2.0, -0.02);
  hair.add(crest);

  // ---------- eyes ----------
  interface EyeRig {
    side: number;
    group: THREE.Group;
    gaze: THREE.Group;
    upperLid: THREE.Mesh;
    lowerLid: THREE.Mesh;
    lash: THREE.Mesh;
    iris: THREE.Mesh;
    pupil: THREE.Mesh;
    sparkle: THREE.Mesh;
  }
  const EYE_Y = 1.72;
  const EYE_Z = 0.274;
  const eyes: EyeRig[] = [];
  for (const side of [-1, 1]) {
    const eyeGroup = new THREE.Group();
    eyeGroup.position.set(side * 0.122, EYE_Y, EYE_Z);
    eyeGroup.rotation.y = side * 0.1;
    headCore.add(eyeGroup);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.062, 24, 18), eyeWhite);
    white.scale.set(1.14, 0.84, 0.62);
    eyeGroup.add(white);
    const gaze = new THREE.Group();
    eyeGroup.add(gaze);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.031, 20, 16), irisMat);
    iris.scale.set(1, 1, 0.5);
    iris.position.set(0, 0, 0.036);
    gaze.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0155, 16, 12), pupilMat);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(0, 0, 0.047);
    gaze.add(pupil);
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.0065, 10, 8), sparkleMat);
    sparkle.position.set(-0.012, 0.012, 0.054);
    gaze.add(sparkle);

    const upperLid = new THREE.Mesh(new THREE.SphereGeometry(0.07, 24, 16), lidMat);
    upperLid.scale.set(1.14, 0.62, 0.78);
    upperLid.position.set(0, 0.046, 0.014);
    eyeGroup.add(upperLid);
    const lowerLid = new THREE.Mesh(new THREE.SphereGeometry(0.055, 20, 14), lidMat);
    lowerLid.scale.set(1.16, 0.36, 0.66);
    lowerLid.position.set(0, -0.048, 0.012);
    eyeGroup.add(lowerLid);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.105, 0.011, 0.012), lashMat);
    lash.position.set(0, 0.034, 0.05);
    eyeGroup.add(lash);

    eyes.push({ side, group: eyeGroup, gaze, upperLid, lowerLid, lash, iris, pupil, sparkle });
  }

  // ---------- eyebrows ----------
  const brows: Array<{ side: number; group: THREE.Group; base: THREE.Vector3 }> = [];
  for (const side of [-1, 1]) {
    const group = new THREE.Group();
    const base = new THREE.Vector3(side * 0.124, 1.812, 0.288);
    group.position.copy(base);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.0135, 0.105, 5, 10), browMat);
    brow.rotation.z = Math.PI / 2;
    brow.scale.set(1, 1, 0.7);
    const outer = new THREE.Mesh(new THREE.CapsuleGeometry(0.011, 0.05, 4, 8), browMat);
    outer.position.set(side * 0.068, -0.008, 0);
    outer.rotation.z = Math.PI / 2 + side * 0.3;
    group.add(brow, outer);
    headCore.add(group);
    brows.push({ side, group, base });
  }

  // ---------- mouth ----------
  const MOUTH_Y = 1.5;
  const mouthGroup = new THREE.Group();
  mouthGroup.position.set(0, MOUTH_Y, 0.3);
  headCore.add(mouthGroup);

  const interior = new THREE.Mesh(new THREE.SphereGeometry(0.06, 24, 16), interiorMat);
  interior.scale.set(1.3, 0.7, 0.22);
  interior.position.set(0, 0, -0.008);
  mouthGroup.add(interior);

  const upperTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.03, 0.014), teethMat);
  upperTeeth.position.set(0, 0.012, 0.005);
  mouthGroup.add(upperTeeth);
  const lowerTeeth = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.02, 0.012), teethMat);
  lowerTeeth.position.set(0, -0.03, -0.002);
  mouthGroup.add(lowerTeeth);
  const tongue = new THREE.Mesh(new THREE.SphereGeometry(0.033, 18, 12), tongueMat);
  tongue.scale.set(1.25, 0.52, 0.62);
  tongue.position.set(0, -0.01, -0.001);
  mouthGroup.add(tongue);

  const upperLip = new THREE.Group();
  mouthGroup.add(upperLip);
  const upperLobeL = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), lipMat);
  const upperLobeR = new THREE.Mesh(new THREE.SphereGeometry(0.05, 20, 14), lipMat);
  for (const [mesh, side] of [[upperLobeL, -1], [upperLobeR, 1]] as const) {
    mesh.scale.set(0.95, 0.36, 0.5);
    mesh.position.set(side * 0.038, 0, 0);
    mesh.rotation.z = side * -0.16;
    upperLip.add(mesh);
  }
  const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(0.062, 22, 14), lipMat);
  lowerLip.scale.set(1.15, 0.44, 0.54);
  lowerLip.position.set(0, -0.032, 0.008);
  mouthGroup.add(lowerLip);

  // ---------- lights ----------
  const keyLight = new THREE.DirectionalLight(0xfff3e8, 1.9);
  keyLight.position.set(1.4, 2.8, 3.4);
  root.add(keyLight);
  root.add(keyLight.target);
  keyLight.target.position.set(0, 1.55, 0);
  const warmRim = new THREE.DirectionalLight(0xffb27a, 1.4);
  warmRim.position.set(2.8, 2.2, -1.2);
  root.add(warmRim);
  const coolRim = new THREE.DirectionalLight(0x86a8ff, 1.6);
  coolRim.position.set(-2.8, 1.9, -1.2);
  root.add(coolRim);
  const fill = new THREE.DirectionalLight(0xbfd0ff, 0.45);
  fill.position.set(-1.4, 1.6, 2.6);
  root.add(fill);

  // ---------- state ----------
  let lastTime = -1;
  let snap = true;
  let curOpen = 0.04;
  let curWidth = 0.5;
  let curRound = 0.15;
  let curTeeth = 0;
  let curTongue = 0;
  let curPress = 0;
  let curTeethOnLip = false;
  let curBrowRaise = 0.15;
  let curBrowAngle = 0;
  let curBrowAsym = 0;
  let curEyeOpen = 0.95;
  let curSquint = 0.05;
  let curSmile = 0.35;
  let curJaw = 0.02;
  let curTilt = 0.02;
  let curPitch = 0;
  let curLookUp = 0;
  let warmNow = 1.4;
  let keyNow = 1.9;
  let blink = 0;
  let nextBlink = 2.2;
  let blinkPhase = -1;
  let browPop = 0;
  let nextBrowPop = 4.5;
  let dartX = 0;
  let dartY = 0;
  let dartTargetX = 0;
  let dartTargetY = 0;
  let nextDart = 1.2;
  let eyeOpenNow = 1;

  function mouthTarget(state: MouthState) {
    const p = visemeParams(state.shape);
    const w = clamp01(state.weight);
    return {
      open: lerp(0.05, p.open, w),
      width: lerp(0.5, p.width, w),
      round: lerp(0.15, p.round, w),
      teeth: p.teeth * w,
      tongue: p.tongue * w,
      press: p.press * w,
      teethOnLip: p.teethOnLip && w > 0.2,
    };
  }

  function update(frame: Parameters<LookHandle["update"]>[0]): void {
    const dt = lastTime < 0 ? 0.016 : Math.min(0.06, Math.max(0.001, frame.time - lastTime));
    lastTime = frame.time;
    const t = frame.time;
    const motion = frame.motion;
    const face = faceParams(frame.forceFace ?? frame.face);
    const mouth = mouthTarget(frame.forceMouth ?? frame.mouth);
    const fast = snap || frame.forceMouth ? 1 : Math.min(1, dt * 20);
    const faceK = snap || frame.forceFace ? 1 : Math.min(1, dt * 9);

    curOpen = lerp(curOpen, mouth.open, fast);
    curWidth = lerp(curWidth, mouth.width, fast);
    curRound = lerp(curRound, mouth.round, fast);
    curTeeth = lerp(curTeeth, mouth.teeth, fast);
    curTongue = lerp(curTongue, mouth.tongue, fast);
    curPress = lerp(curPress, mouth.press, fast);
    curTeethOnLip = mouth.teethOnLip;

    curBrowRaise = lerp(curBrowRaise, face.browRaise, faceK);
    curBrowAngle = lerp(curBrowAngle, face.browAngle, faceK);
    curBrowAsym = lerp(curBrowAsym, face.browAsym, faceK);
    curEyeOpen = lerp(curEyeOpen, face.eyeOpen, faceK);
    curSquint = lerp(curSquint, face.squint, faceK);
    curSmile = lerp(curSmile, face.smile, faceK);
    curJaw = lerp(curJaw, face.jaw, faceK);
    curTilt = lerp(curTilt, face.tilt, faceK);
    curPitch = lerp(curPitch, face.pitch, faceK);
    curLookUp = lerp(curLookUp, face.lookUp, faceK);

    // idle timers (real clock)
    if (motion && !frame.forceFace && !frame.forceMouth) {
      nextBlink -= dt;
      if (blinkPhase < 0 && t > nextBlink) {
        blinkPhase = 0;
      }
      if (blinkPhase >= 0) {
        blinkPhase += dt;
        if (blinkPhase < 0.09) blink = blinkPhase / 0.09;
        else if (blinkPhase < 0.14) blink = 1;
        else if (blinkPhase < 0.29) blink = 1 - (blinkPhase - 0.14) / 0.15;
        else {
          blink = 0;
          blinkPhase = -1;
          nextBlink = t + 2.8 + ((Math.sin(t * 12.9898) + 1) / 2) * 2.6;
        }
      }
      nextDart -= dt;
      if (nextDart <= 0) {
        nextDart = 1.4 + ((Math.sin(t * 7.233) + 1) / 2) * 2.2;
        dartTargetX = ((Math.sin(t * 3.71) + 1) / 2 - 0.5) * 0.03;
        dartTargetY = ((Math.sin(t * 5.13) + 1) / 2 - 0.5) * 0.018;
      }
      dartX = lerp(dartX, dartTargetX, Math.min(1, dt * 9));
      dartY = lerp(dartY, dartTargetY, Math.min(1, dt * 9));
      nextBrowPop -= dt;
      if (nextBrowPop <= 0) {
        nextBrowPop = 4.6 + ((Math.sin(t * 9.11) + 1) / 2) * 3;
        browPop = 1;
      }
      browPop = Math.max(0, browPop - dt * 2.2);
    } else if (frame.blinkOverride !== undefined) {
      blink = clamp01(frame.blinkOverride);
    } else {
      blink = 0;
    }
    const blinkNow = frame.blinkOverride !== undefined ? clamp01(frame.blinkOverride) : blink;

    // eyes
    const openRaw = Math.max(0, curEyeOpen - curSquint * 0.4);
    eyeOpenNow = lerp(eyeOpenNow, openRaw, snap || frame.blinkOverride !== undefined ? 1 : Math.min(1, dt * 16));
    // Expressions narrow the eyes but never hide the iris; a blink still closes them fully.
    const openFactor = clamp01((0.62 + 0.38 * eyeOpenNow) * (1 - blinkNow));
    const lookX = frame.lookAt ? frame.lookAt.x * 0.02 : 0;
    const lookY = frame.lookAt ? frame.lookAt.y * 0.012 : 0;
    const gazeX = (motion && !frame.forceFace ? dartX : 0) + lookX;
    const gazeY = (motion && !frame.forceFace ? dartY : 0) + lookY + curLookUp * 0.022;
    for (const eye of eyes) {
      eye.gaze.position.set(gazeX, gazeY, 0);
      const lidY = -0.004 + 0.05 * openFactor;
      const lidScale = 1.04 - 0.44 * openFactor;
      eye.upperLid.position.y = lidY;
      eye.upperLid.scale.y = lidScale;
      eye.lash.position.y = lidY - 0.07 * lidScale * 0.62;
      const eyeScale = 0.88 + Math.min(1.25, curEyeOpen) * 0.18;
      eye.iris.scale.set(eyeScale, eyeScale, 0.5);
      eye.pupil.scale.set(eyeScale, eyeScale, 0.5);
      eye.lowerLid.position.y = -0.048 + curSquint * 0.012;
    }

    // brows
    for (const brow of brows) {
      const asym = brow.side > 0 ? curBrowAsym * 0.045 : 0;
      const pop = motion && !frame.forceFace ? browPop * 0.016 : 0;
      brow.group.position.set(
        brow.base.x,
        brow.base.y + curBrowRaise * 0.045 + asym + pop,
        brow.base.z,
      );
      brow.group.rotation.z = -brow.side * curBrowAngle * 0.45 + brow.side * 0.04;
    }

    // mouth
    const smile = curSmile;
    const jaw = curJaw * 0.4;
    const open = clamp01(curOpen + jaw * (curPress > 0.5 ? 0 : 1));
    const halfW = (0.03 + 0.072 * curWidth) * (1 - curRound * 0.16);
    const press = curPress;
    const cornerLift = smile * 0.014;
    const upperY = 0.016 + open * 0.028 + press * -0.004 + (curTeethOnLip ? 0.012 : 0) + cornerLift;
    const lowerY = -0.022 - open * 0.07 + press * 0.012 + cornerLift * 0.6 - (curTeethOnLip ? -0.002 : 0);
    upperLip.position.y = upperY - 0.02;
    for (const [mesh, side] of [[upperLobeL, -1], [upperLobeR, 1]] as const) {
      mesh.position.x = side * halfW * 0.5;
      mesh.scale.x = Math.max(0.35, halfW / 0.05);
      mesh.rotation.z = side * -0.16 + side * smile * 0.25;
    }
    lowerLip.position.y = lowerY + 0.028;
    lowerLip.scale.x = Math.max(0.4, (halfW + 0.012) / 0.062);
    lowerLip.scale.y = 0.44 + open * 0.1;
    lowerLip.rotation.z = 0;

    // interior: dark gap between lips only when open
    const gap = Math.max(0, lowerY + 0.028 - 0.026 - (upperY - 0.02 - 0.018));
    const showInside = open > 0.045 && press < 0.5;
    interior.visible = showInside;
    if (showInside) {
      interior.scale.set(Math.max(0.4, (halfW * 1.55) / 0.06), Math.max(0.12, (gap * 0.9) / 0.06 + 0.18), 0.22);
      interior.position.y = (upperY - 0.02 - 0.018 + lowerY + 0.028 - 0.026) / 2;
    }
    // teeth
    const teethShow = curTeeth > 0.04 && press < 0.5;
    upperTeeth.visible = teethShow;
    if (teethShow) {
      const tw = halfW * 1.32;
      upperTeeth.scale.set(tw / 0.095, Math.min(1, 0.45 + curTeeth * 0.8), 1);
      upperTeeth.position.set(0, curTeethOnLip ? upperY - 0.03 : upperY - 0.026 - open * 0.004, 0.004);
    }
    const lowerShow = open > 0.4 && curTeeth > 0.1 && press < 0.5;
    lowerTeeth.visible = lowerShow;
    if (lowerShow) {
      lowerTeeth.position.set(0, lowerY + 0.036, -0.001);
      lowerTeeth.scale.set((halfW * 1.1) / 0.08, 1, 1);
    }
    // tongue
    const tongueShow = curTongue > 0.08 && press < 0.5;
    tongue.visible = tongueShow;
    if (tongueShow) {
      const up = curTongue;
      tongue.position.set(0, lowerY + 0.034 + up * 0.036, 0.001);
      tongue.scale.set((halfW * 1.1) / 0.033, 0.5 + up * 0.1, 0.62);
    }

    // head and body idle life
    const sway = motion && !frame.forceFace ? Math.sin(t * 0.5) * 0.014 : 0;
    const nod = motion && !frame.forceFace ? Math.sin(t * 0.37) * 0.012 : 0;
    const turn = motion && !frame.forceFace ? Math.sin(t * 0.31) * 0.035 : 0;
    headPivot.rotation.z = curTilt + sway;
    headPivot.rotation.x = curPitch + nod;
    headPivot.rotation.y = turn + (frame.lookAt ? frame.lookAt.x * 0.07 : 0);
    headPivot.position.y = 1.24 + (motion && !frame.forceFace ? Math.sin(t * 1.1) * 0.004 : 0);
    torso.scale.y = 1 + (motion && !frame.forceFace ? Math.sin(t * 1.1) * 0.006 : 0);

    // mood lighting
    const stream = frame.mood === "stream";
    warmNow = lerp(warmNow, stream ? 2.2 : 1.25, snap ? 1 : Math.min(1, dt * 2.5));
    keyNow = lerp(keyNow, stream ? 2.05 : 1.75, snap ? 1 : Math.min(1, dt * 2.5));
    warmRim.intensity = warmNow;
    keyLight.intensity = keyNow;
    coolRim.intensity = stream ? 2.0 : 1.45;

    snap = false;
  }

  return {
    kind: "realistic",
    object: root,
    focus: { center: new THREE.Vector3(0, 1.44, 0), height: 2.28, width: 1.5 },
    update,
    dispose() {
      disposeTree(root);
    },
  };
}
