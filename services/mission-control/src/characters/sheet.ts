/**
 * The runtime view of a character sheet. One shape, shared by the stream and
 * the future game. The gate in scripts/lib/character-sheet.mjs is the authority;
 * these types are what the workbench reads.
 */
import boneFile from "./vrm-humanoid-bones.json" with { type: "json" };
import claudiaJson from "./claudia.character.json" with { type: "json" };

export const CORE_HUMANOID_BONES: string[] = boneFile.core;
export const VRM_HUMANOID_BONES: string[] = [...boneFile.core, ...boneFile.optional];

export type CharacterRole = "stream-operator" | "stream-lane" | "npc" | "player-preset";
export type OutfitSlotName = "head" | "top" | "bottom" | "feet" | "hands" | "accessory";
export type AnimationId =
  | "idle"
  | "walk"
  | "turn"
  | "talk"
  | "typing"
  | "point"
  | "cheer"
  | "shrug"
  | "facepalm"
  | "victory";

export interface CharacterMaterial {
  id: string;
  baseColor: string;
  metalness: number;
  roughness: number;
}

export interface OutfitSlot {
  item: string;
  material: string | null;
  asset: string | null;
}

export interface CharacterAsset {
  id: string;
  kind: string;
  path: string;
  sha256: string;
  license: string;
  source: string;
}

export interface CharacterVoice {
  id: string;
  license: string;
  source: string;
  sha256?: string;
}

export interface CharacterSheet {
  schemaVersion: 1;
  id: string;
  name: string;
  role: CharacterRole;
  audience: "all-audience";
  body: {
    kind: "procedural" | "vrm" | "glb";
    rig: { standard: "vrm-humanoid"; bound: boolean; bones: string[] };
    heightMeters: number;
    proportions: { head: number; shoulders: number; torso: number; legs: number };
    blendShapes: string[];
  };
  outfit: Record<OutfitSlotName, OutfitSlot>;
  materials: CharacterMaterial[];
  animations: AnimationId[];
  expressions: string[];
  voice: CharacterVoice | null;
  persona: { soulPath: string; sourceRepo?: string; vendoredPath?: string };
  assets: CharacterAsset[];
  budget: { trianglesFull: number; trianglesLods?: number[]; texturePx: number };
}

export const claudiaSheet = claudiaJson as unknown as CharacterSheet;

export function materialColor(sheet: CharacterSheet, id: string, fallback: string): number {
  const found = sheet.materials.find((entry) => entry.id === id);
  return Number.parseInt((found?.baseColor ?? fallback).replace(/^#/, ""), 16);
}

export function outfitItems(sheet: CharacterSheet): string[] {
  return Object.values(sheet.outfit).map((slot) => slot.item);
}

export function assetById(sheet: CharacterSheet, id: string): CharacterAsset | undefined {
  return sheet.assets.find((asset) => asset.id === id);
}
