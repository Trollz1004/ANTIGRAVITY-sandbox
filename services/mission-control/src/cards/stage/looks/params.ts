import type { ClaudiaFace, SpeechMood, VisemeShape } from "../types.ts";

export const LOOK_IDS = ["realistic", "fire", "redhair"] as const;
export type LookId = (typeof LOOK_IDS)[number];
export const LOOK_LABELS: Record<LookId, string> = { realistic: "Realistic", fire: "Fire", redhair: "Red-haired" };
export const LOOK_SIGNS: Record<LookId, string> = {
  realistic: "A soft-lit woman with red hair and a dark striped suit.",
  fire: "A face made of burning points with three orbiting fireballs.",
  redhair: "A red-haired woman holding a state sign.",
};

export const MOODS: SpeechMood[] = ["work", "stream"];
export const MOOD_LABELS: Record<SpeechMood, string> = { work: "Work", stream: "Stream" };

export const MOUTH_SHAPES_8 = ["rest", "MBP", "FV", "E", "A", "O", "OO", "L"] as const;
export const FACES_8: readonly ClaudiaFace[] = ["calm", "smug", "shock", "laugh", "rage", "flat", "rolling", "tired"];
export const VISEMES_15 = [
  "viseme_PP",
  "viseme_FF",
  "viseme_TH",
  "viseme_DD",
  "viseme_kk",
  "viseme_CH",
  "viseme_SS",
  "viseme_nn",
  "viseme_RR",
  "viseme_aa",
  "viseme_E",
  "viseme_I",
  "viseme_O",
  "viseme_U",
  "viseme_sil",
] as const;
export const VISEME_SHAPES: VisemeShape[] = [
  "rest",
  "MBP",
  "FV",
  "E",
  "A",
  "O",
  "OO",
  "L",
  ...VISEMES_15,
];

export interface MouthParams {
  open: number;
  width: number;
  round: number;
  teeth: number;
  tongue: number;
  press: number;
  teethOnLip: boolean;
}

const P = (open: number, width: number, round: number, teeth: number, tongue: number, press: number, teethOnLip = false): MouthParams => ({
  open,
  width,
  round,
  teeth,
  tongue,
  press,
  teethOnLip,
});

const MOUTH: Record<VisemeShape, MouthParams> = {
  rest: P(0.05, 0.5, 0.15, 0, 0, 0),
  MBP: P(0, 0.52, 0.1, 0, 0, 1),
  FV: P(0.16, 0.58, 0.05, 0.85, 0, 0, true),
  E: P(0.3, 0.92, 0, 0.55, 0, 0),
  A: P(0.88, 0.55, 0.2, 0.35, 0, 0),
  O: P(0.56, 0.4, 0.85, 0.1, 0, 0),
  OO: P(0.26, 0.26, 0.95, 0.05, 0, 0),
  L: P(0.34, 0.5, 0.1, 0.35, 1, 0),
  viseme_PP: P(0, 0.52, 0.1, 0, 0, 1),
  viseme_FF: P(0.16, 0.58, 0.05, 0.85, 0, 0, true),
  viseme_TH: P(0.18, 0.5, 0, 0.6, 0, 0, true),
  viseme_DD: P(0.2, 0.52, 0.05, 0.3, 0, 0),
  viseme_kk: P(0.22, 0.5, 0.1, 0.15, 0, 0),
  viseme_CH: P(0.2, 0.3, 0.75, 0.2, 0, 0),
  viseme_SS: P(0.12, 0.76, 0, 0.55, 0, 0),
  viseme_nn: P(0.16, 0.5, 0, 0.25, 0, 0),
  viseme_RR: P(0.2, 0.34, 0.7, 0.1, 0, 0),
  viseme_aa: P(0.88, 0.55, 0.2, 0.35, 0, 0),
  viseme_E: P(0.3, 0.92, 0, 0.55, 0, 0),
  viseme_I: P(0.22, 0.86, 0, 0.45, 0, 0),
  viseme_O: P(0.56, 0.4, 0.85, 0.1, 0, 0),
  viseme_U: P(0.26, 0.26, 0.95, 0.05, 0, 0),
  viseme_sil: P(0.05, 0.5, 0.15, 0, 0, 0),
};

export function visemeParams(shape: VisemeShape): MouthParams {
  return MOUTH[shape] ?? MOUTH.rest;
}

export interface FaceParams {
  browRaise: number;
  browAngle: number;
  eyeOpen: number;
  smile: number;
  jaw: number;
  tilt: number;
  squint: number;
  lookUp: number;
  browAsym: number;
  pitch: number;
}

const F = (
  browRaise: number,
  browAngle: number,
  eyeOpen: number,
  smile: number,
  jaw: number,
  tilt: number,
  squint: number,
  lookUp: number,
  browAsym = 0,
  pitch = 0,
): FaceParams => ({ browRaise, browAngle, eyeOpen, smile, jaw, tilt, squint, lookUp, browAsym, pitch });

const FACES: Record<ClaudiaFace, FaceParams> = {
  calm: F(0.15, 0, 0.95, 0.35, 0.02, 0.02, 0.05, 0, 0, 0),
  smug: F(0.35, 0.12, 0.78, 0.55, 0.02, 0.09, 0.18, 0, 0.6, -0.03),
  shock: F(1, 0.18, 1.25, -0.1, 0.55, -0.04, 0, 0.1, 0, -0.08),
  laugh: F(0.7, 0.05, 0.45, 1, 0.75, 0.06, 0.65, 0, 0, -0.05),
  rage: F(-0.25, -0.75, 0.62, -0.5, 0.6, 0.03, 0.3, 0, 0, 0.06),
  flat: F(0, 0, 0.55, 0, 0, 0, 0.25, 0, 0, 0),
  rolling: F(0.3, 0.1, 0.5, -0.2, 0.05, -0.06, 0.2, 1, 0.2, -0.04),
  tired: F(0.1, 0.4, 0.32, -0.15, 0.18, 0.1, 0.35, -0.3, 0.3, 0.09),
};

export function faceParams(face: ClaudiaFace): FaceParams {
  return FACES[face] ?? FACES.calm;
}

export function signColors(): [string, string, string] {
  return ["#FBF6EA", "#171A55", "#63CDC4"];
}

const SHAPE_LABELS: Partial<Record<VisemeShape, string>> = {
  rest: "Rest",
  MBP: "Closed (M/B/P)",
  FV: "Teeth on lip (F/V)",
  E: "Wide (E)",
  A: "Open (A)",
  O: "Round (O)",
  OO: "Small round (OO)",
  L: "Tongue up (L)",
};

export function shapeLabel(shape: VisemeShape): string {
  return SHAPE_LABELS[shape] ?? shape;
}

/** How worked up she is: faces and loud mouths speed the fireballs. */
export function workedUp(face: ClaudiaFace, mouth: { shape: VisemeShape; weight: number }, speaking: boolean): number {
  let value = 0;
  if (face === "rage") value = 1;
  else if (face === "laugh") value = 0.7;
  else if (face === "shock") value = 0.6;
  else if (face === "smug") value = 0.2;
  const open = visemeParams(mouth.shape).open * mouth.weight;
  value = Math.max(value, open * 0.8);
  if (speaking) value = Math.max(value, 0.35);
  return Math.min(1, Math.max(0, value));
}
