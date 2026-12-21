/**
 * Modular Three.js WebGL2 Command Sanctuary Engine.
 *
 * Renders the terraced cyber-industrial pagoda courtyard, Mount Plymouth
 * time-synced GLSL aurora dome, all 7 rigged 23-bone VRM humanoid avatars
 * (cloned from mannequin-lod0.glb with Seat 7 Joshua's cap/beard/glasses/headset),
 * Electrician Mode copper busbars + clickable circuit breakers + retro-analog
 * dial gauges, Loom energy filaments, contextual console props, and roving
 * micro-salvage companion drones.
 */
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import * as SkeletonUtils from "three/examples/jsm/utils/SkeletonUtils.js";

import mannequinLod0Url from "../../../../assets/studio/mannequin/mannequin-lod0.glb?url";

import {
  AVATAR_VARIANTS,
  SANCTUARY_SEATS,
  type AvatarAnimState,
  type ConsolePropKind,
  type SanctuarySeatId,
  type SanctuarySeatSpec,
} from "./seats.ts";
import {
  computeBusbarLoad,
  computeMountPlymouthAurora,
  getMountPlymouthHour,
  type FleetNodeId,
} from "./telemetry.ts";
import { createAnalogDialTexture, createSanctuaryTextures, type AnalogDialRenderer } from "./textures.ts";
import { createAuroraSkyDome } from "./auroraShader.ts";
import { createSpatialAudioEngine, type SpatialAudioController } from "./audioEngine.ts";
import {
  sanctuaryStore,
  toggleFleetBreaker,
  type CameraPresetId,
  type LoomTone,
} from "./sanctuaryStore.ts";

interface AvatarRigInstance {
  seat: SanctuarySeatSpec;
  root: THREE.Group;
  model: THREE.Object3D | null;
  bones: Map<string, THREE.Object3D>;
  baseRot: Map<string, THREE.Euler>;
  morphMeshes: THREE.SkinnedMesh[];
  coatMaterials: THREE.MeshStandardMaterial[];
  visorMaterials: THREE.MeshStandardMaterial[];
  trimMaterials: THREE.MeshStandardMaterial[];
  pauldronGroup: THREE.Group;
  haloMesh: THREE.Mesh;
  consolePropGroup: THREE.Group;
  activePropKind: ConsolePropKind;
  stationPos: THREE.Vector3;
  blinkTimer: number;
}

interface BreakerPanelRig {
  nodeId: FleetNodeId;
  group: THREE.Group;
  leverPivot: THREE.Group;
  leverMesh: THREE.Mesh;
  statusLight: THREE.Mesh;
  conduitMesh: THREE.Mesh;
  conduitMat: THREE.MeshStandardMaterial;
  pulseBead: THREE.Mesh;
  curve: THREE.CatmullRomCurve3;
  dialVram: AnalogDialRenderer;
  dialCpu: AnalogDialRenderer;
  dialLat: AnalogDialRenderer;
  worldPos: THREE.Vector3;
  lastDialKey: string;
}

interface LoomVisual {
  seatId: Exclude<SanctuarySeatId, "joshua">;
  curve: THREE.CatmullRomCurve3;
  tubeMat: THREE.MeshBasicMaterial;
  orb: THREE.Mesh;
  orbMat: THREE.MeshBasicMaterial;
  energy: number;
  tone: LoomTone;
}

export interface SanctuaryEngineHandle {
  setMotion: (enabled: boolean) => void;
  setCameraPreset: (preset: CameraPresetId, focusSeat?: SanctuarySeatId) => void;
  applyVariant: (seatId: SanctuarySeatId, variantId: string) => void;
  triggerLoomPulse: (seatId: Exclude<SanctuarySeatId, "joshua">, tone: LoomTone) => void;
  triggerAudioToggle: (enable: boolean) => Promise<boolean>;
  playGong: () => void;
  dispose: () => void;
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement("canvas");
    const gl = probe.getContext("webgl2");
    if (!gl) return true;
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) ?? "");
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

function seatWorldPosition(seat: SanctuarySeatSpec): THREE.Vector3 {
  if (seat.radius === 0) return new THREE.Vector3(0, seat.elevation, 0);
  const rad = THREE.MathUtils.degToRad(seat.angleDeg);
  return new THREE.Vector3(Math.sin(rad) * seat.radius, seat.elevation, Math.cos(rad) * seat.radius);
}

function buildConsoleProp(kind: ConsolePropKind, accentColor: number): THREE.Group {
  const group = new THREE.Group();
  const holoMat = new THREE.MeshStandardMaterial({
    color: accentColor,
    emissive: accentColor,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.2,
    transparent: true,
    opacity: 0.82,
    wireframe: kind === "vision",
  });

  if (kind === "shield") {
    const outer = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.032, 10, 24), holoMat);
    const core = new THREE.Mesh(
      new THREE.CylinderGeometry(0.32, 0.24, 0.04, 6),
      new THREE.MeshStandardMaterial({
        color: accentColor,
        emissive: accentColor,
        emissiveIntensity: 0.45,
        transparent: true,
        opacity: 0.35,
        roughness: 0.15,
      }),
    );
    core.rotation.x = Math.PI / 2;
    group.add(outer, core);
  } else if (kind === "code") {
    for (let i = 0; i < 4; i += 1) {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.28 + (i % 2) * 0.16, 0.11), holoMat);
      const a = (i / 4) * Math.PI * 2;
      bar.position.set(Math.cos(a) * 0.22, 0, Math.sin(a) * 0.22);
      group.add(bar);
    }
  } else if (kind === "scroll") {
    const sheet = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.44, 14, 1, true, -1.2, 2.4), holoMat);
    const rodMat = new THREE.MeshStandardMaterial({ color: 0xc87d4b, metalness: 0.85, roughness: 0.28 });
    const topRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.52, 8), rodMat);
    topRod.rotation.z = Math.PI / 2;
    topRod.position.y = 0.24;
    const botRod = topRod.clone();
    botRod.position.y = -0.24;
    group.add(sheet, topRod, botRod);
  } else if (kind === "vision") {
    const lens = new THREE.Mesh(new THREE.IcosahedronGeometry(0.28, 1), holoMat);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.018, 8, 24),
      new THREE.MeshStandardMaterial({ color: 0x7fd4ff, emissive: 0x7fd4ff, emissiveIntensity: 0.9 }),
    );
    ring.rotation.x = Math.PI / 3;
    group.add(lens, ring);
  } else if (kind === "vault") {
    const oct = new THREE.Mesh(new THREE.OctahedronGeometry(0.27, 0), holoMat);
    const cage = new THREE.Mesh(
      new THREE.TorusGeometry(0.35, 0.022, 8, 20),
      new THREE.MeshStandardMaterial({ color: 0xc87d4b, metalness: 0.85, roughness: 0.25 }),
    );
    group.add(oct, cage);
  } else {
    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), holoMat);
    group.add(gem);
  }
  return group;
}

function attachJoshuaFounderGear(headBone: THREE.Object3D): void {
  const gear = new THREE.Group();
  gear.name = "JoshuaSeat7Accessories";

  // Black baseball cap (crown + curved front brim)
  const capMat = new THREE.MeshStandardMaterial({ color: 0x15171c, roughness: 0.82, metalness: 0.08 });
  const crown = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.56), capMat);
  crown.position.set(0, 0.085, -0.005);
  const brim = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.018, 0.14), capMat);
  brim.position.set(0, 0.09, 0.125);
  brim.rotation.x = 0.08;
  gear.add(crown, brim);

  // Dark-rimmed glasses (two lenses + bridge)
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x101318, metalness: 0.65, roughness: 0.28 });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0x7fd4ff,
    emissive: 0x1e4e68,
    emissiveIntensity: 0.45,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.72,
  });
  for (const side of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.007, 8, 16), frameMat);
    rim.position.set(side * 0.048, 0.032, 0.118);
    const glass = new THREE.Mesh(new THREE.CircleGeometry(0.032, 12), lensMat);
    glass.position.set(side * 0.048, 0.032, 0.116);
    gear.add(rim, glass);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.008, 0.008), frameMat);
  bridge.position.set(0, 0.034, 0.12);
  gear.add(bridge);

  // Sculpted full beard along lower jaw/chin
  const beardMat = new THREE.MeshStandardMaterial({ color: 0x2a1f1a, roughness: 0.9, metalness: 0.05 });
  const beard = new THREE.Mesh(new THREE.SphereGeometry(0.098, 12, 10, 0, Math.PI * 2, Math.PI * 0.45, Math.PI * 0.55), beardMat);
  beard.scale.set(0.95, 1.05, 0.85);
  beard.position.set(0, -0.025, 0.052);
  gear.add(beard);

  // Gaming headset (band + dual earcups + copper/amber accent rings + boom mic)
  const hsBandMat = new THREE.MeshStandardMaterial({ color: 0x1d222b, roughness: 0.42, metalness: 0.6 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xffc44d, emissive: 0xffc44d, emissiveIntensity: 0.65, roughness: 0.3 });
  const band = new THREE.Mesh(new THREE.TorusGeometry(0.145, 0.014, 8, 22, Math.PI), hsBandMat);
  band.position.set(0, 0.055, -0.005);
  gear.add(band);

  for (const side of [-1, 1]) {
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.036, 14), hsBandMat);
    cup.rotation.z = Math.PI / 2;
    cup.position.set(side * 0.135, 0.025, 0);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.036, 0.006, 6, 16), accentMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(side * 0.154, 0.025, 0);
    gear.add(cup, ring);
  }

  const micArm = new THREE.Mesh(new THREE.CylinderGeometry(0.005, 0.005, 0.13, 6), hsBandMat);
  micArm.position.set(-0.1, -0.028, 0.075);
  micArm.rotation.x = Math.PI / 2.2;
  micArm.rotation.z = -0.55;
  const micTip = new THREE.Mesh(new THREE.SphereGeometry(0.013, 8, 8), accentMat);
  micTip.position.set(-0.048, -0.042, 0.128);
  gear.add(micArm, micTip);

  headBone.add(gear);
}

export function mountSanctuaryEngine(params: {
  container: HTMLElement;
  motion: boolean;
  onSelectSeat: (seatId: SanctuarySeatId) => void;
  onBreakerClick: (nodeId: FleetNodeId) => void;
  onWebGLContextError: (message: string) => void;
}): SanctuaryEngineHandle {
  const { container, onSelectSeat, onBreakerClick, onWebGLContextError } = params;
  const isSoftwareGl = detectSoftwareWebGL();
  let motionEnabled = params.motion;
  let disposed = false;
  let frameId = 0;

  // Scratch objects (zero GC allocations inside render loop).
  const _camTargetPos = new THREE.Vector3(0, 4.3, 12.2);
  const _camTargetLook = new THREE.Vector3(0, 0.95, -0.4);
  const _lookDir = new THREE.Vector3();
  const _raycaster = new THREE.Raycaster();
  const _pointer = new THREE.Vector2();
  let cameraTransitionActive = false;

  const width = Math.max(container.clientWidth, 1);
  const height = Math.max(container.clientHeight, 1);

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      powerPreference: "high-performance",
      alpha: false,
    });
  } catch (err) {
    onWebGLContextError(`WebGL2 unavailable: ${(err as Error).message}`);
    return {
      setMotion: () => {},
      setCameraPreset: () => {},
      applyVariant: () => {},
      triggerLoomPulse: () => {},
      triggerAudioToggle: async () => false,
      playGong: () => {},
      dispose: () => {},
    };
  }

  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  container.appendChild(renderer.domElement);

  const onContextLost = (e: Event) => {
    e.preventDefault();
    onWebGLContextError("WebGL context was lost; showing calm fallback until restored.");
  };
  renderer.domElement.addEventListener("webglcontextlost", onContextLost);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x090d12);
  scene.fog = new THREE.FogExp2(0x0b1218, 0.022);

  // Studio environment reflections (PMREM RoomEnvironment on both GPU and Software WebGL).
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  pmrem.dispose();

  const camera = new THREE.PerspectiveCamera(40, width / height, 0.15, 110);
  camera.position.copy(_camTargetPos);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minPolarAngle = 0.18;
  controls.minDistance = 3.2;
  controls.maxDistance = 24;
  controls.target.copy(_camTargetLook);
  controls.update();

  controls.addEventListener("start", () => {
    cameraTransitionActive = false;
  });

  // Balanced 3-point lighting rig (warm key + cool hemisphere fill + copper rim).
  const hemi = new THREE.HemisphereLight(0x88d4ff, 0x1b1511, 1.35);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight(0xffe1b8, 2.2);
  keyLight.position.set(7.5, 13.5, 9.0);
  if (!isSoftwareGl) {
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.camera.left = -12;
    keyLight.shadow.camera.right = 12;
    keyLight.shadow.camera.top = 12;
    keyLight.shadow.camera.bottom = -12;
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
  }
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x6bd5ff, 1.05);
  rimLight.position.set(-8, 6.5, -9);
  scene.add(rimLight);

  // Procedural textures & Mount Plymouth time-synced Aurora dome.
  const textures = createSanctuaryTextures(renderer);
  const aurora = createAuroraSkyDome();
  scene.add(aurora.mesh);

  const audio: SpatialAudioController = createSpatialAudioEngine();

  // Shared materials.
  const pcbFloorMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.pcbAlbedo,
    bumpMap: textures.pcbBump,
    bumpScale: 0.04,
    roughness: 0.68,
    metalness: 0.32,
  });
  const copperMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: textures.copperAlbedo,
    bumpMap: textures.copperBump,
    bumpScale: 0.05,
    roughness: 0.34,
    metalness: 0.84,
  });
  const slateMat = new THREE.MeshStandardMaterial({
    color: 0x161a21,
    roughness: 0.72,
    metalness: 0.28,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x101319,
    roughness: 0.42,
    metalness: 0.78,
  });

  // 1. Extended misty mountain terrain & rocky plateau (outdoor perimeter — no floating void box).
  const terrain = new THREE.Mesh(
    new THREE.CircleGeometry(44, 48),
    new THREE.MeshStandardMaterial({ color: 0x0b1014, roughness: 0.94, metalness: 0.06 }),
  );
  terrain.rotation.x = -Math.PI / 2;
  terrain.position.y = -0.42;
  scene.add(terrain);

  // Distant terraced Ancient-East silhouette mountain peaks using InstancedMesh.
  const peakGeo = new THREE.ConeGeometry(4.2, 10, 6);
  const peakMat = new THREE.MeshStandardMaterial({ color: 0x111922, roughness: 0.9, metalness: 0.1 });
  const peakCount = 24;
  const peaks = new THREE.InstancedMesh(peakGeo, peakMat, peakCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < peakCount; i += 1) {
    const a = (i / peakCount) * Math.PI * 2 + (i % 2) * 0.08;
    const dist = 21 + (i % 3) * 5.2;
    const hScale = 0.7 + ((i * 7) % 10) * 0.16;
    dummy.position.set(Math.cos(a) * dist, -0.4 + 4.2 * hScale, Math.sin(a) * dist);
    dummy.scale.set(1.1 + (i % 3) * 0.45, hScale, 1.1 + (i % 2) * 0.4);
    dummy.rotation.y = a;
    dummy.updateMatrix();
    peaks.setMatrixAt(i, dummy.matrix);
  }
  peaks.computeBoundingSphere();
  scene.add(peaks);

  // 2. Terraced Cyber-Industrial Pagoda Command Courtyard (salvaged PCB deck + copper trims).
  const courtyardGroup = new THREE.Group();
  courtyardGroup.name = "PagodaCommandCourtyard";
  scene.add(courtyardGroup);

  const outerTier = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 9.2, 0.36, 8), slateMat);
  outerTier.position.y = -0.2;
  outerTier.receiveShadow = true;
  courtyardGroup.add(outerTier);

  const mainDeck = new THREE.Mesh(new THREE.CylinderGeometry(7.9, 8.2, 0.14, 8), pcbFloorMat);
  mainDeck.position.y = -0.05;
  mainDeck.receiveShadow = true;
  courtyardGroup.add(mainDeck);

  const copperDeckRim = new THREE.Mesh(new THREE.TorusGeometry(7.95, 0.075, 10, 48), copperMat);
  copperDeckRim.rotation.x = Math.PI / 2;
  copperDeckRim.position.y = 0.03;
  courtyardGroup.add(copperDeckRim);

  // Elevated Seat 7 Founder Central Dais (composite stepped copper + obsidian plinth).
  const daisBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.45, 0.36, 8), slateMat);
  daisBase.position.y = 0.18;
  daisBase.receiveShadow = true;
  const daisTop = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.9, 0.36, 8), pcbFloorMat);
  daisTop.position.y = 0.54;
  daisTop.receiveShadow = true;
  const daisCopperCollar = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.06, 10, 32), copperMat);
  daisCopperCollar.rotation.x = Math.PI / 2;
  daisCopperCollar.position.y = 0.72;
  const daisHaloMat = new THREE.MeshStandardMaterial({
    color: 0xffc44d,
    emissive: 0xffc44d,
    emissiveIntensity: 0.75,
    roughness: 0.25,
  });
  const daisHalo = new THREE.Mesh(new THREE.TorusGeometry(2.18, 0.035, 8, 48), daisHaloMat);
  daisHalo.rotation.x = Math.PI / 2;
  daisHalo.position.y = 0.38;
  courtyardGroup.add(daisBase, daisTop, daisCopperCollar, daisHalo);

  // Ancient-East Pagoda Perimeter Pillars & Upturned Roof Eaves (6 radial pillars, wide open central sightline).
  const pagodaRingRadius = 7.45;
  for (let i = 0; i < 6; i += 1) {
    const a = (i / 6) * Math.PI * 2;
    const px = Math.cos(a) * pagodaRingRadius;
    const pz = Math.sin(a) * pagodaRingRadius;
    const pillar = new THREE.Group();
    pillar.position.set(px, 0, pz);
    pillar.rotation.y = -a;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.4, 0.45, 8), copperMat);
    plinth.position.y = 0.22;
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.23, 5.2, 10), darkMetalMat);
    shaft.position.y = 2.85;
    const capital = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.28, 0.62), copperMat);
    capital.position.y = 5.45;
    // Upturned pagoda eave rib pointing outward
    const eave = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.14, 0.48), slateMat);
    eave.position.set(0.42, 5.66, 0);
    eave.rotation.z = 0.22;
    const lantern = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.11, 0.26, 6),
      new THREE.MeshStandardMaterial({ color: 0xffc44d, emissive: 0xffaa33, emissiveIntensity: 1.15 }),
    );
    lantern.position.set(-0.28, 4.92, 0);

    pillar.add(plinth, shaft, capital, eave, lantern);
    courtyardGroup.add(pillar);
  }
  const pagodaCrownRing = new THREE.Mesh(new THREE.TorusGeometry(pagodaRingRadius, 0.14, 8, 24), copperMat);
  pagodaCrownRing.rotation.x = Math.PI / 2;
  pagodaCrownRing.position.y = 5.58;
  courtyardGroup.add(pagodaCrownRing);

  // 3. Interactable Raycast Registry + 7-Seat Consoles & Avatars.
  const interactables: THREE.Object3D[] = [];
  const avatarRigs = new Map<SanctuarySeatId, AvatarRigInstance>();
  const loomVisuals = new Map<Exclude<SanctuarySeatId, "joshua">, LoomVisual>();

  for (const seat of SANCTUARY_SEATS) {
    const pos = seatWorldPosition(seat);
    const root = new THREE.Group();
    root.name = `Seat_${seat.seatNumber}_${seat.id}`;
    root.position.copy(pos);
    // Face inward toward the central Dais (Seat 7 faces forward toward hero camera).
    if (seat.kind === "ai") {
      root.lookAt(0, pos.y, 0);
    }
    scene.add(root);

    // Contact shadow grounding disc.
    const shadowDisc = new THREE.Mesh(
      new THREE.CircleGeometry(0.68, 20),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.55,
      }),
    );
    shadowDisc.rotation.x = -Math.PI / 2;
    shadowDisc.position.y = 0.025;
    root.add(shadowDisc);

    // Clickable proxy hitbox for fast, reliable raycast picking.
    const hitProxy = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 2.0, 8),
      new THREE.MeshBasicMaterial({ visible: false }),
    );
    hitProxy.position.y = 1.0;
    hitProxy.userData = { interactKind: "seat", seatId: seat.id };
    root.add(hitProxy);
    interactables.push(hitProxy);

    const accentNum = new THREE.Color(seat.accentHex).getHex();
    const consolePropGroup = new THREE.Group();

    // Multi-part color-coded terminal positioned in front of each AI co-founder (and low command arc for Seat 7).
    const consoleGroup = new THREE.Group();
    const deskDist = seat.kind === "human" ? 1.05 : 1.08;
    consoleGroup.position.set(0, 0, deskDist);

    const deskBase = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.74, 0.44), darkMetalMat);
    deskBase.position.y = 0.37;
    const heatsinkFoot = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.14, 0.52), copperMat);
    heatsinkFoot.position.y = 0.07;
    const accentTrim = new THREE.Mesh(
      new THREE.BoxGeometry(1.42, 0.055, 0.48),
      new THREE.MeshStandardMaterial({
        color: accentNum,
        emissive: accentNum,
        emissiveIntensity: 0.9,
        roughness: 0.2,
      }),
    );
    accentTrim.position.y = 0.76;
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(1.16, 0.42, 0.04),
      new THREE.MeshStandardMaterial({
        color: accentNum,
        emissive: accentNum,
        emissiveIntensity: 0.42,
        transparent: true,
        opacity: 0.62,
        roughness: 0.15,
      }),
    );
    screen.position.set(0, 1.06, 0.02);
    screen.rotation.x = -0.26;
    consoleGroup.add(deskBase, heatsinkFoot, accentTrim, screen);

    consolePropGroup.position.set(0, 1.48, 0.04);
    consolePropGroup.add(buildConsoleProp(seat.defaultProp, accentNum));
    consoleGroup.add(consolePropGroup);
    root.add(consoleGroup);

    // Modular variant accessories (toggled by Avatar Variant Carousel).
    const pauldronGroup = new THREE.Group();
    pauldronGroup.visible = false;
    for (const side of [-1, 1]) {
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.22), copperMat);
      guard.position.set(side * 0.24, 1.38, 0);
      guard.rotation.z = side * -0.25;
      pauldronGroup.add(guard);
    }
    root.add(pauldronGroup);

    const haloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.022, 8, 24),
      new THREE.MeshStandardMaterial({
        color: 0xffc44d,
        emissive: 0xffc44d,
        emissiveIntensity: 1.1,
        roughness: 0.2,
      }),
    );
    haloMesh.position.set(0, 1.88, -0.1);
    haloMesh.visible = false;
    root.add(haloMesh);

    avatarRigs.set(seat.id, {
      seat,
      root,
      model: null,
      bones: new Map(),
      baseRot: new Map(),
      morphMeshes: [],
      coatMaterials: [],
      visorMaterials: [],
      trimMaterials: [],
      pauldronGroup,
      haloMesh,
      consolePropGroup,
      activePropKind: seat.defaultProp,
      stationPos: pos.clone(),
      blinkTimer: 1.5 + seat.seatNumber * 0.7,
    });

    // Build Loom energy filament from Seat 7 Dais to each AI co-founder console.
    if (seat.id !== "joshua") {
      const start = new THREE.Vector3(0, 1.35, 0);
      const mid = pos.clone().multiplyScalar(0.52);
      mid.y = 2.45;
      const end = pos.clone().setY(1.42);
      const curve = new THREE.CatmullRomCurve3([start, mid, end]);
      const tubeGeo = new THREE.TubeGeometry(curve, 24, 0.024, 6, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: 0x7fd4ff,
        transparent: true,
        opacity: 0.22,
      });
      const tubeMesh = new THREE.Mesh(tubeGeo, tubeMat);
      scene.add(tubeMesh);

      const orbMat = new THREE.MeshBasicMaterial({ color: 0x7fd4ff, transparent: true, opacity: 0.85 });
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), orbMat);
      orb.position.copy(start);
      scene.add(orb);

      loomVisuals.set(seat.id, {
        seatId: seat.id,
        curve,
        tubeMat,
        orb,
        orbMat,
        energy: 0.25,
        tone: "nominal",
      });
    }
  }

  // 4. Electrician Mode Hardware Panels, Glowing Copper Busbars, Clickable Circuit Breakers & Retro-Analog Dials.
  const electricianGroup = new THREE.Group();
  electricianGroup.name = "ElectricianModeBusbars";
  scene.add(electricianGroup);

  const breakerRigs = new Map<FleetNodeId, BreakerPanelRig>();
  const nodeLayout: ReadonlyArray<{ id: FleetNodeId; pos: THREE.Vector3; rotY: number }> = [
    { id: "alienware", pos: new THREE.Vector3(-4.6, 0, -5.0), rotY: 0.55 },
    { id: "t5500", pos: new THREE.Vector3(0.0, 0, -6.5), rotY: 0 },
    { id: "studio-4070ti", pos: new THREE.Vector3(4.6, 0, -5.0), rotY: -0.55 },
  ];

  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  for (const item of nodeLayout) {
    const panelGroup = new THREE.Group();
    panelGroup.position.copy(item.pos);
    panelGroup.rotation.y = item.rotY;
    scene.add(panelGroup);

    const cabinet = new THREE.Mesh(new THREE.BoxGeometry(1.7, 2.05, 0.42), darkMetalMat);
    cabinet.position.y = 1.02;
    const copperCap = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.16, 0.5), copperMat);
    copperCap.position.y = 2.1;
    panelGroup.add(cabinet, copperCap);

    // Retro-analog VRAM / CPU / Latency dial gauges mounted across top half of cabinet.
    const dialVram = createAnalogDialTexture(maxAniso);
    const dialCpu = createAnalogDialTexture(maxAniso);
    const dialLat = createAnalogDialTexture(maxAniso);
    const dials = [dialVram, dialCpu, dialLat];
    dials.forEach((dial, idx) => {
      const face = new THREE.Mesh(
        new THREE.CircleGeometry(0.24, 20),
        new THREE.MeshBasicMaterial({ map: dial.texture }),
      );
      face.position.set((idx - 1) * 0.52, 1.56, 0.225);
      panelGroup.add(face);
    });

    // Clickable physical Circuit Breaker Lever (rotates up = CLOSED, down = TRIPPED).
    const leverPivot = new THREE.Group();
    leverPivot.position.set(0, 0.88, 0.22);
    const leverMat = new THREE.MeshStandardMaterial({
      color: 0xffc44d,
      emissive: 0x5ce6a0,
      emissiveIntensity: 0.45,
      roughness: 0.3,
      metalness: 0.6,
    });
    const leverMesh = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.12, 0.26), leverMat);
    leverMesh.position.set(0, 0, 0.12);
    leverMesh.userData = { interactKind: "breaker", nodeId: item.id };
    leverPivot.add(leverMesh);
    panelGroup.add(leverPivot);
    interactables.push(leverMesh);

    const statusLight = new THREE.Mesh(
      new THREE.BoxGeometry(0.9, 0.08, 0.04),
      new THREE.MeshStandardMaterial({
        color: 0x5ce6a0,
        emissive: 0x5ce6a0,
        emissiveIntensity: 0.9,
      }),
    );
    statusLight.position.set(0, 1.12, 0.22);
    panelGroup.add(statusLight);

    // Copper busbar conduit spline from fleet node cabinet into central Seat 7 Dais.
    const start = item.pos.clone().setY(0.26);
    const mid = item.pos.clone().multiplyScalar(0.55).setY(0.14);
    const end = new THREE.Vector3(item.pos.x * 0.25, 0.24, item.pos.z * 0.25);
    const curve = new THREE.CatmullRomCurve3([start, mid, end]);
    const conduitMat = new THREE.MeshStandardMaterial({
      color: 0xc87d4b,
      emissive: 0xc87d4b,
      emissiveIntensity: 0.35,
      metalness: 0.85,
      roughness: 0.25,
    });
    const conduitMesh = new THREE.Mesh(new THREE.TubeGeometry(curve, 20, 0.065, 8, false), conduitMat);
    electricianGroup.add(conduitMesh);

    const pulseBead = new THREE.Mesh(
      new THREE.SphereGeometry(0.1, 10, 10),
      new THREE.MeshBasicMaterial({ color: 0x5ce6a0 }),
    );
    electricianGroup.add(pulseBead);

    breakerRigs.set(item.id, {
      nodeId: item.id,
      group: panelGroup,
      leverPivot,
      leverMesh,
      statusLight,
      conduitMesh,
      conduitMat,
      pulseBead,
      curve,
      dialVram,
      dialCpu,
      dialLat,
      worldPos: item.pos.clone(),
      lastDialKey: "",
    });
  }

  // 5. Micro-Salvage Companion Drones roving the courtyard perimeter (composite 4-part models).
  const drones: Array<{ group: THREE.Group; radius: number; speed: number; phase: number; height: number }> = [];
  for (let i = 0; i < 3; i += 1) {
    const drone = new THREE.Group();
    const hull = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), copperMat);
    const eye = new THREE.Mesh(
      new THREE.SphereGeometry(0.065, 8, 8),
      new THREE.MeshStandardMaterial({ color: 0x7fd4ff, emissive: 0x7fd4ff, emissiveIntensity: 1.2 }),
    );
    eye.position.z = 0.14;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.02, 6, 16), darkMetalMat);
    ring.rotation.x = Math.PI / 2;
    drone.add(hull, eye, ring);
    scene.add(drone);
    drones.push({ group: drone, radius: 6.4 + i * 0.55, speed: 0.22 + i * 0.06, phase: i * 2.1, height: 2.3 + i * 0.45 });
  }

  // 6. Drifting atmospheric lantern/ember motes (single InstancedMesh, low draw call).
  const moteCount = 48;
  const moteGeo = new THREE.OctahedronGeometry(0.045, 0);
  const moteMat = new THREE.MeshBasicMaterial({ color: 0xffd27d, transparent: true, opacity: 0.72 });
  const motes = new THREE.InstancedMesh(moteGeo, moteMat, moteCount);
  motes.frustumCulled = false;
  const moteSeeds = Array.from({ length: moteCount }, (_, i) => ({
    angle: (i / moteCount) * Math.PI * 2,
    radius: 3.2 + ((i * 19) % 100) * 0.11,
    yBase: 0.8 + ((i * 31) % 100) * 0.055,
    speed: 0.15 + (i % 5) * 0.05,
  }));
  scene.add(motes);

  // 7. Load rigged 23-bone VRM humanoid GLB once and clone cleanly for all 7 seats.
  const loader = new GLTFLoader();
  loader.load(
    mannequinLod0Url,
    (gltf) => {
      if (disposed) return;
      let loadedCount = 0;

      for (const seat of SANCTUARY_SEATS) {
        const rig = avatarRigs.get(seat.id);
        if (!rig) continue;

        const clone = SkeletonUtils.clone(gltf.scene);
        clone.position.set(0, 0.03, 0);
        // Scale Joshua slightly taller as Seat 7 anchor on the central dais.
        const scale = seat.kind === "human" ? 1.08 : 1.0;
        clone.scale.setScalar(scale);

        const coatCol = new THREE.Color(seat.coatHex);
        const accentCol = new THREE.Color(seat.accentHex);
        const trimCol = new THREE.Color(seat.trimHex);

        clone.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.isMesh) {
            mesh.castShadow = !isSoftwareGl;
            mesh.receiveShadow = !isSoftwareGl;
            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            const clonedMats = mats.map((m) => {
              const std = m.clone() as THREE.MeshStandardMaterial;
              const name = (std.name || "").toLowerCase();
              if (name.includes("coat")) {
                std.color.copy(coatCol);
                std.roughness = 0.72;
                std.metalness = 0.16;
                rig.coatMaterials.push(std);
              } else if (name.includes("visor")) {
                std.color.copy(accentCol);
                std.emissive = accentCol.clone();
                std.emissiveIntensity = 0.65;
                std.roughness = 0.18;
                rig.visorMaterials.push(std);
              } else if (name.includes("cyan") || name.includes("amber")) {
                std.color.copy(trimCol);
                std.emissive = trimCol.clone();
                std.emissiveIntensity = 0.85;
                rig.trimMaterials.push(std);
              }
              return std;
            });
            mesh.material = Array.isArray(mesh.material) ? clonedMats : clonedMats[0];
          }

          const skinned = obj as THREE.SkinnedMesh;
          if (skinned.isSkinnedMesh) {
            rig.morphMeshes.push(skinned);
            for (const bone of skinned.skeleton.bones) {
              if (bone.name && !rig.bones.has(bone.name)) {
                rig.bones.set(bone.name, bone);
                rig.baseRot.set(bone.name, bone.rotation.clone());
              }
            }
          }
        });

        // Mount Seat 7 Joshua's bespoke beard, black cap, glasses & gaming headset directly onto head bone.
        if (seat.id === "joshua") {
          const headBone = rig.bones.get("head");
          if (headBone) attachJoshuaFounderGear(headBone);
        }

        rig.model = clone;
        rig.root.add(clone);
        loadedCount += 1;

        applyVariantToRig(seat.id, sanctuaryStore.seatVariants[seat.id]);
      }

      sanctuaryStore.sceneStats.avatarsLoaded = loadedCount;
      if (!isSoftwareGl) {
        renderer.compile(scene, camera);
      }
    },
    undefined,
    (err) => {
      onWebGLContextError(`Failed to load rigged studio GLB: ${String(err)}`);
    },
  );

  function applyVariantToRig(seatId: SanctuarySeatId, variantId: string) {
    const rig = avatarRigs.get(seatId);
    const variant = AVATAR_VARIANTS.find((v) => v.id === variantId);
    if (!rig || !variant) return;

    const baseCoat = new THREE.Color(rig.seat.coatHex).lerp(new THREE.Color(variant.coatTintHex), 0.55);
    const accent = new THREE.Color(variant.accentOverrideHex ?? rig.seat.accentHex);

    for (const mat of rig.coatMaterials) {
      mat.color.copy(baseCoat);
      mat.metalness = variant.copperTrim ? 0.55 : 0.18;
    }
    for (const mat of rig.visorMaterials) {
      mat.color.copy(accent);
      mat.emissive.copy(accent);
      mat.emissiveIntensity = 0.65 * variant.visorGlowBoost;
    }
    for (const mat of rig.trimMaterials) {
      mat.color.copy(accent);
      mat.emissive.copy(accent);
    }

    rig.pauldronGroup.visible = variant.accessory === "copper-pauldron";
    rig.haloMesh.visible = variant.accessory === "broadcast-halo";
  }

  function updateConsoleProps() {
    for (const [seatId, rig] of avatarRigs) {
      const desired = sanctuaryStore.seatProps[seatId];
      if (desired && desired !== rig.activePropKind) {
        while (rig.consolePropGroup.children.length > 0) {
          const child = rig.consolePropGroup.children.pop()!;
          rig.consolePropGroup.remove(child);
        }
        const accentNum = new THREE.Color(rig.seat.accentHex).getHex();
        rig.consolePropGroup.add(buildConsoleProp(desired, accentNum));
        rig.activePropKind = desired;
      }
    }
  }

  function setCameraPreset(preset: CameraPresetId, focusSeat?: SanctuarySeatId) {
    const targetSeatId = focusSeat ?? sanctuaryStore.focusedSeat;
    if (preset === "overview") {
      _camTargetPos.set(0, 4.3, 12.2);
      _camTargetLook.set(0, 0.95, -0.4);
    } else if (preset === "dais") {
      _camTargetPos.set(0, 3.1, 4.3);
      _camTargetLook.set(0, 1.85, 0);
    } else if (preset === "breakers") {
      _camTargetPos.set(0, 3.3, -1.2);
      _camTargetLook.set(0, 1.25, -5.9);
    } else if (preset === "governance") {
      _camTargetPos.set(0, 9.6, 10.6);
      _camTargetLook.set(0, 0.8, 0);
    } else if (preset === "actor") {
      const rig = avatarRigs.get(targetSeatId);
      if (rig) {
        const p = rig.stationPos;
        const outward = p.lengthSq() > 0.01 ? p.clone().normalize() : new THREE.Vector3(0, 0, 1);
        _camTargetPos.copy(p).addScaledVector(outward, -2.55).add(new THREE.Vector3(0, 2.05, 0));
        _camTargetLook.copy(p).add(new THREE.Vector3(0, 1.38, 0));
      }
    }
    cameraTransitionActive = true;
  }

  // Click raycasting on avatars & Electrician Mode breakers.
  let pointerDownX = 0;
  let pointerDownY = 0;
  const onPointerDown = (e: PointerEvent) => {
    pointerDownX = e.clientX;
    pointerDownY = e.clientY;
  };
  const onPointerUp = (e: PointerEvent) => {
    if (Math.hypot(e.clientX - pointerDownX, e.clientY - pointerDownY) > 7) return;
    const rect = renderer.domElement.getBoundingClientRect();
    _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    _raycaster.setFromCamera(_pointer, camera);
    const hits = _raycaster.intersectObjects(interactables, false);
    if (hits.length === 0) return;
    const data = hits[0].object.userData as { interactKind?: string; seatId?: SanctuarySeatId; nodeId?: FleetNodeId };
    if (data.interactKind === "seat" && data.seatId) {
      onSelectSeat(data.seatId);
    } else if (data.interactKind === "breaker" && data.nodeId) {
      const node = sanctuaryStore.fleetNodes.find((n) => n.id === data.nodeId);
      const rig = breakerRigs.get(data.nodeId);
      if (node && rig) {
        const nextAction = node.breaker === "TRIPPED" ? "reset" : "trip";
        audio.playBreakerClick(nextAction === "trip", rig.worldPos);
        void toggleFleetBreaker(data.nodeId, nextAction);
        onBreakerClick(data.nodeId);
      }
    }
  };
  renderer.domElement.addEventListener("pointerdown", onPointerDown);
  renderer.domElement.addEventListener("pointerup", onPointerUp);

  // Resize observer.
  const resizeObserver = new ResizeObserver(() => {
    if (disposed) return;
    const w = Math.max(container.clientWidth, 1);
    const h = Math.max(container.clientHeight, 1);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
  });
  resizeObserver.observe(container);

  // Render loop with software-WebGL fence pacing (`afterDraw`) so headless Chromium never hangs.
  let lastFrameNow = performance.now();
  let elapsed = 0;
  let lastStatsPush = 0;
  let frameCounter = 0;
  let lastArcConsumedId = "";

  function afterDraw(cb: () => void) {
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== "function") {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (status === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function animateAvatar(rig: AvatarRigInstance, dt: number, t: number) {
    const anim: AvatarAnimState = sanctuaryStore.seatAnims[rig.seat.id] ?? "idle";
    const variant = AVATAR_VARIANTS.find((v) => v.id === sanctuaryStore.seatVariants[rig.seat.id]) ?? AVATAR_VARIANTS[0];
    const phase = rig.seat.seatNumber * 1.15;
    const energy = motionEnabled ? variant.energyMultiplier : 0;

    // Gentle blinking even in Reduced Motion (per studio brief).
    rig.blinkTimer -= dt;
    let blinkWeight = 0;
    if (rig.blinkTimer <= 0) {
      blinkWeight = Math.max(0, 1 - Math.abs(rig.blinkTimer + 0.08) / 0.08);
      if (rig.blinkTimer < -0.18) rig.blinkTimer = 3.2 + ((rig.seat.seatNumber * 17) % 10) * 0.25;
    }

    const talkWeight = motionEnabled && anim === "speaking" ? (Math.sin(t * 11 + phase) * 0.5 + 0.5) * 0.72 : 0;
    const happyWeight = anim === "alert" ? 0 : variant.happyBias;

    for (const mesh of rig.morphMeshes) {
      const dict = mesh.morphTargetDictionary;
      const inf = mesh.morphTargetInfluences;
      if (!dict || !inf) continue;
      if ("blink" in dict) inf[dict.blink] = blinkWeight;
      if ("happy" in dict) inf[dict.happy] = happyWeight;
      if ("aa" in dict) inf[dict.aa] = talkWeight;
    }

    // Skeletal joint animation.
    const setBone = (name: string, rx: number, ry: number, rz: number) => {
      const b = rig.bones.get(name);
      const base = rig.baseRot.get(name);
      if (!b || !base) return;
      b.rotation.set(base.x + rx, base.y + ry, base.z + rz);
    };

    const breath = motionEnabled ? Math.sin(t * 1.9 + phase) * 0.035 : 0;
    setBone("chest", breath, 0, 0);
    setBone(
      "head",
      motionEnabled ? Math.sin(t * 1.1 + phase) * 0.06 * energy : 0,
      motionEnabled ? Math.sin(t * 0.7 + phase) * 0.14 * energy : 0,
      0,
    );

    if (anim === "typing") {
      const tapL = motionEnabled ? Math.sin(t * 9.5 + phase) * 0.08 : 0;
      const tapR = motionEnabled ? Math.cos(t * 9.5 + phase) * 0.08 : 0;
      setBone("leftUpperArm", -0.58, 0, 0.18);
      setBone("leftLowerArm", -0.65 + tapL, 0, 0);
      setBone("rightUpperArm", -0.58, 0, -0.18);
      setBone("rightLowerArm", -0.65 + tapR, 0, 0);
    } else if (anim === "gesturing" || anim === "speaking") {
      const wave = motionEnabled ? Math.sin(t * 3.8 + phase) * 0.22 * energy : 0;
      setBone("leftUpperArm", -0.35 + wave, 0, 0.24);
      setBone("leftLowerArm", -0.5 + wave * 0.5, 0, 0);
      setBone("rightUpperArm", -0.45 - wave, 0, -0.24);
      setBone("rightLowerArm", -0.55 - wave * 0.4, 0, 0);
    } else if (anim === "alert") {
      setBone("leftUpperArm", -0.9, 0, 0.35);
      setBone("rightUpperArm", -0.9, 0, -0.35);
    } else {
      setBone("leftUpperArm", -0.18, 0, 0.16);
      setBone("leftLowerArm", -0.22, 0, 0);
      setBone("rightUpperArm", -0.18, 0, -0.16);
      setBone("rightLowerArm", -0.22, 0, 0);
    }

    if (motionEnabled) {
      rig.consolePropGroup.rotation.y = t * 0.75 + phase;
      rig.consolePropGroup.position.y = 1.48 + Math.sin(t * 2.1 + phase) * 0.05;
    }
  }

  function step() {
    if (disposed) return;
    const nowFrame = performance.now();
    const rawDt = Math.min(Math.max(0, (nowFrame - lastFrameNow) / 1000), 0.1);
    lastFrameNow = nowFrame;
    const dt = motionEnabled ? rawDt : 0;
    elapsed += dt;

    // 1. Update Mount Plymouth solar aurora sky & compliance flare decay.
    const hour = sanctuaryStore.solarHourOverride ?? getMountPlymouthHour();
    sanctuaryStore.currentSolarHour = Number(hour.toFixed(2));
    const solar = computeMountPlymouthAurora(hour);
    aurora.setSolarPalette(solar.primaryRgb, solar.secondaryRgb, solar.dayFactor);
    if (sanctuaryStore.skyFlareIntensity > 0) {
      sanctuaryStore.skyFlareIntensity = Math.max(0, sanctuaryStore.skyFlareIntensity - rawDt * 0.35);
    }
    const avgLoad =
      sanctuaryStore.fleetNodes.reduce((acc, n) => acc + computeBusbarLoad(n), 0) /
      Math.max(1, sanctuaryStore.fleetNodes.length);
    aurora.setLoadAndFlare(avgLoad, sanctuaryStore.skyFlareIntensity);
    aurora.update(elapsed);

    // 2. Smooth exponential camera damping.
    if (cameraTransitionActive) {
      const k = motionEnabled ? 5.5 : 100;
      camera.position.x = THREE.MathUtils.damp(camera.position.x, _camTargetPos.x, k, rawDt);
      camera.position.y = THREE.MathUtils.damp(camera.position.y, _camTargetPos.y, k, rawDt);
      camera.position.z = THREE.MathUtils.damp(camera.position.z, _camTargetPos.z, k, rawDt);
      controls.target.x = THREE.MathUtils.damp(controls.target.x, _camTargetLook.x, k, rawDt);
      controls.target.y = THREE.MathUtils.damp(controls.target.y, _camTargetLook.y, k, rawDt);
      controls.target.z = THREE.MathUtils.damp(controls.target.z, _camTargetLook.z, k, rawDt);
      if (camera.position.distanceTo(_camTargetPos) < 0.03 && controls.target.distanceTo(_camTargetLook) < 0.03) {
        cameraTransitionActive = false;
      }
    }
    controls.update();

    // 3. Consume latest Loom arc dispatches from sanctuaryStore (e.g. fired by Decision Gate or Swarm).
    const newestArc = sanctuaryStore.loomArcs[sanctuaryStore.loomArcs.length - 1];
    if (newestArc && newestArc.id !== lastArcConsumedId) {
      lastArcConsumedId = newestArc.id;
      const vis = loomVisuals.get(newestArc.targetSeat);
      const rig = avatarRigs.get(newestArc.targetSeat);
      if (vis) {
        vis.energy = 1.0;
        vis.tone = newestArc.tone;
      }
      if (rig) {
        if (newestArc.tone === "escalation" || newestArc.tone === "refusal") {
          audio.playSeat7Gong();
        } else {
          audio.playDispatchChime(rig.seat.chimeHz, rig.stationPos);
        }
      }
    }

    // 4. Update avatars, console props, and Dais escalation halo.
    updateConsoleProps();
    for (const rig of avatarRigs.values()) {
      animateAvatar(rig, rawDt, elapsed);
    }
    daisHaloMat.color.setHex(
      sanctuaryStore.skyFlareIntensity > 0.2
        ? 0xff5a5f
        : sanctuaryStore.seat7EscalationActive
          ? 0xffc44d
          : 0x5ce6a0,
    );
    daisHaloMat.emissive.copy(daisHaloMat.color);
    daisHaloMat.emissiveIntensity = sanctuaryStore.seat7EscalationActive ? 1.35 : 0.72;

    // 5. Update Electrician Mode busbars, circuit breakers & retro-analog dials.
    const elec = sanctuaryStore.electricianMode;
    const nodeLoads: number[] = [];
    for (const node of sanctuaryStore.fleetNodes) {
      const rig = breakerRigs.get(node.id);
      const load = computeBusbarLoad(node);
      nodeLoads.push(load);
      if (!rig) continue;

      const isTripped = node.breaker === "TRIPPED";
      const targetLeverRot = isTripped ? 0.72 : -0.45;
      rig.leverPivot.rotation.x = THREE.MathUtils.damp(rig.leverPivot.rotation.x, targetLeverRot, 12, rawDt);

      const statusMat = rig.statusLight.material as THREE.MeshStandardMaterial;
      const flicker = isTripped && motionEnabled ? (Math.sin(elapsed * 18) > 0 ? 1.4 : 0.25) : 0.85;
      statusMat.color.setHex(isTripped ? 0xffaa33 : 0x5ce6a0);
      statusMat.emissive.copy(statusMat.color);
      statusMat.emissiveIntensity = flicker;

      rig.conduitMat.emissive.setHex(isTripped ? 0xff9f1c : elec ? 0x5ce6a0 : 0xc87d4b);
      rig.conduitMat.emissiveIntensity = isTripped ? flicker * 0.9 : elec ? 0.75 + load * 0.7 : 0.22;

      rig.pulseBead.visible = elec || isTripped;
      const u = (elapsed * (0.28 + load * 0.55) + (node.id === "t5500" ? 0.33 : node.id === "studio-4070ti" ? 0.66 : 0)) % 1;
      rig.pulseBead.position.copy(rig.curve.getPointAt(u));
      (rig.pulseBead.material as THREE.MeshBasicMaterial).color.setHex(isTripped ? 0xff9f1c : 0x7fd4ff);

      const dialKey = `${node.vramPct}|${node.cpuPct}|${node.latencyMs}|${node.breaker}`;
      if (dialKey !== rig.lastDialKey) {
        rig.lastDialKey = dialKey;
        rig.dialVram.update({
          title: "VRAM",
          valueText: `${node.vramUsedGb.toFixed(1)}G`,
          ratio: node.vramPct / 100,
          alert: isTripped || node.vramPct > 85,
        });
        rig.dialCpu.update({
          title: "CPU",
          valueText: `${Math.round(node.cpuPct)}%`,
          ratio: node.cpuPct / 100,
          alert: isTripped || node.cpuPct > 88,
        });
        rig.dialLat.update({
          title: "PING",
          valueText: isTripped ? "TRIP" : `${Math.round(node.latencyMs)}ms`,
          ratio: isTripped ? 1 : Math.min(1, node.latencyMs / 100),
          alert: isTripped || node.latencyMs > 60,
        });
      }
    }

    // 6. Animate Loom energy threads.
    for (const vis of loomVisuals.values()) {
      vis.energy = Math.max(0.22, vis.energy - rawDt * 0.28);
      const toneHex = vis.tone === "refusal" ? 0xff6b6b : vis.tone === "escalation" ? 0xffc44d : 0x7fd4ff;
      vis.tubeMat.color.setHex(toneHex);
      vis.tubeMat.opacity = 0.14 + vis.energy * 0.65;
      vis.orbMat.color.setHex(toneHex);
      vis.orb.visible = vis.energy > 0.25 || elec;
      const orbT = (elapsed * (0.45 + vis.energy * 0.75)) % 1;
      vis.orb.position.copy(vis.curve.getPointAt(orbT));
    }

    // 7. Animate roving micro-salvage companion drones & atmospheric motes.
    if (motionEnabled) {
      drones.forEach((d) => {
        const a = elapsed * d.speed + d.phase;
        d.group.position.set(Math.cos(a) * d.radius, d.height + Math.sin(elapsed * 1.8 + d.phase) * 0.18, Math.sin(a) * d.radius);
        d.group.rotation.y = -a + Math.PI / 2;
      });
      for (let i = 0; i < moteCount; i += 1) {
        const s = moteSeeds[i];
        const a = s.angle + elapsed * s.speed * 0.22;
        const y = s.yBase + Math.sin(elapsed * s.speed + i) * 0.45;
        dummy.position.set(Math.cos(a) * s.radius, y, Math.sin(a) * s.radius);
        dummy.scale.setScalar(0.8 + Math.sin(elapsed * 2 + i) * 0.25);
        dummy.rotation.set(0, elapsed + i, 0);
        dummy.updateMatrix();
        motes.setMatrixAt(i, dummy.matrix);
      }
      motes.instanceMatrix.needsUpdate = true;
    }

    // 8. Sync spatial audio listener.
    if (audio.enabled) {
      camera.getWorldDirection(_lookDir);
      audio.updateListener(camera.position, _lookDir, nodeLoads);
    }

    renderer.render(scene, camera);

    // Throttle telemetry state updates to <= 2Hz so Vue never re-renders at 60Hz.
    frameCounter += 1;
    const nowMs = performance.now();
    if (nowMs - lastStatsPush >= 650) {
      const fps = Math.round((frameCounter * 1000) / Math.max(1, nowMs - lastStatsPush));
      sanctuaryStore.sceneStats.fps = fps;
      sanctuaryStore.sceneStats.triangles = renderer.info.render.triangles;
      sanctuaryStore.sceneStats.drawCalls = renderer.info.render.calls;
      frameCounter = 0;
      lastStatsPush = nowMs;
    }

    if (isSoftwareGl) {
      afterDraw(step);
    } else {
      frameId = requestAnimationFrame(step);
    }
  }

  // Initial static placement of motes and drones before first frame.
  drones.forEach((d) => {
    d.group.position.set(Math.cos(d.phase) * d.radius, d.height, Math.sin(d.phase) * d.radius);
  });
  for (let i = 0; i < moteCount; i += 1) {
    const s = moteSeeds[i];
    dummy.position.set(Math.cos(s.angle) * s.radius, s.yBase, Math.sin(s.angle) * s.radius);
    dummy.scale.setScalar(1);
    dummy.updateMatrix();
    motes.setMatrixAt(i, dummy.matrix);
  }
  motes.instanceMatrix.needsUpdate = true;

  step();

  return {
    setMotion(enabled) {
      motionEnabled = enabled;
    },
    setCameraPreset,
    applyVariant: applyVariantToRig,
    triggerLoomPulse(seatId, tone) {
      const vis = loomVisuals.get(seatId);
      if (vis) {
        vis.energy = 1.0;
        vis.tone = tone;
      }
    },
    async triggerAudioToggle(enable) {
      if (enable) return audio.enable();
      audio.disable();
      return false;
    },
    playGong() {
      audio.playSeat7Gong();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onPointerDown);
      renderer.domElement.removeEventListener("pointerup", onPointerUp);
      renderer.domElement.removeEventListener("webglcontextlost", onContextLost);
      controls.dispose();
      audio.dispose();
      aurora.dispose();
      textures.dispose();
      envTex.dispose();
      for (const rig of breakerRigs.values()) {
        rig.dialVram.dispose();
        rig.dialCpu.dispose();
        rig.dialLat.dispose();
      }
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}
