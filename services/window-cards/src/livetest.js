// A live check for a Windows PC. Unlike selftest, this one takes over the screen
// for a few seconds: it opens one practice app, moves between windows, and closes
// only the window it opened. It types nothing and prints no window title.
// Run only when the owner has agreed: npm run livetest
// Add --mic to also start and stop the microphone once.
// Add --picture <file> to save the practice window's live picture.

import { writeFileSync } from "node:fs";
import { createWindowCards } from "./index.js";

// Paint first: it starts blank. Notepad can reopen old notes, so it is the last choice.
const PRACTICE = ["paint", "calculator", "notepad"];
const lines = [];
const say = (ok, text) => lines.push(`${ok ? "PASS" : "FAIL"}  ${text}`);
const note = (text) => lines.push(`NOTE  ${text}`);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const flag = (name) => {
  const at = process.argv.indexOf(name);
  return at === -1 ? null : process.argv[at + 1] ?? "";
};

let cards;
try {
  if (process.platform !== "win32") throw new Error("This check is for Windows.");
  cards = await createWindowCards({ demo: false });
  const { core } = cards;
  const before = await core.getState();
  if (before.demo) throw new Error(`The helper did not start: ${before.problems.join(" ")}`);
  const beforeIds = new Set(before.windows.map((win) => win.id));
  const home = before.windows.find((win) => win.front) ?? null;
  note(`${before.windows.length} windows open before the test`);

  // A practice app that is not open yet, so the window we close is surely ours.
  const appId = PRACTICE.find(
    (id) => before.apps.some((app) => app.id === id) && !before.windows.some((win) => win.appId === id),
  );
  if (!appId) throw new Error("No practice app on the apps list is free to open. Nothing was opened or closed.");

  const opened = await core.open(appId);
  say(opened.ok, `open: ${opened.message}`);
  const mine = (await core.refresh(true)).find((win) => win.appId === appId && !beforeIds.has(win.id));
  if (!mine) throw new Error("No new window appeared for the practice app. Nothing was closed.");
  say(mine.front, "the new window is the one Windows reports in front");

  const picture = flag("--picture");
  if (picture) {
    const shot = await core.picture("thumb", mine.id, 1280);
    if (shot) writeFileSync(picture, shot.data);
    say(Boolean(shot), shot ? `picture saved, ${Math.round(shot.data.length / 1024)} KB` : "no picture came back");
  }

  if (home) {
    const back = await core.switchTo(home.id);
    say(back.ok, back.ok ? "switched to the window that was in front before" : "Windows kept the earlier window behind");
  } else {
    note("no window was in front before the test, so that switch was skipped");
  }

  const again = await core.switchTo(mine.id);
  say(again.ok, `switch by button: ${again.message}`);

  if (home) await core.switchTo(home.id);
  const typed = await core.say(`Claudia, pull up ${mine.label}`);
  say(typed.ok, `typed sentence: ${typed.message}`);

  const ask = await core.requestClose(mine.id);
  say(ask.ok && ask.asks === true, "close asks first");
  const stillOpen = (await core.refresh(true)).some((win) => win.id === mine.id);
  say(stillOpen, "the window is still open while the question waits");
  const closed = await core.confirm(ask.askId);
  let gone = false;
  for (let waited = 0; waited < 4000 && !gone; waited += 400) {
    await sleep(400);
    gone = !(await core.refresh(true)).some((win) => win.id === mine.id);
  }
  say(closed.ok && gone, gone ? "the practice window closed after Yes" : "the practice window did not close");

  if (home) {
    const restored = await core.switchTo(home.id);
    say(restored.ok, restored.ok ? "the earlier window is in front again" : "the earlier window could not be put back in front");
  }
  const after = await core.refresh(true);
  const lost = [...beforeIds].filter((id) => !after.some((win) => win.id === id)).length;
  const extra = after.filter((win) => !beforeIds.has(win.id)).length;
  say(lost === 0, `${lost} of the earlier windows are missing`);
  say(extra === 0, `${extra} new windows are left open`);

  if (process.argv.includes("--mic")) {
    const on = await core.setMic(true);
    say(on.ok, `microphone: ${on.message}`);
    await sleep(1500);
    const off = await core.setMic(false);
    say(off.ok, `microphone: ${off.message}`);
  }
} catch (error) {
  say(false, String(error.message));
} finally {
  cards?.close();
}
console.log(lines.join("\n"));
process.exitCode = lines.some((line) => line.startsWith("FAIL")) ? 1 : 0;
