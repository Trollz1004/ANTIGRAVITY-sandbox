import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHandler } from "./handler.js";
import { SAMPLES } from "./samples.js";
import { createStore } from "./store.js";

export { PREFIX } from "./handler.js";

/** The owner's real folder. Null anywhere but Windows, and in practice mode. */
export function realRoot(env = process.env, platform = process.platform) {
  if (platform !== "win32" || !env.LOCALAPPDATA || env.MISSION_OS_WINDOW_CARDS === "demo") return null;
  return path.join(env.LOCALAPPDATA, "MissionOS", "ai-notices");
}

function practiceStore() {
  const root = mkdtempSync(path.join(tmpdir(), "mission-os-notices-"));
  const store = createStore({ root });
  for (const [ref, notice] of Object.entries(SAMPLES)) writeFileSync(path.join(root, "inbox", `${ref}.json`), JSON.stringify(notice));
  return store;
}

export function createAiNotices({ root = realRoot() } = {}) {
  return createHandler({ demo: !root, openStore: () => (root ? createStore({ root }) : practiceStore()) });
}
