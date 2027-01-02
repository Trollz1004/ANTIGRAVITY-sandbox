import * as THREE from "three";
import { visemeParams } from "./params.ts";
import type { LookHandle, MouthState } from "./look.ts";
import { canvasTexture, disposeTree } from "../../world/kit.ts";

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}
function lerp(a: number, b: number, k: number): number {
  return a + (b - a) * k;
}

interface MouthDraw {
  open: number;
  width: number;
  round: number;
  teeth: number;
  tongue: number;
  press: number;
  teethOnLip: boolean;
  smile: number;
}

function drawMouth(ctx: CanvasRenderingContext2D, w: number, h: number, m: MouthDraw): void {
  ctx.clearRect(0, 0, w, h);
  const cx = w / 2;
  const cy = h / 2 + 2;
  const halfW = (30 + m.width * 56) * (1 - m.round * 0.3);
  const openH = m.open * 50 * (1 + m.round * 0.28);
  const smile = m.smile * 10;
  const lip = "#B33F4C";
  const lipDark = "#7E2634";
  const cornerY = cy + (1 - m.open) * -smile * 0.4 + (m.open > 0.05 ? 0 : smile * 0.2);
  const left = { x: cx - halfW, y: cornerY };
  const right = { x: cx + halfW, y: cornerY };

  if (m.press > 0.5 || m.open < 0.035) {
    // Pressed, closed lips: one smooth closed shape with a center line.
    ctx.beginPath();
    ctx.moveTo(left.x, left.y);
    ctx.quadraticCurveTo(cx - halfW * 0.45, cy - 16 - smile * 0.3, cx, cy - 11 - smile * 0.2);
    ctx.quadraticCurveTo(cx + halfW * 0.45, cy - 16 - smile * 0.3, right.x, right.y);
    ctx.quadraticCurveTo(cx + halfW * 0.4, cy + 18, cx, cy + 20);
    ctx.quadraticCurveTo(cx - halfW * 0.4, cy + 18, left.x, left.y);
    ctx.closePath();
    ctx.fillStyle = lip;
    ctx.fill();
    ctx.strokeStyle = lipDark;
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(left.x + 6, left.y);
    ctx.quadraticCurveTo(cx, cy + 1 + smile * 0.2, right.x - 6, right.y);
    ctx.strokeStyle = "rgba(70,18,28,0.85)";
    ctx.lineWidth = 3;
    ctx.stroke();
    return;
  }

  const halfH = Math.max(5, openH / 2);
  const topY = cy - halfH;
  const botY = cy + halfH;

  // inside of the mouth
  ctx.beginPath();
  ctx.ellipse(cx, cy, halfW * 0.86, halfH * 0.84, 0, 0, Math.PI * 2);
  ctx.fillStyle = "#3A0A12";
  ctx.fill();

  // teeth
  if (m.teeth > 0.05) {
    const tw = halfW * 0.68;
    const th = Math.min(18, Math.max(7, halfH * 0.42)) * Math.min(1, 0.5 + m.teeth * 0.6);
    ctx.fillStyle = "#FBF6EA";
    ctx.beginPath();
    ctx.roundRect(cx - tw, topY + (m.teethOnLip ? halfH * 0.12 : halfH * 0.08), tw * 2, th, 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(180,170,160,0.6)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 6; i += 1) {
      const tx = cx - tw + (tw * 2 * i) / 6;
      ctx.beginPath();
      ctx.moveTo(tx, topY + (m.teethOnLip ? halfH * 0.12 : halfH * 0.08));
      ctx.lineTo(tx, topY + (m.teethOnLip ? halfH * 0.12 : halfH * 0.08) + th);
      ctx.stroke();
    }
    if (m.teethOnLip) {
      ctx.beginPath();
      ctx.moveTo(cx - tw, topY + halfH * 0.12 + th);
      ctx.lineTo(cx + tw, topY + halfH * 0.12 + th);
      ctx.strokeStyle = "rgba(90,30,40,0.7)";
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (m.open > 0.5) {
      ctx.fillStyle = "#FBF6EA";
      ctx.beginPath();
      ctx.roundRect(cx - tw * 0.8, botY - th * 0.7 - halfH * 0.06, tw * 1.6, th * 0.7, 4);
      ctx.fill();
    }
  }

  // tongue (raised for L)
  if (m.tongue > 0.12) {
    const raise = m.tongue;
    ctx.fillStyle = "#E07682";
    ctx.beginPath();
    ctx.ellipse(cx, cy + halfH * (0.35 - raise * 0.72), halfW * 0.42, Math.max(7, halfH * 0.42), 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "rgba(255,190,196,0.55)";
    ctx.beginPath();
    ctx.ellipse(cx - halfW * 0.08, cy + halfH * (0.28 - raise * 0.8), halfW * 0.16, Math.max(3, halfH * 0.14), 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // upper lip
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.quadraticCurveTo(cx - halfW * 0.42, topY - 13 - smile * 0.35, cx, topY - 10 - smile * 0.2);
  ctx.quadraticCurveTo(cx + halfW * 0.42, topY - 13 - smile * 0.35, right.x, right.y);
  ctx.quadraticCurveTo(cx + halfW * 0.42, topY - 1, cx, topY - 1);
  ctx.quadraticCurveTo(cx - halfW * 0.42, topY - 1, left.x, left.y);
  ctx.closePath();
  ctx.fillStyle = lip;
  ctx.fill();
  ctx.strokeStyle = lipDark;
  ctx.lineWidth = 2;
  ctx.stroke();

  // lower lip
  ctx.beginPath();
  ctx.moveTo(left.x, left.y);
  ctx.quadraticCurveTo(cx - halfW * 0.45, botY + 2, cx, botY + 2);
  ctx.quadraticCurveTo(cx + halfW * 0.45, botY + 2, right.x, right.y);
  ctx.quadraticCurveTo(cx + halfW * 0.4, botY + 20, cx, botY + 22);
  ctx.quadraticCurveTo(cx - halfW * 0.4, botY + 20, left.x, left.y);
  ctx.closePath();
  ctx.fillStyle = lip;
  ctx.fill();
  ctx.strokeStyle = lipDark;
  ctx.lineWidth = 2;
  ctx.stroke();
}

function drawSign(ctx: CanvasRenderingContext2D, w: number, h: number, text: string): void {
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#FBF6EA";
  ctx.beginPath();
  ctx.roundRect(6, 6, w - 12, h - 12, 34);
  ctx.fill();
  ctx.strokeStyle = "#DCAE7E";
  ctx.lineWidth = 12;
  ctx.stroke();
  ctx.fillStyle = "#171A55";
  const words = text.split(/\s+/);
  let size = 92;
  let lines: string[] = [text];
  const maxW = w - 76;
  for (; size >= 44; size -= 4) {
    ctx.font = `800 ${size}px system-ui, "Segoe UI", sans-serif`;
    lines = [];
    let line = "";
    for (const word of words) {
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width > maxW && line) {
        lines.push(line);
        line = word;
      } else line = test;
    }
    if (line) lines.push(line);
    if (lines.length <= 3 && lines.every((l) => ctx.measureText(l).width <= maxW)) break;
  }
  ctx.font = `800 ${size}px system-ui, "Segoe UI", sans-serif`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const lineH = size * 1.04;
  const startY = h / 2 - ((lines.length - 1) * lineH) / 2 - size * 0.04;
  lines.forEach((l, i) => ctx.fillText(l, w / 2, startY + i * lineH));
  ctx.fillStyle = "#63CDC4";
  ctx.beginPath();
  ctx.arc(w / 2, h - 34, 9, 0, Math.PI * 2);
  ctx.fill();
}

/**
 * Red-haired figure: a stylized original woman with bright wavy red hair whose
 * mouth is drawn on her face, holding a state sign.
 */
export function createRedHair(): LookHandle {
  const root = new THREE.Group();
  root.name = "claudia-redhair";

  const skin = new THREE.MeshStandardMaterial({ color: 0xf3c9ae, roughness: 0.56, metalness: 0 });
  const skinShade = new THREE.MeshStandardMaterial({ color: 0xdba78d, roughness: 0.62, metalness: 0 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0xd4522c, roughness: 0.42, metalness: 0.06 });
  const hairLight = new THREE.MeshStandardMaterial({ color: 0xf07a46, roughness: 0.38, metalness: 0.08 });
  const hairDark = new THREE.MeshStandardMaterial({ color: 0xa63a1f, roughness: 0.5, metalness: 0.04 });
  const browMat = new THREE.MeshStandardMaterial({ color: 0xa8412a, roughness: 0.6, metalness: 0 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xfbf7ee, roughness: 0.22, metalness: 0 });
  const irisMat = new THREE.MeshStandardMaterial({ color: 0x3f9b7c, roughness: 0.2, metalness: 0.05 });
  const pupilMat = new THREE.MeshStandardMaterial({ color: 0x0e111d, roughness: 0.2, metalness: 0 });
  const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lidMat = new THREE.MeshStandardMaterial({ color: 0xeab89e, roughness: 0.6, metalness: 0 });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x4a2016, roughness: 0.6, metalness: 0 });
  const blouseMat = new THREE.MeshStandardMaterial({ color: 0xf4efe4, roughness: 0.68, metalness: 0 });
  const vestMat = new THREE.MeshStandardMaterial({ color: 0x1a2250, roughness: 0.55, metalness: 0.12 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe8c27a, metalness: 1, roughness: 0.25, envMapIntensity: 1.2 });
  const stickMat = new THREE.MeshStandardMaterial({ color: 0x8a5a34, roughness: 0.7, metalness: 0.05 });

  // body
  const body = new THREE.Group();
  root.add(body);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.55, 0.86, 36), blouseMat);
  torso.scale.z = 0.62;
  torso.position.y = 0.5;
  body.add(torso);
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.17, 24, 18), blouseMat);
    shoulder.scale.set(1.05, 0.86, 0.9);
    shoulder.position.set(side * 0.33, 0.87, 0);
    body.add(shoulder);
  }
  const armLeft = new THREE.Mesh(new THREE.CapsuleGeometry(0.075, 0.56, 8, 14), blouseMat);
  armLeft.position.set(-0.46, 0.5, 0);
  armLeft.rotation.z = -0.06;
  body.add(armLeft);
  const armRight = new THREE.Mesh(new THREE.CapsuleGeometry(0.07, 0.5, 8, 14), blouseMat);
  armRight.position.set(0.42, 1.0, 0.12);
  armRight.rotation.set(-0.32, 0, -0.28);
  body.add(armRight);
  const vest = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.05), vestMat);
  vest.position.set(0, 0.56, 0.2);
  body.add(vest);
  for (const y of [0.72, 0.58, 0.44]) {
    const button = new THREE.Mesh(new THREE.SphereGeometry(0.025, 12, 10), goldMat);
    button.position.set(0, y, 0.235);
    body.add(button);
  }
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.125, 0.3, 24), skin);
  neck.position.y = 1.18;
  body.add(neck);

  // head pivot
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.24, 0);
  root.add(headPivot);
  const headCore = new THREE.Group();
  headCore.position.set(0, -1.24, 0);
  headPivot.add(headCore);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.33, 44, 34), skin);
  head.scale.set(0.94, 1.1, 0.97);
  head.position.set(0, 1.63, 0);
  headCore.add(head);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.19, 26, 18), skin);
  chin.scale.set(0.9, 0.72, 0.72);
  chin.position.set(0, 1.38, 0.1);
  headCore.add(chin);
  const noseTip = new THREE.Mesh(new THREE.SphereGeometry(0.034, 14, 12), skinShade);
  noseTip.position.set(0, 1.6, 0.325);
  headCore.add(noseTip);
  const nose = new THREE.Mesh(new THREE.CapsuleGeometry(0.03, 0.08, 5, 10), skinShade);
  nose.position.set(0, 1.65, 0.306);
  headCore.add(nose);

  // hair: bigger, brighter, wavy curls
  const hair = new THREE.Group();
  headCore.add(hair);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.39, 36, 22, 0, Math.PI * 2, 0, Math.PI * 0.35), hairMat);
  cap.scale.set(1.02, 1.12, 1.05);
  cap.position.set(0, 1.64, -0.02);
  hair.add(cap);
  const backShell = new THREE.Mesh(
    new THREE.SphereGeometry(0.4, 36, 24, Math.PI / 2 + 0.82, Math.PI * 2 - 1.64, Math.PI * 0.22, Math.PI * 0.72),
    hairMat,
  );
  backShell.scale.set(1.02, 1.16, 1.06);
  backShell.position.set(0, 1.63, -0.03);
  hair.add(backShell);
  const bigCurls: Array<[number, number, number, number, THREE.Material, number]> = [
    [-0.38, 1.82, 0.1, 0.17, hairLight, 0.3],
    [-0.44, 1.62, 0.1, 0.17, hairMat, -0.2],
    [-0.43, 1.42, 0.08, 0.16, hairLight, 0.25],
    [-0.38, 1.22, 0.04, 0.15, hairMat, -0.3],
    [-0.46, 1.06, 0.0, 0.12, hairDark, 0.2],
    [0.38, 1.84, 0.09, 0.16, hairMat, -0.3],
    [0.45, 1.66, 0.09, 0.17, hairLight, 0.2],
    [0.44, 1.46, 0.07, 0.16, hairMat, -0.25],
    [0.39, 1.25, 0.04, 0.15, hairLight, 0.3],
    [0.47, 1.08, 0.0, 0.12, hairDark, -0.2],
  ];
  for (const [x, y, z, r, mat, rot] of bigCurls) {
    const curl = new THREE.Mesh(new THREE.SphereGeometry(r, 22, 16), mat);
    curl.scale.set(0.9, 1.2, 0.95);
    curl.position.set(x, y, z);
    curl.rotation.z = rot;
    hair.add(curl);
  }
  const topCurls: Array<[number, number, number, number, THREE.Material]> = [
    [-0.24, 1.95, 0.14, 0.15, hairMat],
    [-0.06, 2.02, 0.16, 0.15, hairLight],
    [0.14, 2.0, 0.16, 0.14, hairMat],
    [0.3, 1.92, 0.12, 0.13, hairLight],
    [0.0, 1.82, 0.27, 0.12, hairMat],
  ];
  for (const [x, y, z, r, mat] of topCurls) {
    const c = new THREE.Mesh(new THREE.SphereGeometry(r, 20, 14), mat);
    c.scale.set(1.2, 0.7, 0.85);
    c.position.set(x, y, z);
    hair.add(c);
  }
  for (const side of [-1, 1]) {
    const spiral = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.055, 12, 24, Math.PI * 1.5), side < 0 ? hairLight : hairMat);
    spiral.position.set(side * 0.42, 1.15, 0.1);
    spiral.rotation.set(0.2, side * 0.3, side * 0.8);
    hair.add(spiral);
  }
  const backFall = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.4, 8, 16), hairDark);
  backFall.scale.set(1.3, 1, 0.66);
  backFall.position.set(0, 1.24, -0.22);
  hair.add(backFall);

  // eyes
  interface EyeRig {
    group: THREE.Group;
    gaze: THREE.Group;
    upperLid: THREE.Mesh;
    lash: THREE.Mesh;
    lowerLid: THREE.Mesh;
  }
  const eyes: EyeRig[] = [];
  for (const side of [-1, 1]) {
    const group = new THREE.Group();
    group.position.set(side * 0.123, 1.71, 0.268);
    group.rotation.y = side * 0.1;
    headCore.add(group);
    const white = new THREE.Mesh(new THREE.SphereGeometry(0.068, 24, 18), eyeWhite);
    white.scale.set(1.14, 0.94, 0.62);
    group.add(white);
    const gaze = new THREE.Group();
    group.add(gaze);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.036, 20, 16), irisMat);
    iris.scale.set(1, 1, 0.5);
    iris.position.set(0, 0, 0.04);
    gaze.add(iris);
    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 16, 12), pupilMat);
    pupil.scale.set(1, 1, 0.5);
    pupil.position.set(0, 0, 0.052);
    gaze.add(pupil);
    const sparkle = new THREE.Mesh(new THREE.SphereGeometry(0.008, 10, 8), sparkleMat);
    sparkle.position.set(-0.014, 0.014, 0.059);
    gaze.add(sparkle);
    const upperLid = new THREE.Mesh(new THREE.SphereGeometry(0.078, 24, 16), lidMat);
    upperLid.scale.set(1.14, 0.62, 0.78);
    upperLid.position.set(0, 0.05, 0.014);
    group.add(upperLid);
    const lowerLid = new THREE.Mesh(new THREE.SphereGeometry(0.06, 20, 14), lidMat);
    lowerLid.scale.set(1.16, 0.36, 0.66);
    lowerLid.position.set(0, -0.052, 0.012);
    group.add(lowerLid);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.012, 0.014), lashMat);
    lash.position.set(0, 0.036, 0.058);
    group.add(lash);
    eyes.push({ group, gaze, upperLid, lash, lowerLid });
  }

  // brows
  const brows: Array<{ group: THREE.Group; base: THREE.Vector3 }> = [];
  for (const side of [-1, 1]) {
    const group = new THREE.Group();
    const base = new THREE.Vector3(side * 0.125, 1.84, 0.286);
    group.position.copy(base);
    const brow = new THREE.Mesh(new THREE.CapsuleGeometry(0.015, 0.11, 5, 10), browMat);
    brow.rotation.z = Math.PI / 2 + side * 0.12;
    group.add(brow);
    headCore.add(group);
    brows.push({ group, base });
  }

  // mouth overlay drawn on the face
  const mouthCanvas = document.createElement("canvas");
  mouthCanvas.width = 256;
  mouthCanvas.height = 128;
  const mouthCtx = mouthCanvas.getContext("2d");
  const mouthTexture = new THREE.CanvasTexture(mouthCanvas);
  mouthTexture.colorSpace = THREE.SRGBColorSpace;
  const mouthPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(0.36, 0.18),
    new THREE.MeshBasicMaterial({ map: mouthTexture, transparent: true, depthWrite: false }),
  );
  mouthPlane.position.set(0, 1.5, 0.322);
  headCore.add(mouthPlane);

  // held state sign
  const signCanvas = document.createElement("canvas");
  signCanvas.width = 512;
  signCanvas.height = 352;
  const signCtx = signCanvas.getContext("2d");
  const signTexture = new THREE.CanvasTexture(signCanvas);
  signTexture.colorSpace = THREE.SRGBColorSpace;
  signTexture.anisotropy = 4;
  const signBoard = new THREE.Group();
  const boardBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.47, 0.05), new THREE.MeshStandardMaterial({ color: 0xfbf6ea, roughness: 0.6, metalness: 0.02 }));
  signBoard.add(boardBase);
  const boardFace = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.47), new THREE.MeshBasicMaterial({ map: signTexture, transparent: true }));
  boardFace.position.z = 0.027;
  signBoard.add(boardFace);
  signBoard.position.set(0.9, 1.9, 0.18);
  signBoard.rotation.set(-0.04, -0.26, -0.07);
  root.add(signBoard);
  const stick = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.46, 10), stickMat);
  stick.position.set(0.65, 1.48, 0.23);
  stick.rotation.set(0.22, 0, -0.58);
  root.add(stick);
  const hand = new THREE.Mesh(new THREE.SphereGeometry(0.075, 18, 14), skin);
  hand.scale.set(1, 0.92, 0.9);
  hand.position.set(0.475, 1.27, 0.26);
  root.add(hand);
  for (const [x, y, z, r] of [
    [0.44, 1.31, 0.29, 0.03],
    [0.49, 1.33, 0.26, 0.028],
    [0.52, 1.28, 0.24, 0.028],
  ] as const) {
    const finger = new THREE.Mesh(new THREE.SphereGeometry(r, 12, 10), skin);
    finger.position.set(x, y, z);
    root.add(finger);
  }

  const keyLight = new THREE.DirectionalLight(0xfff3e8, 1.9);
  keyLight.position.set(1.4, 2.8, 3.4);
  root.add(keyLight);
  root.add(keyLight.target);
  keyLight.target.position.set(0.18, 1.5, 0);
  const warmRim = new THREE.DirectionalLight(0xffb27a, 1.6);
  warmRim.position.set(3, 2.2, -1.2);
  root.add(warmRim);
  const coolRim = new THREE.DirectionalLight(0x86a8ff, 1.5);
  coolRim.position.set(-2.8, 2.0, -1.0);
  root.add(coolRim);
  const fill = new THREE.DirectionalLight(0xbfd0ff, 0.5);
  fill.position.set(-1.2, 1.6, 2.8);
  root.add(fill);

  let lastTime = -1;
  let snap = true;
  let mouthKey = "";
  let signKey = "";
  let curSmile = 0.35;
  let blink = 0;
  let nextBlink = 2.6;
  let blinkPhase = -1;
  let dartX = 0;
  let dartTargetX = 0;
  let nextDart = 1.5;
  let warmNow = 1.6;
  let keyNow = 1.9;

  function mouthDraw(state: MouthState, smile: number): { key: string; draw: MouthDraw } {
    const p = visemeParams(state.shape);
    const w = clamp01(state.weight);
    const open = state.weight <= 0 ? 0.05 : lerp(0.05, p.open, w);
    const draw: MouthDraw = {
      open,
      width: state.weight <= 0 ? 0.5 : lerp(0.5, p.width, w),
      round: state.weight <= 0 ? 0.15 : lerp(0.15, p.round, w),
      teeth: p.teeth * w,
      tongue: p.tongue * w,
      press: p.press * w,
      teethOnLip: p.teethOnLip && w > 0.2,
      smile,
    };
    const key = `${state.shape}|${Math.round(w * 20)}|${Math.round(smile * 20)}`;
    return { key, draw };
  }

  function update(frame: Parameters<LookHandle["update"]>[0]): void {
    const dt = lastTime < 0 ? 0.016 : Math.min(0.06, Math.max(0.001, frame.time - lastTime));
    lastTime = frame.time;
    const t = frame.time;
    const motion = frame.motion;
    const faceK = snap ? 1 : Math.min(1, dt * 8);
    const stream = frame.mood === "stream";
    warmNow = lerp(warmNow, stream ? 2.2 : 1.5, snap ? 1 : Math.min(1, dt * 2.5));
    keyNow = lerp(keyNow, stream ? 2.05 : 1.8, snap ? 1 : Math.min(1, dt * 2.5));
    warmRim.intensity = warmNow;
    keyLight.intensity = keyNow;

    if (motion) {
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
          nextBlink = t + 2.9 + ((Math.sin(t * 12.1) + 1) / 2) * 2.4;
        }
      }
      nextDart -= dt;
      if (nextDart <= 0) {
        nextDart = 1.8 + ((Math.sin(t * 6.7) + 1) / 2) * 2;
        dartTargetX = ((Math.sin(t * 4.3) + 1) / 2 - 0.5) * 0.028;
      }
      dartX = lerp(dartX, dartTargetX, Math.min(1, dt * 9));
    } else if (frame.blinkOverride !== undefined) {
      blink = clamp01(frame.blinkOverride);
    } else {
      blink = 0;
    }
    const blinkNow = frame.blinkOverride !== undefined ? clamp01(frame.blinkOverride) : blink;
    const openFactor = clamp01(1 - blinkNow);
    for (const eye of eyes) {
      eye.gaze.position.set((motion ? dartX : 0) + (frame.lookAt ? frame.lookAt.x * 0.022 : 0), frame.lookAt ? frame.lookAt.y * 0.012 : 0, 0);
      const lidY = -0.004 + 0.055 * openFactor;
      const lidScale = 1.05 - 0.45 * openFactor;
      eye.upperLid.position.y = lidY;
      eye.upperLid.scale.y = lidScale;
      eye.lash.position.y = lidY - 0.078 * lidScale * 0.62;
    }
    for (const brow of brows) {
      brow.group.position.y = brow.base.y + (motion && !frame.forceFace ? Math.sin(t * 0.7) * 0.004 : 0);
    }

    const smile = 0.42;
    curSmile = lerp(curSmile, smile, faceK);
    const { key, draw } = mouthDraw(frame.forceMouth ?? frame.mouth, curSmile);
    if (key !== mouthKey) {
      mouthKey = key;
      if (mouthCtx) drawMouth(mouthCtx, mouthCanvas.width, mouthCanvas.height, draw);
      mouthTexture.needsUpdate = true;
    }

    signBoard.visible = !frame.hideSign;
    const sign = frame.signText || "HI!";
    if (sign !== signKey) {
      signKey = sign;
      if (signCtx) drawSign(signCtx, signCanvas.width, signCanvas.height, sign);
      signTexture.needsUpdate = true;
    }

    const sway = motion ? Math.sin(t * 0.5) * 0.016 : 0;
    const nod = motion ? Math.sin(t * 0.37) * 0.014 : 0;
    headPivot.rotation.z = 0.03 + sway + (motion ? Math.sin(t * 0.43) * 0.02 : 0);
    headPivot.rotation.x = nod;
    headPivot.rotation.y = (motion ? Math.sin(t * 0.31) * 0.04 : 0) + (frame.lookAt ? frame.lookAt.x * 0.07 : 0);
    headPivot.position.y = 1.24 + (motion ? Math.sin(t * 1.1) * 0.004 : 0);
    torso.scale.y = 1 + (motion ? Math.sin(t * 1.1) * 0.006 : 0);
    root.position.y = motion ? Math.sin(t * 0.8) * 0.01 : 0;
    signBoard.rotation.z = -0.07 + (motion ? Math.sin(t * 1.3) * 0.015 : 0);
    snap = false;
  }

  return {
    kind: "redhair",
    object: root,
    focus: { center: new THREE.Vector3(0.2, 1.45, 0), height: 2.25, width: 2.62 },
    update,
    dispose() {
      mouthTexture.dispose();
      signTexture.dispose();
      disposeTree(root);
    },
  };
}
