/**
 * One small file holds both people lists, so a customer build can swap it
 * without touching any component.
 */
export type PeopleState = "Not connected yet" | "Opens its own app";

export interface PersonRow {
  id: string;
  badge: string;
  name: string;
  job: string;
  state: PeopleState;
}

export interface PeopleStateView {
  word: PeopleState;
  shape: "hollow" | "arrow";
  color: string;
}

/** Only truthful states in Piece 1. Never Online or Busy. */
export const AI_FRIENDS: PersonRow[] = [
  { id: "claude", badge: "C", name: "Claude", job: "Plans the work and checks it as head chef.", state: "Opens its own app" },
  { id: "gemini", badge: "G", name: "Gemini", job: "Second pair of eyes for research and plans.", state: "Not connected yet" },
  { id: "grok", badge: "G", name: "Grok", job: "Fast takes and rough ideas.", state: "Not connected yet" },
  { id: "codex", badge: "X", name: "Codex", job: "Writes and tests code in its own lane.", state: "Not connected yet" },
  { id: "muse", badge: "M", name: "Muse", job: "Sketches pictures and cover art.", state: "Not connected yet" },
];

export const HANDS: PersonRow[] = [
  { id: "buffy", badge: "B", name: "Buffy", job: "Runs tools on this PC and opens pull requests.", state: "Opens its own app" },
  { id: "deepai-code", badge: "D", name: "DeepAI Code", job: "Writes code inside its own desktop app.", state: "Opens its own app" },
];

export const PEOPLE: PersonRow[] = [...AI_FRIENDS, ...HANDS];

const STATE_VIEWS: Record<PeopleState, PeopleStateView> = {
  "Not connected yet": { word: "Not connected yet", shape: "hollow", color: "#C9CFEA" },
  "Opens its own app": { word: "Opens its own app", shape: "arrow", color: "#63CDC4" },
};

export function peopleRowState(state: PeopleState): PeopleStateView {
  return STATE_VIEWS[state];
}

export interface PeopleLists {
  aiFriends: PersonRow[];
  hands: PersonRow[];
}

/** The admin flag controls the Hands list; a customer build passes false. */
export function listsFor(showAdmin: boolean): PeopleLists {
  return { aiFriends: AI_FRIENDS, hands: showAdmin ? HANDS : [] };
}

export function visibleHands(showAdmin: boolean): PersonRow[] {
  return listsFor(showAdmin).hands;
}
