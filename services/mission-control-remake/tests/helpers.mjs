import http from "node:http";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createStore } from "../server/store.mjs";
import { createApp } from "../server/app.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

// Set the forbidden words path for tests to use the example file (placeholder patterns)
process.env.MC_FORBIDDEN_WORDS_PATH = path.join(root, "config", "forbidden-words.example.json");

export function loadConfig() {
  const configDir = path.join(root, "config");
  return {
    identity: JSON.parse(fs.readFileSync(path.join(configDir, "identity.json"), "utf8")),
    team: JSON.parse(fs.readFileSync(path.join(configDir, "team.json"), "utf8")),
    lanes: JSON.parse(fs.readFileSync(path.join(configDir, "lanes.json"), "utf8")),
    meta: JSON.parse(fs.readFileSync(path.join(configDir, "meta.json"), "utf8")),
    credit: JSON.parse(fs.readFileSync(path.join(configDir, "credit.json"), "utf8")),
    seed: JSON.parse(fs.readFileSync(path.join(root, "data", "seed.json"), "utf8")),
  };
}

export async function startServer({ fleetMapPath = null, now = () => Date.now() } = {}) {
  const config = loadConfig();
  const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "mission-control-test-"));
  const store = createStore({
    dataDir,
    seed: config.seed,
    identity: config.identity,
    teamConfig: config.team,
    lanesConfig: config.lanes,
    now,
  });
  const handler = createApp({
    store,
    config: { ...config, identityDefault: config.identity },
    distDir: path.join(root, "dist"),
    fleetMapPath,
    now,
  });
  const server = http.createServer(handler);
  await new Promise((resolve) => server.listen(0, "::1", resolve));
  const { port } = server.address();
  const base = `http://[::1]:${port}`;
  return {
    base,
    store,
    dataDir,
    async close() {
      await new Promise((resolve) => server.close(resolve));
      fs.rmSync(dataDir, { recursive: true, force: true });
    },
  };
}

export async function getJson(base, route) {
  const res = await fetch(base + route);
  return { status: res.status, body: await res.json() };
}

export async function sendJson(base, method, route, body, headers = {}) {
  const res = await fetch(base + route, {
    method,
    headers: { "Content-Type": "application/json", ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
}
