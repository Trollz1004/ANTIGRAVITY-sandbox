import * as THREE from "three";
import type { PlaceInstance } from "../types.ts";
import { canvasTexture, disposeTree, makeGlowTexture } from "../kit.ts";

/** Control room: dark ring of consoles with teal and cobalt screens, open centre. */
export function build(): PlaceInstance {
  const group = new THREE.Group();
  group.name = "place-control";

  const floor = new THREE.Mesh(
    new THREE.CircleGeometry(19, 64),
    new THREE.MeshStandardMaterial({ color: 0x0b1030, metalness: 0.65, roughness: 0.3, envMapIntensity: 0.9 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.receiveShadow = true;
  group.add(floor);

  for (const radius of [5.4, 7.6]) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius, radius + 0.035, 96),
      new THREE.MeshBasicMaterial({ color: 0x4470f2, transparent: true, opacity: 0.4, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.012;
    group.add(ring);
  }

  const wall = new THREE.Mesh(
    new THREE.CylinderGeometry(17, 17, 13, 48, 1, true),
    new THREE.MeshStandardMaterial({ color: 0x0b1233, metalness: 0.5, roughness: 0.55, side: THREE.BackSide }),
  );
  wall.position.y = 6.5;
  group.add(wall);

  const ceiling = new THREE.Mesh(
    new THREE.CircleGeometry(17, 48),
    new THREE.MeshStandardMaterial({ color: 0x070b1e, metalness: 0.3, roughness: 0.8, side: THREE.DoubleSide }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.y = 12.8;
  group.add(ceiling);

  const screenA = canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#07142B";
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 9; i += 1) {
      ctx.fillStyle = i % 3 === 0 ? "#63CDC4" : i % 3 === 1 ? "#4470F2" : "#F6C453";
      const bh = 14 + ((i * 37) % 52);
      ctx.fillRect(14 + i * 26, h - 10 - bh, 14, bh);
    }
    ctx.strokeStyle = "rgba(251,246,234,0.55)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(10, 34);
    for (let x = 10; x < w - 10; x += 18) ctx.lineTo(x, 24 + Math.abs(Math.sin(x * 0.05)) * 24);
    ctx.stroke();
  });
  const screenB = canvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = "#081A2E";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#63CDC4";
    ctx.lineWidth = 2;
    for (let r = 10; r < 50; r += 9) {
      ctx.beginPath();
      ctx.arc(64, 50, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.strokeStyle = "#F6C453";
    ctx.beginPath();
    ctx.moveTo(64, 50);
    ctx.lineTo(102, 26);
    ctx.stroke();
    for (let i = 0; i < 5; i += 1) {
      ctx.fillStyle = i % 2 ? "#4470F2" : "#63CDC4";
      ctx.fillRect(140, 16 + i * 15, 70 + ((i * 29) % 30), 7);
    }
  });
  const screens = [screenA, screenB];
  const dark = new THREE.MeshStandardMaterial({ color: 0x121a3a, metalness: 0.7, roughness: 0.4 });
  const stripTeal = new THREE.MeshStandardMaterial({ color: 0x0a2a2c, emissive: 0x63cdc4, emissiveIntensity: 1.4 });
  const stripBlue = new THREE.MeshStandardMaterial({ color: 0x101c48, emissive: 0x4470f2, emissiveIntensity: 1.4 });

  for (let i = 0; i < 11; i += 1) {
    const angle = ((i - 5) / 5) * 1.95;
    const frame = new THREE.Group();
    frame.position.set(Math.sin(angle) * 13.2, 0, Math.cos(angle) * 13.2);
    frame.lookAt(0, 1.6, 0);

    const desk = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.24, 1.1), dark);
    desk.position.set(0, 1.05, 0.35);
    frame.add(desk);
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.0, 0.6), dark);
    base.position.set(0, 0.5, 0.45);
    frame.add(base);

    const screen = new THREE.Mesh(
      new THREE.PlaneGeometry(2.7, 0.95),
      new THREE.MeshBasicMaterial({ map: screens[i % 2], fog: false }),
    );
    screen.position.set(0, 2.15, -0.05);
    frame.add(screen);

    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.5, 0.08), i % 2 ? stripTeal : stripBlue);
    strip.position.set(i % 2 ? 1.85 : -1.85, 1.6, 0.1);
    frame.add(strip);
    group.add(frame);
  }

  const roofRing = new THREE.Mesh(
    new THREE.TorusGeometry(12.5, 0.11, 10, 96),
    new THREE.MeshBasicMaterial({ color: 0x4470f2, transparent: true, opacity: 0.8, fog: false }),
  );
  roofRing.rotation.x = Math.PI / 2;
  roofRing.position.y = 11.2;
  group.add(roofRing);

  const glow = makeGlowTexture("rgba(255,205,150,0.85)");
  for (const [x, z, color] of [
    [-9, -5, 0xffc27a],
    [9, -5, 0x7fb0ff],
    [-6, 5, 0x7fb0ff],
    [6, 5, 0xffc27a],
  ] as const) {
    const lamp = new THREE.Mesh(
      new THREE.SphereGeometry(0.22, 12, 12),
      new THREE.MeshBasicMaterial({ color, fog: false }),
    );
    lamp.position.set(x, 8.6, z);
    group.add(lamp);
    const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.scale.set(3.4, 3.4, 1);
    halo.position.copy(lamp.position);
    group.add(halo);
  }

  const warm = new THREE.PointLight(0xffb27a, 55, 22, 1.7);
  warm.position.set(-7, 5.5, -2.5);
  group.add(warm);
  const cool = new THREE.PointLight(0x6fa8ff, 55, 24, 1.7);
  cool.position.set(7, 6, -3.5);
  group.add(cool);

  return {
    group,
    dispose() {
      disposeTree(group);
    },
  };
}
