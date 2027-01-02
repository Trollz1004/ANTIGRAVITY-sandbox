import type { ClaudiaFace, VisemeShape } from "../types.ts";

/** Morph target names inside the pack's claudia-real.glb (MakeHuman/MPFB, CC0 parts). */
export const REAL_MORPH_NAMES = [
  "viseme_CH",
  "viseme_DD",
  "viseme_E",
  "viseme_FF",
  "viseme_I",
  "viseme_O",
  "viseme_PP",
  "viseme_RR",
  "viseme_SS",
  "viseme_TH",
  "viseme_U",
  "viseme_aa",
  "viseme_kk",
  "viseme_nn",
  "viseme_sil",
  "eyeBlinkLeft",
  "eyeBlinkRight",
  "eyeSquintLeft",
  "eyeSquintRight",
  "eyeWideLeft",
  "eyeWideRight",
  "browInnerUp",
  "browDownLeft",
  "browDownRight",
  "browOuterUpLeft",
  "browOuterUpRight",
  "mouthSmileLeft",
  "mouthSmileRight",
  "mouthFrownLeft",
  "mouthFrownRight",
  "cheekSquintLeft",
  "cheekSquintRight",
  "jawOpen",
  "mouthPucker",
] as const;

export type RealMorphName = (typeof REAL_MORPH_NAMES)[number];
export type RealWeights = Partial<Record<RealMorphName, number>>;

/** Our 23 mouth shapes map onto the 14 spoken visemes in the real model. */
export const REAL_VISEME_TARGETS: Record<VisemeShape, RealMorphName | null> = {
  rest: null,
  MBP: "viseme_PP",
  FV: "viseme_FF",
  E: "viseme_E",
  A: "viseme_aa",
  O: "viseme_O",
  OO: "viseme_U",
  L: "viseme_nn",
  viseme_PP: "viseme_PP",
  viseme_FF: "viseme_FF",
  viseme_TH: "viseme_TH",
  viseme_DD: "viseme_DD",
  viseme_kk: "viseme_kk",
  viseme_CH: "viseme_CH",
  viseme_SS: "viseme_SS",
  viseme_nn: "viseme_nn",
  viseme_RR: "viseme_RR",
  viseme_aa: "viseme_aa",
  viseme_E: "viseme_E",
  viseme_I: "viseme_I",
  viseme_O: "viseme_O",
  viseme_U: "viseme_U",
  viseme_sil: null,
};

/** How strong each viseme is at full weight, following the pack's real.js amounts. */
const VISEME_AMOUNT: Partial<Record<RealMorphName, number>> = {
  viseme_aa: 0.8,
  viseme_E: 0.7,
  viseme_I: 0.7,
  viseme_O: 0.85,
  viseme_U: 0.85,
  viseme_PP: 1,
  viseme_FF: 0.9,
  viseme_DD: 0.7,
  viseme_nn: 0.6,
  viseme_SS: 0.7,
  viseme_kk: 0.6,
  viseme_RR: 0.7,
  viseme_CH: 0.8,
};

export function realViseme(
  shape: VisemeShape,
  weight: number,
): { target: RealMorphName; value: number } | null {
  if (!Number.isFinite(weight) || weight <= 0) return null;
  const target = REAL_VISEME_TARGETS[shape];
  if (!target) return null;
  const value = Math.min(1, Math.max(0, weight)) * (VISEME_AMOUNT[target] ?? 0);
  if (value <= 0.001) return null;
  return { target, value };
}

/**
 * Eight readable faces on the real model. These use the model's own morph
 * targets (brows, lids, cheeks, jaw, mouth corners) instead of the gentle
 * procedural stand-in: shock is wide-eyed, rage lowers the brows, laugh opens
 * the mouth, smug is lopsided and tired has heavy half-closed lids.
 */
export function realFaceWeights(face: ClaudiaFace): RealWeights {
  switch (face) {
    case "smug":
      return {
        mouthSmileLeft: 0.55,
        mouthSmileRight: 0.28,
        cheekSquintLeft: 0.35,
        cheekSquintRight: 0.18,
        browOuterUpLeft: 0.7,
        browDownRight: 0.1,
        eyeSquintLeft: 0.28,
        eyeSquintRight: 0.12,
      };
    case "shock":
      return {
        browInnerUp: 0.85,
        browOuterUpLeft: 0.75,
        browOuterUpRight: 0.75,
        eyeWideLeft: 0.65,
        eyeWideRight: 0.65,
        jawOpen: 0.35,
        mouthPucker: 0.15,
      };
    case "laugh":
      return {
        mouthSmileLeft: 0.9,
        mouthSmileRight: 0.9,
        cheekSquintLeft: 0.6,
        cheekSquintRight: 0.6,
        eyeSquintLeft: 0.45,
        eyeSquintRight: 0.45,
        jawOpen: 0.5,
        browOuterUpLeft: 0.25,
        browOuterUpRight: 0.25,
      };
    case "rage":
      return {
        browDownLeft: 0.95,
        browDownRight: 0.95,
        browInnerUp: 0.15,
        eyeSquintLeft: 0.4,
        eyeSquintRight: 0.4,
        mouthFrownLeft: 0.35,
        mouthFrownRight: 0.35,
        jawOpen: 0.2,
        mouthPucker: 0.15,
      };
    case "flat":
      return {
        browDownLeft: 0.2,
        browDownRight: 0.2,
        eyeSquintLeft: 0.15,
        eyeSquintRight: 0.15,
      };
    case "rolling":
      return {
        mouthSmileLeft: 0.08,
        mouthSmileRight: 0.08,
        cheekSquintLeft: 0.05,
        cheekSquintRight: 0.05,
        browOuterUpLeft: 0.35,
        browOuterUpRight: 0.35,
        browInnerUp: 0.2,
        eyeSquintLeft: 0.12,
        eyeSquintRight: 0.12,
      };
    case "tired":
      return {
        eyeBlinkLeft: 0.28,
        eyeBlinkRight: 0.28,
        eyeSquintLeft: 0.3,
        eyeSquintRight: 0.3,
        browInnerUp: 0.2,
        browDownRight: 0.15,
        mouthFrownLeft: 0.08,
        mouthFrownRight: 0.08,
        jawOpen: 0.06,
      };
    case "calm":
    default:
      return {
        mouthSmileLeft: 0.18,
        mouthSmileRight: 0.18,
        cheekSquintLeft: 0.1,
        cheekSquintRight: 0.1,
        browInnerUp: 0.05,
      };
  }
}
