// Start here: gives a ready request handler for the page's local server.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { checkApps, DEFAULT_APPS } from "./apps.js";
import { startBridge } from "./bridge.js";
import { createCore } from "./core.js";
import { createDemoBridge } from "./demo-bridge.js";
import { createHandler } from "./handler.js";

export { PREFIX } from "./handler.js";
export { refusal } from "./guard.js";

/** The owner's own list, made from the defaults the first time. Windows only. */
function loadApps() {
  const home = process.env.LOCALAPPDATA;
  if (process.platform !== "win32" || !home) return checkApps(DEFAULT_APPS);
  const file = path.join(home, "MissionOS", "window-cards", "apps.json");
  try {
    if (!existsSync(file)) {
      mkdirSync(path.dirname(file), { recursive: true });
      writeFileSync(file, JSON.stringify(DEFAULT_APPS, null, 2) + "\n", { flag: "wx" });
    }
    const checked = checkApps(JSON.parse(readFileSync(file, "utf8")));
    return checked.apps.length ? checked : { ...checkApps(DEFAULT_APPS), problems: checked.problems };
  } catch (error) {
    return { ...checkApps(DEFAULT_APPS), problems: [`The apps file could not be read: ${error.message}`] };
  }
}

/**
 * @param {{demo?: boolean}} [options] demo forces practice windows.
 */
export async function createWindowCards({ demo } = {}) {
  const practice = demo ?? (process.platform !== "win32" || process.env.MISSION_OS_WINDOW_CARDS === "demo");
  const { apps, problems } = loadApps();
  let bridge;
  const trouble = [...problems];
  if (practice) {
    bridge = createDemoBridge();
  } else {
    try {
      bridge = await startBridge();
    } catch (error) {
      trouble.push(String(error.message));
      bridge = createDemoBridge();
    }
  }
  const core = createCore({ bridge, apps, problems: trouble, demo: Boolean(bridge.demo) });
  const watch = setInterval(() => core.tick().catch(() => {}), 30_000);
  watch.unref();
  return {
    core,
    handler: createHandler(core),
    close: () => {
      clearInterval(watch);
      core.setMic(false).catch(() => {}).finally(() => bridge.close());
    },
  };
}
