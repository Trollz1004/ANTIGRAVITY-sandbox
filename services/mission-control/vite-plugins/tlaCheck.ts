import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

import { thisPcOnly } from "./thisPcOnly";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

/** Never show a machine path, a home directory or a user name in the UI. */
function scrub(text: string): string {
  return text.split(REPO_ROOT).join("$REPO").split(homedir()).join("%USERPROFILE%");
}

interface SpecEntry {
  label: string;
  spec: string;
  cfg: string | null;
}

const SPECS: Record<string, SpecEntry> = {
  buggy: {
    label: "MemoryDispatchLockBuggy — overlapping lanes, no lock",
    spec: "specs/MemoryDispatchLockBuggy.tla",
    cfg: "specs/MemoryDispatchLockBuggy.cfg",
  },
  fixed: {
    label: "MemoryDispatchLock — atomic dispatch lock",
    spec: "specs/MemoryDispatchLock.tla",
    cfg: "specs/MemoryDispatchLock.cfg",
  },
  store: {
    label: "examples/Store.tla — NoLostUpdates upstream example",
    spec: "dev-eval-nov29/everystate/examples/Store.tla",
    cfg: null,
  },
  counter: {
    label: "examples/Counter.tla — NeverFour upstream example",
    spec: "dev-eval-nov29/everystate/examples/Counter.tla",
    cfg: null,
  },
};

export interface EverystateBin {
  command: string;
  args: string[];
}

/**
 * Resolve the installed everystate package to the JS entry declared in its own
 * package.json. Spawning the .bin shim fails on Windows: there the extensionless
 * file is a POSIX shell script, not an executable, and spawn reports ENOENT.
 */
export function resolveEverystateBin(): EverystateBin | null {
  const roots = [
    resolve(REPO_ROOT, "services/mission-control/node_modules/everystate"),
    resolve(REPO_ROOT, "node_modules/everystate"),
    resolve(REPO_ROOT, "dev-eval-nov29/ev-run/node_modules/everystate"),
  ];
  for (const root of roots) {
    const packagePath = resolve(root, "package.json");
    if (!existsSync(packagePath)) continue;
    try {
      const manifest = JSON.parse(readFileSync(packagePath, "utf8")) as {
        bin?: string | Record<string, string>;
      };
      const bin = typeof manifest.bin === "string" ? manifest.bin : manifest.bin?.everystate;
      if (!bin) continue;
      const entry = resolve(root, bin);
      if (existsSync(entry)) return { command: process.execPath, args: [entry] };
    } catch {
      // A broken package must not stop the next candidate from being tried.
    }
  }
  return null;
}

function readBody(stream: NodeJS.ReadableStream): Promise<string> {
  return new Promise((settle, fail) => {
    let body = "";
    stream.on("data", (chunk) => {
      body += String(chunk);
      if (body.length > 100_000) fail(new Error("request body too large"));
    });
    stream.on("end", () => settle(body));
    stream.on("error", fail);
  });
}

export function tlaCheck(): Plugin {
  return {
    name: "mission-control-tla-check",
    apply: "serve",
    configureServer(server) {
      let running = false; // one check at a time: each is a whole program
      thisPcOnly(server.middlewares, "/api/tla-check");
      server.middlewares.use("/api/tla-check", async (req, res) => {
        res.setHeader("content-type", "application/json");
        res.setHeader("cache-control", "no-store");

        const send = (status: number, payload: unknown) => {
          res.statusCode = status;
          res.end(JSON.stringify(payload));
        };

        if (req.method !== "POST") return send(405, { error: "POST only" });

        let specKey = "buggy";
        try {
          const parsed = JSON.parse((await readBody(req)) || "{}");
          if (typeof parsed?.spec === "string" && Object.hasOwn(SPECS, parsed.spec)) specKey = parsed.spec;
        } catch {
          return send(400, { error: "invalid JSON body" });
        }

        const binary = resolveEverystateBin();
        if (!binary) {
          return send(503, {
            error:
              "everystate CLI not installed. Run: npm install --prefix services/mission-control (or npm install --prefix dev-eval-nov29/ev-run everystate)",
            spec: specKey,
          });
        }

        const entry = SPECS[specKey];
        const args = ["-json", resolve(REPO_ROOT, entry.spec)];
        const displayArgs = ["-json", entry.spec];
        if (entry.cfg) {
          args.push("-config", resolve(REPO_ROOT, entry.cfg));
          displayArgs.push("-config", entry.cfg);
        }

        if (running) return send(429, { error: "A check is already running. Try again in a moment.", spec: specKey });
        running = true;

        const startedAt = Date.now();
        const child = spawn(binary.command, [...binary.args, ...args], {
          cwd: REPO_ROOT,
          timeout: 60_000,
        });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (chunk) => (stdout += String(chunk)));
        child.stderr.on("data", (chunk) => (stderr += String(chunk)));

        child.on("error", (error) => {
          running = false;
          send(500, { error: scrub(`failed to run everystate: ${error.message}`), spec: specKey });
        });

        child.on("close", (exitCode) => {
          running = false;
          if (res.writableEnded) return;
          let parsed: unknown = null;
          try {
            parsed = JSON.parse(stdout.trim().split("\n").filter(Boolean).pop() ?? "null");
          } catch {
            parsed = null;
          }
          send(200, {
            spec: specKey,
            label: entry.label,
            command: `everystate ${displayArgs.join(" ")}`,
            exitCode,
            durationMs: Date.now() - startedAt,
            result: parsed,
            stdoutTail: scrub(stdout.slice(-4000)),
            stderrTail: scrub(stderr.slice(-2000)),
          });
        });
      });
    },
  };
}
