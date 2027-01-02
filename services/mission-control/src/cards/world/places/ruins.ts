import * as THREE from "three";
import type { PlaceInstance } from "../types.ts";
import { canvasTexture, disposeTree, skyDome, stars } from "../kit.ts";

/** Desert ruins: sandstone columns and a tall arch under a warm dusk sky. */
export function build(): PlaceInstance {
  const group = new THREE.Group();
  group.name = "place-ruins";

  group.add(
    skyDome("#0A1038", "#5E3572", "#F0917A", "#8A5A3E", (ctx, w, h) => {
      stars(ctx, w, h, 70, 23);
      const sun = ctx.createRadialGradient(w * 0.3, h * 0.56, 4, w * 0.3, h * 0.56, 120);
      sun.addColorStop(0, "rgba(255,224,180,0.95)");
      sun.addColorStop(0.25, "rgba(255,180,120,0.55)");
      sun.addColorStop(1, "rgba(255,150,100,0)");
      ctx.fillStyle = sun;
      ctx.fillRect(0, 0, w, h);
    }),
  );

  const sandTexture = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#9A6E4A";
    ctx.fillRect(0, 0, w, h);
    let state = 31;
    const rand = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
    for (let i = 0; i < 260; i += 1) {
      ctx.strokeStyle = `rgba(${rand() > 0.5 ? "60,36,22" : "230,190,140"},${0.05 + rand() * 0.12})`;
      ctx.lineWidth = 1 + rand() * 3;
      const y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.bezierCurveTo(w * 0.3, y + (rand() - 0.5) * 24, w * 0.7, y + (rand() - 0.5) * 24, w, y);
      ctx.stroke();
    }
  });
  sandTexture.wrapS = sandTexture.wrapT = THREE.RepeatWrapping;
  sandTexture.repeat.set(4, 4);
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(24, 56),
    new THREE.MeshStandardMaterial({ map: sandTexture, color: 0xd8b79c, roughness: 0.95, metalness: 0 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  group.add(ground);

  const stone = new THREE.MeshStandardMaterial({ color: 0xb3845c, roughness: 0.9, metalness: 0.02 });
  const stoneDark = new THREE.MeshStandardMaterial({ color: 0x8a6244, roughness: 0.92, metalness: 0.02 });

  const column = (x: number, z: number, height: number, radius = 0.6) => {
    const col = new THREE.Group();
    col.position.set(x, 0, z);
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.9, radius, height, 18), stone);
    shaft.position.y = height / 2;
    shaft.castShadow = true;
    shaft.receiveShadow = true;
    col.add(shaft);
    const base = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.6, 0.35, radius * 2.6), stoneDark);
    base.position.y = 0.175;
    col.add(base);
    if (height > 3.4) {
      const cap = new THREE.Mesh(new THREE.BoxGeometry(radius * 2.8, 0.42, radius * 2.8), stone);
      cap.position.y = height + 0.21;
      cap.castShadow = true;
      col.add(cap);
      const broken = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.55, radius * 0.8, 0.6, 12), stoneDark);
      broken.position.y = height + 0.7;
      col.add(broken);
    } else {
      const top = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.72, radius * 0.86, 0.4, 12), stoneDark);
      top.position.y = height + 0.2;
      top.rotation.z = 0.12;
      col.add(top);
    }
    group.add(col);
  };
  column(-6.2, -2.4, 6.2, 0.68);
  column(-7.2, -5.6, 3.2, 0.64);
  column(-4.6, -6.8, 4.6, 0.6);
  column(6.3, -2.6, 5.6, 0.66);
  column(7.4, -5.4, 2.6, 0.62);
  column(4.7, -7.1, 4.2, 0.58);
  column(-8.6, 1.2, 1.6, 0.6);
  column(8.7, 0.6, 2.0, 0.62);

  const arch = new THREE.Group();
  arch.position.set(0, 0, -9.2);
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(1.15, 4.4, 1.2), stone);
    leg.position.set(side * 1.85, 2.2, 0);
    leg.castShadow = true;
    arch.add(leg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.4, 1.55), stoneDark);
    foot.position.set(side * 1.85, 0.2, 0);
    arch.add(foot);
  }
  const curve = new THREE.Mesh(new THREE.TorusGeometry(1.85, 0.56, 12, 28, Math.PI), stone);
  curve.position.set(0, 4.4, 0);
  curve.castShadow = true;
  arch.add(curve);
  const keystone = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.8, 1.3), stoneDark);
  keystone.position.set(0, 6.5, 0);
  arch.add(keystone);
  group.add(arch);

  for (const [x, z, sx, h] of [
    [-13, -13, 9, 3.2],
    [11, -15, 12, 4],
    [0, -18, 16, 3],
  ] as const) {
    const dune = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0x6e4a33, roughness: 1 }));
    dune.scale.set(sx, h, 4);
    dune.position.set(x, -0.4, z);
    group.add(dune);
  }

  const count = 220;
  const positions = new Float32Array(count * 3);
  let state = 91;
  const rand = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    positions[i * 3] = (rand() - 0.5) * 18;
    positions[i * 3 + 1] = 0.4 + rand() * 5;
    positions[i * 3 + 2] = (rand() - 0.5) * 14 - 2;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({ color: 0xffe0b0, size: 0.055, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending }),
  );
  group.add(dust);

  const sun = new THREE.DirectionalLight(0xffb27a, 3.2);
  sun.position.set(-8, 5, -9);
  group.add(sun);
  const fill = new THREE.DirectionalLight(0x7f9dff, 1.4);
  fill.position.set(5, 5, 6);
  group.add(fill);

  return {
    group,
    update(time, motion) {
      dust.position.y = motion ? Math.sin(time * 0.3) * 0.15 : 0;
    },
    dispose() {
      disposeTree(group);
    },
  };
}
