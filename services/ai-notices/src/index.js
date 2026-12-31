import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { createHandler } from "./handler.js";
import { SAMPLES } from "./samples.js";
import { createStore } from "./store.js";

export { PREFIX } from "./handler.js";

/**
 * The folder the page server and send.js share. Null in practice mode, and
 * anywhere but Windows unless MISSION_OS_NOTICES_DIR names one.
 * It is not in AppData: Windows gives programs started inside a packaged app
 * their own copy of that, so a notice could land where the page never looks.
 */
export function realRoot(env = process.env, platform = process.platform) {
  if (env.MISSION_OS_WINDOW_CARDS === "demo") return null;
  const chosen = env.MISSION_OS_NOTICES_DIR;
  if (chosen && !path.isAbsolute(chosen)) throw new Error("MISSION_OS_NOTICES_DIR must be a full path.");
  if (chosen) return chosen;
  if (platform !== "win32" || !env.USERPROFILE) return null;
  return path.join(env.USERPROFILE, "MissionOS", "ai-notices");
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
