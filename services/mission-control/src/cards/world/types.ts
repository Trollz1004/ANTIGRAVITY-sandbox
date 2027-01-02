import type * as THREE from "three";

export type PlaceId = "control" | "deck" | "ruins" | "forest";

export interface PlaceDef {
  id: PlaceId;
  name: string;
  still: string;
}

export const PLACE_LIST: PlaceDef[] = [
  { id: "control", name: "Control room", still: "/world/places/control.jpg" },
  { id: "deck", name: "Night deck", still: "/world/places/deck.jpg" },
  { id: "ruins", name: "Desert ruins", still: "/world/places/ruins.jpg" },
  { id: "forest", name: "Forest", still: "/world/places/forest.jpg" },
];

export interface PlaceInstance {
  group: THREE.Group;
  /** Animation hook; time is seconds. */
  update?(time: number, motion: boolean): void;
  dispose(): void;
}
