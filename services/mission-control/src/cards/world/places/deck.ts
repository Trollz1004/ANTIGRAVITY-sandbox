import * as THREE from "three";
import type { PlaceInstance } from "../types.ts";
import { canvasTexture, disposeTree, makeGlowTexture, moonDisc, skyDome, stars } from "../kit.ts";

/** Night deck: wooden boards over the sea, string lights, moon on the water. */
export function build(): PlaceInstance {
  const group = new THREE.Group();
  group.name = "place-deck";

  group.add(
    skyDome("#050A24", "#13226C", "#3A61C8", "#081026", (ctx, w, h) => {
      stars(ctx, w, h, 180, 13);
      moonDisc(ctx, w * 0.72, h * 0.2, 34);
    }),
  );

  const waterTexture = canvasTexture(512, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#18307A");
    grad.addColorStop(0.4, "#0C1B52");
    grad.addColorStop(1, "#060C2A");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    let state = 5;
    const rand = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
    for (let i = 0; i < 130; i += 1) {
      ctx.strokeStyle = `rgba(140,175,255,${0.08 + rand() * 0.2})`;
      ctx.lineWidth = 1 + rand() * 1.6;
      const y = rand() * h;
      const x = rand() * w;
      const len = 20 + rand() * 90;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + len, y);
      ctx.stroke();
    }
  });
  waterTexture.wrapS = waterTexture.wrapT = THREE.RepeatWrapping;
  waterTexture.repeat.set(4, 4);
  const water = new THREE.Mesh(
    new THREE.PlaneGeometry(90, 90),
    new THREE.MeshStandardMaterial({ map: waterTexture, color: 0x9fb6ff, metalness: 0.85, roughness: 0.22, envMapIntensity: 1.1 }),
  );
  water.rotation.x = -Math.PI / 2;
  water.position.y = -0.85;
  group.add(water);

  const shimmer = canvasTexture(256, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "rgba(251,246,234,0.75)");
    grad.addColorStop(0.55, "rgba(190,210,255,0.22)");
    grad.addColorStop(1, "rgba(190,210,255,0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(w * 0.38, 0);
    ctx.lineTo(w * 0.62, 0);
    ctx.lineTo(w * 0.95, h);
    ctx.lineTo(w * 0.05, h);
    ctx.closePath();
    ctx.fill();
    let state = 11;
    const rand = () => {
      state = (state * 16807) % 2147483647;
      return state / 2147483647;
    };
    for (let i = 0; i < 120; i += 1) {
      const t = i / 120;
      const y = t * h;
      const spread = (0.06 + t * 0.42) * w;
      ctx.fillStyle = `rgba(8,14,44,${0.25 + rand() * 0.5})`;
      ctx.fillRect(w * 0.5 - spread + rand() * spread * 2, y, 10 + rand() * 26, 2 + rand() * 3);
    }
  });
  const shimmerMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 34),
    new THREE.MeshBasicMaterial({ map: shimmer, transparent: true, opacity: 0.55, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }),
  );
  shimmerMesh.rotation.x = -Math.PI / 2;
  shimmerMesh.position.set(3.5, -0.8, -14);
  group.add(shimmerMesh);

  const plankTexture = canvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#5B3520";
    ctx.fillRect(0, 0, w, h);
    const plank = 42;
    for (let x = 0; x < w; x += plank) {
      ctx.fillStyle = x / plank % 2 ? "#6A4027" : "#5A3520";
      ctx.fillRect(x, 0, plank - 2, h);
      ctx.fillStyle = "rgba(20,10,6,0.55)";
      ctx.fillRect(x + plank - 2, 0, 2, h);
      let state = x + 3;
      const rand = () => {
        state = (state * 16807) % 2147483647;
        return state / 2147483647;
      };
      for (let i = 0; i < 22; i += 1) {
        ctx.strokeStyle = `rgba(30,16,8,${0.12 + rand() * 0.2})`;
        ctx.lineWidth = 1;
        const gx = x + 4 + rand() * (plank - 10);
        ctx.beginPath();
        ctx.moveTo(gx, rand() * h);
        ctx.lineTo(gx + (rand() - 0.5) * 4, rand() * h);
        ctx.stroke();
      }
    }
  });
  plankTexture.wrapS = plankTexture.wrapT = THREE.RepeatWrapping;
  plankTexture.repeat.set(3, 3);
  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(16, 0.32, 13),
    new THREE.MeshStandardMaterial({ map: plankTexture, color: 0xc9b8ff, roughness: 0.55, metalness: 0.18, envMapIntensity: 0.8 }),
  );
  deck.position.set(0, -0.16, -1.5);
  deck.receiveShadow = true;
  group.add(deck);

  const wood = new THREE.MeshStandardMaterial({ color: 0x3d2316, roughness: 0.7, metalness: 0.15 });
  const bulbMat = new THREE.MeshBasicMaterial({ color: 0xffd98a, fog: false });
  const glow = makeGlowTexture("rgba(255,214,140,0.9)");

  const addRail = (x1: number, z1: number, x2: number, z2: number) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.09, 0.12), wood);
    rail.position.set((x1 + x2) / 2, 1.05, (z1 + z2) / 2);
    rail.rotation.y = -Math.atan2(dz, dx);
    group.add(rail);
    const posts = Math.max(2, Math.round(len / 1.6));
    for (let i = 0; i <= posts; i += 1) {
      const t = i / posts;
      const px = x1 + dx * t;
      const pz = z1 + dz * t;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 1.1, 8), wood);
      post.position.set(px, 0.55, pz);
      post.castShadow = true;
      group.add(post);
      if (i < posts) {
        const nx = x1 + dx * ((i + 0.5) / posts);
        const nz = z1 + dz * ((i + 0.5) / posts);
        const sag = Math.sin(Math.PI * ((i + 0.5) / posts)) * 0.1;
        const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 10, 8), bulbMat);
        bulb.position.set(nx, 0.98 - sag, nz);
        group.add(bulb);
        const halo = new THREE.Sprite(new THREE.SpriteMaterial({ map: glow, color: 0xffd18a, transparent: true, opacity: 0.65, depthWrite: false, blending: THREE.AdditiveBlending }));
        halo.scale.set(0.75, 0.75, 1);
        halo.position.copy(bulb.position);
        group.add(halo);
      }
    }
  };
  addRail(-7.5, -7.5, 7.5, -7.5);
  addRail(-7.5, -7.5, -7.5, 2.5);
  addRail(7.5, -7.5, 7.5, 2.5);

  const moonLight = new THREE.DirectionalLight(0x9db7ff, 2.4);
  moonLight.position.set(4, 9, -6);
  group.add(moonLight);
  const warm = new THREE.PointLight(0xffbf7a, 38, 16, 1.6);
  warm.position.set(-5.5, 2.2, -3);
  group.add(warm);
  const warm2 = new THREE.PointLight(0xffc98a, 24, 14, 1.6);
  warm2.position.set(5.5, 2.2, -3.5);
  group.add(warm2);

  return {
    group,
    update(time, motion) {
      if (!motion) return;
      const mat = shimmerMesh.material as THREE.MeshBasicMaterial;
      mat.opacity = 0.46 + Math.sin(time * 1.3) * 0.12;
    },
    dispose() {
      disposeTree(group);
    },
  };
}
