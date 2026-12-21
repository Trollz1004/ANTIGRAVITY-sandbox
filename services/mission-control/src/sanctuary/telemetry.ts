/**
 * Pure Electrician Mode Telemetry, Mount Plymouth Solar Sky Math,
 * Positional Audio Attenuation Bounds, and Studio Asset Budget Checks.
 *
 * Public-repo safe: uses logical fleet node labels (Alienware · Node A,
 * T5500 · Node B, Studio-4070Ti · Node C) with zero hardcoded LAN IPs.
 */

export type FleetNodeId = "alienware" | "t5500" | "studio-4070ti";
export type BreakerState = "CLOSED" | "TRIPPED" | "RESETTING";

export interface FleetNodeState {
  id: FleetNodeId;
  label: string;
  role: string;
  cpuPct: number;
  vramPct: number;
  vramUsedGb: number;
  vramTotalGb: number;
  latencyMs: number;
  tempC: number;
  breaker: BreakerState;
  lastProbeAt: string;
  source: "default" | "house-probe";
}

export function createInitialFleetNodes(): FleetNodeState[] {
  const now = new Date().toISOString();
  return [
    {
      id: "alienware",
      label: "Alienware · Node A",
      role: "Stream Deck & Vision Relay",
      cpuPct: 38,
      vramPct: 44,
      vramUsedGb: 3.5,
      vramTotalGb: 8,
      latencyMs: 14,
      tempC: 61,
      breaker: "CLOSED",
      lastProbeAt: now,
      source: "default",
    },
    {
      id: "t5500",
      label: "T5500 · Node B",
      role: "Salvage Compute & Archive Vault",
      cpuPct: 52,
      vramPct: 36,
      vramUsedGb: 4.3,
      vramTotalGb: 12,
      latencyMs: 19,
      tempC: 58,
      breaker: "CLOSED",
      lastProbeAt: now,
      source: "default",
    },
    {
      id: "studio-4070ti",
      label: "Studio-4070Ti · Node C",
      role: "Primary 3D Render & Local SLM Host",
      cpuPct: 46,
      vramPct: 62,
      vramUsedGb: 7.4,
      vramTotalGb: 12,
      latencyMs: 9,
      tempC: 64,
      breaker: "CLOSED",
      lastProbeAt: now,
      source: "default",
    },
  ];
}

export function tripNodeBreaker(node: FleetNodeState): FleetNodeState {
  return {
    ...node,
    breaker: "TRIPPED",
    latencyMs: 999,
    lastProbeAt: new Date().toISOString(),
  };
}

export function resetNodeBreaker(node: FleetNodeState): FleetNodeState {
  return {
    ...node,
    breaker: "CLOSED",
    latencyMs: node.id === "studio-4070ti" ? 9 : node.id === "alienware" ? 14 : 19,
    lastProbeAt: new Date().toISOString(),
  };
}

export function computeBusbarLoad(node: FleetNodeState): number {
  if (node.breaker === "TRIPPED") return 0.12;
  const weighted = (node.cpuPct * 0.45 + node.vramPct * 0.55) / 100;
  return Number(Math.max(0.15, Math.min(1, weighted)).toFixed(3));
}

export interface AuroraSolarPalette {
  phase: "day" | "twilight" | "night";
  hourLocal: number;
  dayFactor: number; // 1 = crisp emerald day, 0 = deep indigo/violet-amber night
  primaryRgb: [number, number, number];
  secondaryRgb: [number, number, number];
  skyHorizonHex: string;
  label: string;
}

/**
 * Computes Mount Plymouth / Central Florida (America/New_York) local solar hour
 * and smoothly interpolates aurora palette from crisp emerald-teal daylight to
 * deep indigo and violet-amber twilight.
 */
export function getMountPlymouthHour(date: Date = new Date()): number {
  try {
    const formatter = new Intl.DateTimeFormat("en-US", {
      timeZone: "America/New_York",
      hour: "numeric",
      minute: "numeric",
      hour12: false,
    });
    const parts = formatter.formatToParts(date);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 12);
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return (hour % 24) + minute / 60;
  } catch {
    return date.getUTCHours();
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function computeMountPlymouthAurora(hourLocal: number): AuroraSolarPalette {
  const h = ((hourLocal % 24) + 24) % 24;
  // Smooth daylight curve centered around 13:00 (Mount Plymouth solar noon).
  const dayFactor = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.cos(((h - 13) / 12) * Math.PI)));

  const dayPrimary: [number, number, number] = [0.18, 0.86, 0.64]; // crisp emerald-teal
  const daySecondary: [number, number, number] = [0.35, 0.82, 0.96]; // sky cyan
  const nightPrimary: [number, number, number] = [0.36, 0.28, 0.78]; // deep indigo-violet
  const nightSecondary: [number, number, number] = [0.95, 0.58, 0.28]; // violet-amber twilight

  const primaryRgb: [number, number, number] = [
    Number(lerp(nightPrimary[0], dayPrimary[0], dayFactor).toFixed(3)),
    Number(lerp(nightPrimary[1], dayPrimary[1], dayFactor).toFixed(3)),
    Number(lerp(nightPrimary[2], dayPrimary[2], dayFactor).toFixed(3)),
  ];
  const secondaryRgb: [number, number, number] = [
    Number(lerp(nightSecondary[0], daySecondary[0], dayFactor).toFixed(3)),
    Number(lerp(nightSecondary[1], daySecondary[1], dayFactor).toFixed(3)),
    Number(lerp(nightSecondary[2], daySecondary[2], dayFactor).toFixed(3)),
  ];

  const phase: AuroraSolarPalette["phase"] =
    dayFactor >= 0.65 ? "day" : dayFactor >= 0.3 ? "twilight" : "night";
  const skyHorizonHex = phase === "day" ? "#0b1419" : phase === "twilight" ? "#110f1c" : "#090b14";
  const label =
    phase === "day"
      ? "Mount Plymouth · Emerald Day"
      : phase === "twilight"
        ? "Mount Plymouth · Violet-Amber Twilight"
        : "Mount Plymouth · Indigo Night";

  return { phase, hourLocal: Number(h.toFixed(2)), dayFactor: Number(dayFactor.toFixed(3)), primaryRgb, secondaryRgb, skyHorizonHex, label };
}

/**
 * Pure positional audio inverse-distance attenuation helper with hard bounds.
 */
export function computeSpatialGain(distance: number, refDistance = 3, maxDistance = 24, rolloff = 1.1): number {
  if (!Number.isFinite(distance) || distance < 0) return 0;
  const clamped = Math.min(Math.max(distance, refDistance), maxDistance);
  const gain = refDistance / (refDistance + rolloff * (clamped - refDistance));
  const tailFade = clamped >= maxDistance ? 0 : 1 - Math.pow((clamped - refDistance) / Math.max(0.001, maxDistance - refDistance), 3);
  return Number(Math.max(0, Math.min(1, gain * tailFade)).toFixed(4));
}

export interface SceneBudgetReport {
  ok: boolean;
  assetBytes: number;
  maxAssetBytes: number;
  drawCalls: number;
  maxDrawCalls: number;
  violations: string[];
}

export const MAX_ASSET_BYTES = 5 * 1024 * 1024; // 5 MB hard studio ceiling
export const MAX_SCENE_DRAW_CALLS = 100;

export function checkSceneBudget(params: { assetBytes: number; drawCalls: number }): SceneBudgetReport {
  const violations: string[] = [];
  if (params.assetBytes > MAX_ASSET_BYTES) {
    violations.push(`Asset bytes ${params.assetBytes} exceeds 5 MB ceiling (${MAX_ASSET_BYTES}).`);
  }
  if (params.drawCalls > MAX_SCENE_DRAW_CALLS) {
    violations.push(`Draw calls ${params.drawCalls} exceeds ${MAX_SCENE_DRAW_CALLS} budget.`);
  }
  return {
    ok: violations.length === 0,
    assetBytes: params.assetBytes,
    maxAssetBytes: MAX_ASSET_BYTES,
    drawCalls: params.drawCalls,
    maxDrawCalls: MAX_SCENE_DRAW_CALLS,
    violations,
  };
}
