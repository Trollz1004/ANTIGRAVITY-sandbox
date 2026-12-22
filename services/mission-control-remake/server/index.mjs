import http from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createStore, readJson } from "./store.mjs";
import { createApp } from "./app.mjs";
import { importWheelTickets } from "./wheel.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

const host = process.env.MC_HOST;
const port = Number(process.env.MC_PORT);
if (!host || !Number.isFinite(port) || port <= 0) {
  console.error("Set MC_HOST to this PC's loopback address and MC_PORT to a free port before starting.");
  process.exit(1);
}

const configDir = path.join(root, "config");
const identityDefault = readJson(path.join(configDir, "identity.json"));
const team = readJson(path.join(configDir, "team.json"));
const lanes = readJson(path.join(configDir, "lanes.json"));
const meta = readJson(path.join(configDir, "meta.json"));
const credit = readJson(path.join(configDir, "credit.json"));
const seed = readJson(path.join(root, "data", "seed.json"));

const dataDir = process.env.MC_DATA_DIR
  ? path.resolve(process.env.MC_DATA_DIR)
  : path.join(root, "data", "runtime");

const store = createStore({ dataDir, seed, identity: identityDefault, teamConfig: team, lanesConfig: lanes });

if (process.env.WHEEL_INBOX_DIR) {
  const result = store.mutate((state) => importWheelTickets(state, process.env.WHEEL_INBOX_DIR, Date.now()));
  if (result.imported > 0) console.log(`Imported ${result.imported} wheel ticket(s).`);
}

const handler = createApp({
  store,
  config: { identityDefault, team, lanes, meta, credit },
  distDir: path.join(root, "dist"),
  fleetMapPath: process.env.FLEET_MAP_PATH ? path.resolve(process.env.FLEET_MAP_PATH) : null,
});

const server = http.createServer(handler);
server.listen(port, host, () => {
  console.log(`Mission Control is listening on the configured loopback address.`);
});
