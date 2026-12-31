// A quiet check for a Windows PC. It opens nothing, moves nothing and prints
// no window name: only counts and sizes. Run: npm run selftest
// Add --mic to also start and stop the microphone once.

import { buildBridge, startBridge } from "./bridge.js";

const lines = [];
const say = (ok, text) => lines.push(`${ok ? "PASS" : "FAIL"}  ${text}`);

let bridge;
try {
  const built = await buildBridge();
  say(true, "bridge compiled with the compiler inside Windows");
  say(built.speech, "Windows speech library found");
  bridge = await startBridge();
  const { windows } = await bridge.request({ op: "list" });
  say(windows.length > 0, `${windows.length} open windows listed`);
  say(windows.some((win) => win.front), "one of them is marked as in front");
  let thumbs = 0;
  let icons = 0;
  let bytes = 0;
  for (const win of windows) {
    const thumb = await bridge.request({ op: "thumb", id: win.id, width: 640 });
    if (thumb.data) {
      thumbs += 1;
      bytes += Buffer.from(thumb.data, "base64").length;
    }
    if ((await bridge.request({ op: "icon", id: win.id })).data) icons += 1;
  }
  const minimized = windows.filter((win) => win.minimized).length;
  say(thumbs > 0, `${thumbs} live pictures (${minimized} windows are minimized), ${Math.round(bytes / 1024)} KB in all`);
  say(icons > 0, `${icons} icons`);
  let refused = false;
  try {
    // Not a listed window. The thumb request acts on nothing even if this check were wrong.
    await bridge.request({ op: "thumb", id: 1 });
  } catch (error) {
    refused = /gone/.test(error.message);
  }
  say(refused, "a made-up window number is refused");
  if (process.argv.includes("--mic")) {
    const grammar = { wake: ["claudia"], verbs: ["pull up"], names: ["notepad"], fixed: ["stop listening"] };
    const reply = await bridge.request({ op: "listen", on: true, grammar });
    say(reply.listening === true, reply.listening ? "microphone started" : `microphone: ${reply.why}`);
    await bridge.request({ op: "listen", on: false });
  }
} catch (error) {
  say(false, String(error.message));
} finally {
  bridge?.close();
}
console.log(lines.join("\n"));
process.exitCode = lines.some((line) => line.startsWith("FAIL")) ? 1 : 0;
