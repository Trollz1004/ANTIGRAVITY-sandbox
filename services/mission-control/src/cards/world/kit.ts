import * as THREE from "three";

export function canvasTexture(width: number, height: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (ctx) draw(ctx, width, height);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  return texture;
}

export function disposeTree(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  root.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (mesh.geometry) geometries.add(mesh.geometry);
    const list = Array.isArray(mesh.material) ? mesh.material : mesh.material ? [mesh.material] : [];
    for (const material of list) {
      materials.add(material);
      const record = material as unknown as Record<string, unknown>;
      for (const key of ["map", "emissiveMap", "alphaMap", "roughnessMap", "metalnessMap", "bumpMap", "normalMap"]) {
        const value = record[key];
        if (value && (value as THREE.Texture).isTexture) textures.add(value as THREE.Texture);
      }
    }
  });
  for (const texture of textures) texture.dispose();
  for (const material of materials) material.dispose();
  for (const geometry of geometries) geometry.dispose();
}

/** A big inward-facing sky dome with a simple painted gradient; covers every camera angle. */
export function skyDome(top: string, mid: string, horizon: string, bottom: string, extras?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void): THREE.Mesh {
  const texture = canvasTexture(1024, 512, (ctx, w, h) => {
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, top);
    grad.addColorStop(0.36, top);
    grad.addColorStop(0.5, mid);
    grad.addColorStop(0.56, horizon);
    grad.addColorStop(0.62, bottom);
    grad.addColorStop(1, bottom);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    extras?.(ctx, w, h);
  });
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(38, 32, 20),
    new THREE.MeshBasicMaterial({ map: texture, side: THREE.BackSide, fog: false, depthWrite: false }),
  );
  mesh.name = "sky-dome";
  return mesh;
}

export function stars(ctx: CanvasRenderingContext2D, w: number, h: number, count: number, seed = 7): void {
  let state = seed;
  const rand = () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
  for (let i = 0; i < count; i += 1) {
    const x = rand() * w;
    const y = rand() * h * 0.46;
    const r = rand() * 1.3 + 0.35;
    ctx.globalAlpha = 0.35 + rand() * 0.6;
    ctx.fillStyle = "#FBF6EA";
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

export function moonDisc(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  const glow = ctx.createRadialGradient(x, y, r * 0.5, x, y, r * 5);
  glow.addColorStop(0, "rgba(251,246,234,0.36)");
  glow.addColorStop(0.4, "rgba(251,246,234,0.10)");
  glow.addColorStop(1, "rgba(251,246,234,0)");
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(x, y, r * 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#FBF6EA";
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(210,214,235,0.35)";
  for (const [dx, dy, rr] of [
    [-0.35, -0.2, 0.22],
    [0.28, 0.12, 0.18],
    [0.05, -0.42, 0.12],
    [-0.1, 0.4, 0.14],
  ]) {
    ctx.beginPath();
    ctx.arc(x + dx * r, y + dy * r, rr * r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function makeGlowTexture(color: string): THREE.CanvasTexture {
  return canvasTexture(128, 128, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, color);
    g.addColorStop(0.35, color);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}
