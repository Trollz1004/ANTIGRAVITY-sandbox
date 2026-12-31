// Talks to the small Windows program that makes the real Windows calls.
// One line of JSON each way. It is started with no window of its own.

import { execFile, spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { createInterface } from "node:readline";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const SOURCE = fileURLToPath(new URL("../bridge/WindowBridge.cs", import.meta.url));
const REPLY_MS = 8000;

function windowsRoot() {
  return process.env.SystemRoot || process.env.WINDIR || "";
}

function findCompiler() {
  for (const bits of ["Framework64", "Framework"]) {
    const candidate = path.join(windowsRoot(), "Microsoft.NET", bits, "v4.0.30319", "csc.exe");
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/** Windows keeps its speech library in one of two places. */
function findSpeechLibrary(compiler) {
  const beside = path.join(path.dirname(compiler), "WPF", "System.Speech.dll");
  if (existsSync(beside)) return beside;
  const shared = path.join(windowsRoot(), "Microsoft.NET", "assembly", "GAC_MSIL", "System.Speech");
  try {
    for (const folder of readdirSync(shared)) {
      const candidate = path.join(shared, folder, "System.Speech.dll");
      if (existsSync(candidate)) return candidate;
    }
  } catch {
    // No shared copy.
  }
  return null;
}

/**
 * Builds the bridge program once per source version, with the compiler that
 * ships inside Windows. Nothing is downloaded or installed.
 * @returns {Promise<{exe:string, speech:boolean}>}
 */
export async function buildBridge() {
  if (process.platform !== "win32") throw new Error("The window bridge only runs on Windows.");
  const home = process.env.LOCALAPPDATA;
  if (!home) throw new Error("LOCALAPPDATA is not set.");
  const compiler = findCompiler();
  if (!compiler) throw new Error("The .NET compiler that ships with Windows was not found.");
  const speech = findSpeechLibrary(compiler);

  const source = readFileSync(SOURCE);
  const stamp = createHash("sha256").update(source).update(speech ? "speech" : "quiet").digest("hex").slice(0, 12);
  const folder = path.join(home, "MissionOS", "window-cards");
  const exe = path.join(folder, `WindowBridge-${stamp}.exe`);
  if (!existsSync(exe)) {
    mkdirSync(folder, { recursive: true });
    // Built under another name and given its real name only when whole, so a build cut short is never run.
    const fresh = path.join(folder, `WindowBridge-${stamp}.${process.pid}-${Date.now()}.building.exe`);
    const args = [
      "/nologo", "/optimize+", "/target:exe", `/out:${fresh}`,
      "/r:System.Drawing.dll", "/r:System.Web.Extensions.dll",
      speech ? `/r:${speech}` : "/define:NOSPEECH",
      SOURCE,
    ];
    try {
      await promisify(execFile)(compiler, args, { windowsHide: true });
    } catch (error) {
      rmSync(fresh, { force: true });
      throw new Error(`The bridge did not compile: ${String(error.stdout || error.message).slice(0, 600)}`);
    }
    try {
      renameSync(fresh, exe);
    } catch (error) {
      // Another start finished the same build first: use that one.
      rmSync(fresh, { force: true });
      if (!existsSync(exe)) throw new Error(`The bridge could not be put in place: ${error.message}`);
    }
  }
  return { exe, speech: Boolean(speech) };
}

export async function startBridge() {
  const { exe } = await buildBridge();
  const child = spawn(exe, [], { windowsHide: true, stdio: ["pipe", "pipe", "ignore"] });
  // A program that cannot start says so a moment after spawn returns. Wait for the answer.
  await new Promise((resolve, reject) => {
    child.once("spawn", resolve);
    child.once("error", (error) => reject(new Error(`The window bridge did not start: ${error.message}`)));
  });
  const waiting = new Map();
  const listeners = new Set();
  const exitListeners = new Set();
  let nextId = 1;
  let dead = null;

  createInterface({ input: child.stdout }).on("line", (line) => {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (message.event) {
      for (const listener of listeners) listener(message);
      return;
    }
    const entry = waiting.get(message.rid);
    if (!entry) return;
    waiting.delete(message.rid);
    clearTimeout(entry.timer);
    if (message.ok) entry.resolve(message);
    else entry.reject(new Error(message.error || "The bridge refused."));
  });

  const fail = (reason) => {
    dead = reason;
    for (const entry of waiting.values()) {
      clearTimeout(entry.timer);
      entry.reject(new Error(reason));
    }
    waiting.clear();
    for (const listener of exitListeners) listener(reason);
    exitListeners.clear();
  };
  child.on("exit", () => fail("The window bridge stopped."));
  child.on("error", (error) => fail(`The window bridge failed: ${error.message}`));
  child.stdin.on("error", () => {});

  return {
    demo: false,
    onEvent(listener) {
      listeners.add(listener);
    },
    request(message) {
      if (dead) return Promise.reject(new Error(dead));
      // "rid" numbers the request. "id" stays free for the window being asked about.
      const rid = nextId++;
      return new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
          waiting.delete(rid);
          reject(new Error("The window bridge took too long."));
        }, REPLY_MS);
        waiting.set(rid, { resolve, reject, timer });
        child.stdin.write(JSON.stringify({ ...message, rid }) + "\n");
      });
    },
    /** Told once when the program ends, for any reason. */
    onExit(listener) {
      if (dead) listener(dead);
      else exitListeners.add(listener);
    },
    stopped: () => dead !== null,
    /** Ends the program at once. Its microphone and windows handles go with it. */
    kill() {
      child.kill();
    },
    close() {
      child.stdin.end();
      // A program stuck in a Windows call never reads the end of its input.
      setTimeout(() => child.kill(), 2000).unref();
    },
  };
}
