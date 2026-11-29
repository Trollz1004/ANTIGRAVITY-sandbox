export interface MemoryNode {
  id: string;
  label: string;
  state: "verified" | "blocked" | "partial" | "unverified";
}
