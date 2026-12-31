// The page server's own settings: who can connect, and which files it hands out.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const read = (name) => readFileSync(new URL(`../../mission-control/${name}`, import.meta.url), "utf8");

test("the page server listens on this PC only unless the owner asks for more", () => {
  const config = read("vite.config.ts");
  assert.match(config, /host: lan \? "0\.0\.0\.0" : "127\.0\.0\.1"/);
  assert.match(config, /PREVIEW_HOSTNAME/);
  assert.match(config, /HOUSE_PROBE_TOKEN/);
  const scripts = JSON.parse(read("package.json")).scripts;
  for (const name of ["dev", "preview"]) assert.doesNotMatch(scripts[name], /--host/, `${name} must leave the choice to the config`);
});

test("the saved decision record is never handed out as a file", () => {
  const config = read("vite.config.ts");
  assert.match(config, /deny: \[[^\]]*"\*\*\/\.mission-control-audit\/\*\*"/);
  // Setting deny replaces Vite's own list, so its entries are kept by hand.
  for (const kept of [".env", ".env.*", "*.{crt,pem}", "**/.git/**"]) assert.ok(config.includes(`"${kept}"`), kept);
});
