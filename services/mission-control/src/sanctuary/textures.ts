/**
 * Procedural CanvasTexture generators for the 3D Command Sanctuary.
 *
 * Zero external image URLs or 404s. Every color texture uses SRGBColorSpace
 * and max anisotropy; bump maps remain linear (NoColorSpace).
 */
import * as THREE from "three";

export interface ProceduralTexturePack {
  pcbAlbedo: THREE.CanvasTexture;
  pcbBump: THREE.CanvasTexture;
  copperAlbedo: THREE.CanvasTexture;
  copperBump: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function configureTexture(tex: THREE.CanvasTexture, isColor: boolean, maxAniso: number, repeat = 4): THREE.CanvasTexture {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat, repeat);
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = Math.min(8, Math.max(1, maxAniso));
  tex.needsUpdate = true;
  return tex;
}

export function createSanctuaryTextures(renderer: THREE.WebGLRenderer): ProceduralTexturePack {
  const maxAniso = renderer.capabilities.getMaxAnisotropy();

  // 1. Salvaged E-Waste PCB Circuitry & Carbon Deck (albedo + bump)
  const pcbSize = 512;
  const pcbCanvas = document.createElement("canvas");
  pcbCanvas.width = pcbSize;
  pcbCanvas.height = pcbSize;
  const pctx = pcbCanvas.getContext("2d")!;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = pcbSize;
  bumpCanvas.height = pcbSize;
  const bctx = bumpCanvas.getContext("2d")!;

  // Dark obsidian-emerald recycled solder mask base
  pctx.fillStyle = "#0e1517";
  pctx.fillRect(0, 0, pcbSize, pcbSize);
  bctx.fillStyle = "#303030";
  bctx.fillRect(0, 0, pcbSize, pcbSize);

  // Subtle woven carbon-fibre under-grid
  pctx.strokeStyle = "rgba(255,255,255,0.035)";
  pctx.lineWidth = 1;
  for (let i = -pcbSize; i < pcbSize * 2; i += 10) {
    pctx.beginPath();
    pctx.moveTo(i, 0);
    pctx.lineTo(i + pcbSize, pcbSize);
    pctx.stroke();
  }

  // Etched copper & muted gold PCB traces + IC footprints
  const tracePalette = ["#8b5a2b", "#b87333", "#2b5c58", "#c88a4b"];
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let t = 0; t < 48; t += 1) {
    const x0 = Math.floor(rand() * 16) * 32 + 16;
    const y0 = Math.floor(rand() * 16) * 32 + 16;
    const len1 = (1 + Math.floor(rand() * 4)) * 32;
    const dir = rand() > 0.5 ? 1 : -1;
    const x1 = x0 + dir * len1;
    const y1 = y0 + (rand() > 0.5 ? 32 : -32);
    const col = tracePalette[t % tracePalette.length];

    pctx.strokeStyle = col;
    pctx.globalAlpha = 0.55;
    pctx.lineWidth = 2.5;
    pctx.beginPath();
    pctx.moveTo(x0, y0);
    pctx.lineTo(x1 - dir * 16, y0);
    pctx.lineTo(x1, y1);
    pctx.stroke();

    bctx.strokeStyle = "#b5b5b5";
    bctx.lineWidth = 3;
    bctx.beginPath();
    bctx.moveTo(x0, y0);
    bctx.lineTo(x1 - dir * 16, y0);
    bctx.lineTo(x1, y1);
    bctx.stroke();

    // Copper via pads
    pctx.globalAlpha = 0.8;
    pctx.fillStyle = "#d99b52";
    pctx.beginPath();
    pctx.arc(x0, y0, 4, 0, Math.PI * 2);
    pctx.fill();
    pctx.fillStyle = "#08090a";
    pctx.beginPath();
    pctx.arc(x0, y0, 1.8, 0, Math.PI * 2);
    pctx.fill();
  }

  // Recycled IC chip sockets
  pctx.globalAlpha = 1;
  for (let c = 0; c < 6; c += 1) {
    const cx = Math.floor(rand() * 12) * 38 + 24;
    const cy = Math.floor(rand() * 12) * 38 + 24;
    pctx.fillStyle = "#14181e";
    pctx.fillRect(cx, cy, 42, 42);
    pctx.strokeStyle = "#b87333";
    pctx.lineWidth = 1.5;
    pctx.strokeRect(cx, cy, 42, 42);
    bctx.fillStyle = "#e0e0e0";
    bctx.fillRect(cx, cy, 42, 42);
    // Pins
    pctx.fillStyle = "#d4a36a";
    for (let pin = 4; pin <= 36; pin += 8) {
      pctx.fillRect(cx - 5, cy + pin, 5, 3);
      pctx.fillRect(cx + 42, cy + pin, 5, 3);
    }
  }

  const pcbAlbedo = configureTexture(new THREE.CanvasTexture(pcbCanvas), true, maxAniso, 6);
  const pcbBump = configureTexture(new THREE.CanvasTexture(bumpCanvas), false, maxAniso, 6);

  // 2. Salvaged Brushed Copper Heatsink Texture
  const cuCanvas = document.createElement("canvas");
  cuCanvas.width = 256;
  cuCanvas.height = 256;
  const cctx = cuCanvas.getContext("2d")!;
  const cuBumpCanvas = document.createElement("canvas");
  cuBumpCanvas.width = 256;
  cuBumpCanvas.height = 256;
  const cbctx = cuBumpCanvas.getContext("2d")!;

  cctx.fillStyle = "#96582f";
  cctx.fillRect(0, 0, 256, 256);
  cbctx.fillStyle = "#404040";
  cbctx.fillRect(0, 0, 256, 256);

  for (let y = 0; y < 256; y += 8) {
    cctx.fillStyle = y % 16 === 0 ? "#c87d4b" : "#5a3219";
    cctx.fillRect(0, y, 256, 5);
    cbctx.fillStyle = y % 16 === 0 ? "#dcdcdc" : "#222222";
    cbctx.fillRect(0, y, 256, 5);
  }
  const copperAlbedo = configureTexture(new THREE.CanvasTexture(cuCanvas), true, maxAniso, 2);
  const copperBump = configureTexture(new THREE.CanvasTexture(cuBumpCanvas), false, maxAniso, 2);

  // 3. Soft Radial Contact Shadow Disc
  const shCanvas = document.createElement("canvas");
  shCanvas.width = 128;
  shCanvas.height = 128;
  const sctx = shCanvas.getContext("2d")!;
  const grad = sctx.createRadialGradient(64, 64, 6, 64, 64, 62);
  grad.addColorStop(0, "rgba(0,0,0,0.72)");
  grad.addColorStop(0.55, "rgba(0,0,0,0.34)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;
  contactShadow.needsUpdate = true;

  return {
    pcbAlbedo,
    pcbBump,
    copperAlbedo,
    copperBump,
    contactShadow,
    dispose: () => {
      pcbAlbedo.dispose();
      pcbBump.dispose();
      copperAlbedo.dispose();
      copperBump.dispose();
      contactShadow.dispose();
    },
  };
}

/**
 * Retro-Analog Dial Gauge CanvasTexture renderer for VRAM, CPU & Latency.
 */
export interface AnalogDialRenderer {
  texture: THREE.CanvasTexture;
  update: (params: { title: string; valueText: string; ratio: number; alert: boolean }) => void;
  dispose: () => void;
}

export function createAnalogDialTexture(maxAniso: number): AnalogDialRenderer {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = Math.min(8, Math.max(1, maxAniso));

  function update(params: { title: string; valueText: string; ratio: number; alert: boolean }) {
    const { title, valueText, ratio, alert } = params;
    const clamped = Math.max(0, Math.min(1, ratio));
    ctx.clearRect(0, 0, 256, 256);

    // Brushed bezel + recessed obsidian dial face
    ctx.fillStyle = "#161a20";
    ctx.beginPath();
    ctx.arc(128, 128, 122, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = alert ? "#ff9a94" : "#c87d4b";
    ctx.lineWidth = 8;
    ctx.stroke();

    ctx.fillStyle = "#0a0d11";
    ctx.beginPath();
    ctx.arc(128, 128, 108, 0, Math.PI * 2);
    ctx.fill();

    // Scale ticks (-135 deg to +135 deg)
    const startAngle = Math.PI * 0.75;
    const sweep = Math.PI * 1.5;
    for (let i = 0; i <= 10; i += 1) {
      const a = startAngle + (i / 10) * sweep;
      const inner = i % 2 === 0 ? 78 : 88;
      const outer = 100;
      ctx.strokeStyle = i >= 8 ? "#ff9a94" : i >= 6 ? "#ffc44d" : "#7fd4ff";
      ctx.lineWidth = i % 2 === 0 ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * inner, 128 + Math.sin(a) * inner);
      ctx.lineTo(128 + Math.cos(a) * outer, 128 + Math.sin(a) * outer);
      ctx.stroke();
    }

    // Active arc glow
    ctx.strokeStyle = alert ? "#ff6b6b" : clamped > 0.78 ? "#ffc44d" : "#5ce6a0";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(128, 128, 70, startAngle, startAngle + clamped * sweep);
    ctx.stroke();

    // Analog needle
    const needleAngle = startAngle + clamped * sweep;
    ctx.strokeStyle = alert ? "#ff9a94" : "#ffc44d";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(128 - Math.cos(needleAngle) * 16, 128 - Math.sin(needleAngle) * 16);
    ctx.lineTo(128 + Math.cos(needleAngle) * 86, 128 + Math.sin(needleAngle) * 86);
    ctx.stroke();

    ctx.fillStyle = "#e6b06b";
    ctx.beginPath();
    ctx.arc(128, 128, 10, 0, Math.PI * 2);
    ctx.fill();

    // Title & crisp digital readout
    ctx.fillStyle = "#ced2da";
    ctx.font = "600 22px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(title, 128, 178);

    ctx.fillStyle = alert ? "#ff9a94" : "#f6f7f9";
    ctx.font = "700 28px monospace";
    ctx.fillText(valueText, 128, 214);

    texture.needsUpdate = true;
  }

  return {
    texture,
    update,
    dispose: () => texture.dispose(),
  };
}
