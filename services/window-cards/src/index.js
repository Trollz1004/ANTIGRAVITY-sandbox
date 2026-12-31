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
    // The owner's list stands as written, also when it is empty or every entry was refused.
    return checkApps(JSON.parse(readFileSync(file, "utf8")));
  } catch (error) {
    // The reason can name folders on this PC, and the screen may be on a stream: it goes to the terminal only.
    console.error("[window-cards] apps file:", error);
    return { ...checkApps(DEFAULT_APPS), problems: ["The apps file could not be read. The reason is in the Mission OS terminal."] };
  }
}

/**
 * @param {{demo?: boolean, onBridgeExit?: () => void, start?: () => Promise<object>}} [options]
 * demo forces practice windows; false forces the real helper. onBridgeExit is told when the
 * Windows program ends by itself or could not start, so the caller can start a fresh helper.
 * start replaces the program start in tests.
 */
export async function createWindowCards({ demo, onBridgeExit, start = startBridge } = {}) {
  const practice = demo ?? (process.platform !== "win32" || process.env.MISSION_OS_WINDOW_CARDS === "demo");
  const { apps, problems } = loadApps();
  let bridge;
  const trouble = [...problems];
  if (practice) {
    bridge = createDemoBridge();
  } else {
    try {
      bridge = await start();
    } catch (error) {
      // The reason can name folders on this PC, and the screen may be on a stream: it goes to the terminal only.
      console.error("[window-cards] helper start:", error);
      trouble.push("The window helper could not start, so these are practice windows. The reason is in the Mission OS terminal. It is tried again shortly.");
      bridge = createDemoBridge();
      // One failed start must not leave practice windows up for good: the caller starts a fresh helper.
      onBridgeExit?.();
    }
  }
  const core = createCore({ bridge, apps, problems: trouble, demo: Boolean(bridge.demo) });
  let closing = false;
  bridge.onExit?.(() => {
    if (!closing) onBridgeExit?.();
  });
  const watch = setInterval(() => core.tick().catch(() => {}), 30_000);
  watch.unref();
  return {
    core,
    handler: createHandler(core),
    close: () => {
      closing = true;
      clearInterval(watch);
      core.setMic(false).catch(() => {}).finally(() => bridge.close());
    },
  };
}
