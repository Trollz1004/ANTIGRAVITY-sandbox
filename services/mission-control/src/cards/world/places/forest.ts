import * as THREE from "three";
import type { PlaceInstance } from "../types.ts";
import { canvasTexture, disposeTree, moonDisc, skyDome, stars } from "../kit.ts";

/** Forest: moonlit clearing ringed by trees, fireflies and soft light shafts. */
export function build(): PlaceInstance {
  const group = new THREE.Group();
  group.name = "place-forest";

  group.add(
    skyDome("#030C18", "#0B2436", "#1C4A5E", "#06130E", (ctx, w, h) => {
      stars(ctx, w, h, 140, 41);
      moonDisc(ctx, w * 0.6, h * 0.22, 26);
    }),
  );

  const mossTexture = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#15382A";
    ctx.fillRect(0, 0, w, h);
    let state = 53;
    const rand = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
    for (let i = 0; i < 900; i += 1) {
      const g = Math.floor(40 + rand() * 70);
      ctx.fillStyle = `rgba(${Math.floor(g * 0.35)},${g + 30},${Math.floor(g * 0.55)},${0.16 + rand() * 0.25})`;
      const r = 4 + rand() * 16;
      ctx.beginPath();
      ctx.ellipse(rand() * w, rand() * h, r, r * 0.5, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  mossTexture.wrapS = mossTexture.wrapT = THREE.RepeatWrapping;
  mossTexture.repeat.set(3, 3);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(22, 56),
    new THREE.MeshStandardMaterial({ map: mossTexture, color: 0xa9d6b6, roughness: 0.95, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const bark = new THREE.MeshStandardMaterial({ color: 0x2b1e17, roughness: 0.92, metalness: 0.02 });
  const leafDark = new THREE.MeshStandardMaterial({ color: 0x0d3325, roughness: 0.9, metalness: 0 });
  const leafLight = new THREE.MeshStandardMaterial({ color: 0x16503a, roughness: 0.86, metalness: 0 });

  const tree = (x: number, z: number, height: number, radius: number, tint: number) => {
    const t = new THREE.Group();
    t.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.62, radius, height, 9), bark);
    trunk.position.y = height / 2;
    trunk.castShadow = true;
    t.add(trunk);
    const leaf = tint > 0.5 ? leafLight : leafDark;
    for (let i = 0; i < 3; i += 1) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(2.1 - i * 0.5, 2.2, 10), leaf);
      cone.position.y = height * 0.7 + i * 1.35;
      cone.castShadow = true;
      t.add(cone);
    }
    group.add(t);
  };

  const spots: Array<[number, number, number, number, number]> = [
    [-6.6, -4.4, 8.4, 0.42, 0.2],
    [-8.8, -1.2, 7.2, 0.38, 0.8],
    [-7.4, -7.4, 9.0, 0.46, 0.6],
    [-4.2, -9.6, 8.0, 0.4, 0.3],
    [6.7, -4.2, 8.6, 0.44, 0.7],
    [8.9, -0.8, 7.0, 0.36, 0.2],
    [7.6, -7.2, 9.2, 0.46, 0.9],
    [4.1, -9.8, 8.2, 0.4, 0.4],
    [-0.6, -11.4, 9.6, 0.48, 0.5],
    [-10.4, -4.6, 8.8, 0.44, 0.1],
    [10.6, -4.8, 8.4, 0.42, 0.6],
    [-5.4, 4.2, 7.6, 0.4, 0.4],
    [5.6, 4.4, 7.8, 0.42, 0.8],
  ];
  for (const [x, z, h, r, tint] of spots) tree(x, z, h, r, tint);

  const shaftMat = new THREE.MeshBasicMaterial({
    color: 0xbfe6ff,
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    fog: false,
  });
  for (const [x, z, rot] of [
    [-3.4, -3.6, 0.18],
    [0.6, -5.4, -0.08],
    [4.4, -2.6, -0.2],
  ] as const) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 2.6, 13, 16, 1, true), shaftMat);
    shaft.position.set(x, 5.6, z);
    shaft.rotation.z = rot;
    group.add(shaft);
  }

  const count = 140;
  const positions = new Float32Array(count * 3);
  let state = 67;
  const rand = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rand() - 0.5) * 14;
    positions[i * 3 + 1] = 0.3 + rand() * 3.4;
    positions[i * 3 + 2] = (rand() - 0.5) * 11 - 1;
  }
  const fireflyGeo = new THREE.BufferGeometry();
  fireflyGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const fireflyMat = new THREE.PointsMaterial({
    color: 0xffe27a,
    size: 0.1,
    transparent: true,
    opacity: 0.9,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const fireflies = new THREE.Points(fireflyGeo, fireflyMat);
  group.add(fireflies);

  const moon = new THREE.DirectionalLight(0xbfd8ff, 2.6);
  moon.position.set(3, 10, -5);
  group.add(moon);
  const greenFill = new THREE.DirectionalLight(0x8fe0b0, 0.8);
  greenFill.position.set(-6, 3, 6);
  group.add(greenFill);
  const warm = new THREE.PointLight(0xffc27a, 12, 12, 1.8);
  warm.position.set(-6, 1.6, -1.5);
  group.add(warm);

  return {
    group,
    update(time, motion) {
      if (!motion) return;
      fireflyMat.opacity = 0.72 + Math.sin(time * 1.7) * 0.2;
      fireflies.position.x = Math.sin(time * 0.22) * 0.12;
    },
    dispose() {
      disposeTree(group);
    },
  };
}
