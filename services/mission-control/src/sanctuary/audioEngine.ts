/**
 * Procedural Spatial 3D Web Audio Engine for the Command Sanctuary.
 *
 * Zero external MP3/WAV dependencies. Generates:
 *   - Subtle localized fleet node ambient hums (positioned at node coordinates)
 *   - Crisp mechanical circuit-breaker relay clicks
 *   - Unique musical dispatch chimes per co-founder seat (#1–#6)
 *   - Resonant Seat 7 warning gong for escalations & 3-3 ties
 *
 * Stays muted until explicitly enabled by the operator.
 */
import * as THREE from "three";
import { computeSpatialGain } from "./telemetry.ts";

export interface SpatialAudioController {
  readonly enabled: boolean;
  enable: () => Promise<boolean>;
  disable: () => void;
  updateListener: (cameraPos: THREE.Vector3, lookDir: THREE.Vector3, nodeLoads: number[]) => void;
  playDispatchChime: (freqHz: number, sourcePos: THREE.Vector3) => void;
  playBreakerClick: (isTrip: boolean, sourcePos: THREE.Vector3) => void;
  playSeat7Gong: () => void;
  dispose: () => void;
}

const NODE_POSITIONS = [
  new THREE.Vector3(-4.8, 0.9, -4.4), // Alienware
  new THREE.Vector3(0.0, 0.9, -6.2), // T5500
  new THREE.Vector3(4.8, 0.9, -4.4), // Studio-4070Ti
];

const BASE_HUM_HZ = [58, 72, 64];

export function createSpatialAudioEngine(): SpatialAudioController {
  let ctx: AudioContext | null = null;
  let masterGain: GainNode | null = null;
  let enabled = false;
  let humOscillators: Array<{ osc: OscillatorNode; gain: GainNode; panner: PannerNode }> = [];
  let lastCamPos = new THREE.Vector3(0, 4, 12);

  function ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    if (!ctx) {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      masterGain.gain.value = 0.24;
      masterGain.connect(ctx.destination);
    }
    return ctx;
  }

  function startNodeHums(audioCtx: AudioContext) {
    if (!masterGain || humOscillators.length > 0) return;
    humOscillators = NODE_POSITIONS.map((pos, idx) => {
      const osc = audioCtx.createOscillator();
      const filter = audioCtx.createBiquadFilter();
      const gain = audioCtx.createGain();
      const panner = audioCtx.createPanner();

      osc.type = "triangle";
      osc.frequency.value = BASE_HUM_HZ[idx];
      filter.type = "lowpass";
      filter.frequency.value = 180;
      gain.gain.value = 0.02;

      panner.panningModel = "HRTF";
      panner.distanceModel = "inverse";
      panner.refDistance = 3;
      panner.maxDistance = 24;
      panner.positionX.value = pos.x;
      panner.positionY.value = pos.y;
      panner.positionZ.value = pos.z;

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(panner);
      panner.connect(masterGain!);
      osc.start();
      return { osc, gain, panner };
    });
  }

  function stopNodeHums() {
    for (const item of humOscillators) {
      try {
        item.osc.stop();
        item.osc.disconnect();
      } catch {
        // Ignore already stopped oscillators.
      }
    }
    humOscillators = [];
  }

  return {
    get enabled() {
      return enabled;
    },

    async enable() {
      const audioCtx = ensureContext();
      if (!audioCtx) return false;
      if (audioCtx.state === "suspended") {
        await audioCtx.resume();
      }
      enabled = true;
      startNodeHums(audioCtx);
      return true;
    },

    disable() {
      enabled = false;
      stopNodeHums();
      if (ctx && ctx.state === "running") {
        void ctx.suspend();
      }
    },

    updateListener(cameraPos, lookDir, nodeLoads) {
      lastCamPos.copy(cameraPos);
      if (!enabled || !ctx) return;
      const now = ctx.currentTime;
      if (ctx.listener.positionX) {
        ctx.listener.positionX.setTargetAtTime(cameraPos.x, now, 0.05);
        ctx.listener.positionY.setTargetAtTime(cameraPos.y, now, 0.05);
        ctx.listener.positionZ.setTargetAtTime(cameraPos.z, now, 0.05);
        ctx.listener.forwardX.setTargetAtTime(lookDir.x, now, 0.05);
        ctx.listener.forwardY.setTargetAtTime(lookDir.y, now, 0.05);
        ctx.listener.forwardZ.setTargetAtTime(lookDir.z, now, 0.05);
      }

      humOscillators.forEach((item, idx) => {
        const load = nodeLoads[idx] ?? 0.4;
        const dist = cameraPos.distanceTo(NODE_POSITIONS[idx]);
        const atten = computeSpatialGain(dist, 3, 24);
        item.osc.frequency.setTargetAtTime(BASE_HUM_HZ[idx] + load * 26, now, 0.15);
        item.gain.gain.setTargetAtTime(0.015 + load * 0.025 * atten, now, 0.12);
      });
    },

    playDispatchChime(freqHz, sourcePos) {
      if (!enabled || !ctx || !masterGain) return;
      const now = ctx.currentTime;
      const panner = ctx.createPanner();
      panner.panningModel = "HRTF";
      panner.positionX.value = sourcePos.x;
      panner.positionY.value = sourcePos.y;
      panner.positionZ.value = sourcePos.z;
      panner.connect(masterGain);

      const atten = Math.max(0.2, computeSpatialGain(lastCamPos.distanceTo(sourcePos), 4, 28));
      for (const mult of [1, 1.5]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = mult === 1 ? "sine" : "triangle";
        osc.frequency.setValueAtTime(freqHz * mult, now);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(0.14 * atten / mult, now + 0.025);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
        osc.connect(env);
        env.connect(panner);
        osc.start(now);
        osc.stop(now + 0.6);
      }
    },

    playBreakerClick(isTrip, sourcePos) {
      if (!enabled || !ctx || !masterGain) return;
      const now = ctx.currentTime;
      const panner = ctx.createPanner();
      panner.positionX.value = sourcePos.x;
      panner.positionY.value = sourcePos.y;
      panner.positionZ.value = sourcePos.z;
      panner.connect(masterGain);

      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "square";
      osc.frequency.setValueAtTime(isTrip ? 140 : 320, now);
      osc.frequency.exponentialRampToValueAtTime(isTrip ? 52 : 680, now + 0.07);
      env.gain.setValueAtTime(0.22, now);
      env.gain.exponentialRampToValueAtTime(0.0001, now + 0.09);
      osc.connect(env);
      env.connect(panner);
      osc.start(now);
      osc.stop(now + 0.1);
    },

    playSeat7Gong() {
      if (!enabled || !ctx || !masterGain) return;
      const now = ctx.currentTime;
      for (const [freq, amp] of [
        [146.83, 0.22],
        [220.0, 0.14],
        [329.63, 0.08],
      ] as const) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + 1.4);
        env.gain.setValueAtTime(0.0001, now);
        env.gain.exponentialRampToValueAtTime(amp, now + 0.04);
        env.gain.exponentialRampToValueAtTime(0.0001, now + 1.5);
        osc.connect(env);
        env.connect(masterGain);
        osc.start(now);
        osc.stop(now + 1.55);
      }
    },

    dispose() {
      stopNodeHums();
      if (ctx) {
        void ctx.close();
        ctx = null;
      }
      masterGain = null;
      enabled = false;
    },
  };
}
