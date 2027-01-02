import type * as THREE from "three";
import type { ClaudiaFace, SpeechMood, VisemeShape } from "../types.ts";

export type LookKind = "realistic" | "fire" | "redhair";

export interface MouthState {
  shape: VisemeShape;
  weight: number;
}

export interface LookFrame {
  /** Seconds since the look started. */
  time: number;
  mouth: MouthState;
  face: ClaudiaFace;
  mood: SpeechMood;
  speaking: boolean;
  /** false when motion is paused: no blink, breathe, tilt, darts or fireballs. */
  motion: boolean;
  /** Where she should look, in -1..1 across the page, or null for the viewer. */
  lookAt: { x: number; y: number } | null;
  signText: string;
  /** Set by the showcase page to fix a mouth, a face or the eyelids. */
  forceMouth?: MouthState;
  forceFace?: ClaudiaFace;
  blinkOverride?: number;
  /** Showcase tiles hide the red-haired figure's state sign so the face fills the tile. */
  hideSign?: boolean;
  /** Pixels per world unit at the look, for point sizing. */
  pixelsPerUnit: number;
  /** Camera distance to the look, for point sizing. */
  focusDist: number;
}

export interface LookFocus {
  center: THREE.Vector3;
  height: number;
  width: number;
}

export interface LookHandle {
  kind: LookKind;
  object: THREE.Object3D;
  focus: LookFocus;
  /** Optional renderer settings this look needs (the real model uses neutral tone mapping and shadows). */
  toneMapping?: THREE.ToneMapping;
  toneMappingExposure?: number;
  environmentIntensity?: number;
  shadows?: boolean;
  update(frame: LookFrame): void;
  dispose(): void;
}
