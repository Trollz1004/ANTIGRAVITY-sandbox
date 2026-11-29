import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const HERE = dirname(fileURLToPath(import.meta.url));
const REPO_ROOT = resolve(HERE, "../../..");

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

function findBinary(): string | null {
  const candidates = [
    resolve(REPO_ROOT, "services/mission-control/node_modules/.bin/everystate"),
    resolve(REPO_ROOT, "dev-eval-nov29/ev-run/node_modules/.bin/everystate"),
  ];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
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
          if (typeof parsed?.spec === "string" && parsed.spec in SPECS) specKey = parsed.spec;
        } catch {
          return send(400, { error: "invalid JSON body" });
        }

        const binary = findBinary();
        if (!binary) {
          return send(503, {
            error:
              "everystate CLI not installed. Run: npm install --prefix services/mission-control (or npm install --prefix dev-eval-nov29/ev-run everystate)",
            spec: specKey,
          });
        }

        const entry = SPECS[specKey];
        const args = ["-json", resolve(REPO_ROOT, entry.spec)];
        if (entry.cfg) args.push("-config", resolve(REPO_ROOT, entry.cfg));

        const startedAt = Date.now();
        const child = spawn(binary, args, { cwd: REPO_ROOT, timeout: 60_000 });
        let stdout = "";
        let stderr = "";
        child.stdout.on("data", (chunk) => (stdout += String(chunk)));
        child.stderr.on("data", (chunk) => (stderr += String(chunk)));

        child.on("error", (error) => {
          send(500, { error: `failed to run everystate: ${error.message}`, spec: specKey });
        });

        child.on("close", (exitCode) => {
          let parsed: unknown = null;
          try {
            parsed = JSON.parse(stdout.trim().split("\n").filter(Boolean).pop() ?? "null");
          } catch {
            parsed = null;
          }
          send(200, {
            spec: specKey,
            label: entry.label,
            command: `everystate ${args.join(" ")}`,
            exitCode,
            durationMs: Date.now() - startedAt,
            result: parsed,
            stdoutTail: stdout.slice(-4000),
            stderrTail: stderr.slice(-2000),
          });
        });
      });
    },
  };
}
