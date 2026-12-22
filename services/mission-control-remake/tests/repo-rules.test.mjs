import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

function walk(dir, out = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).split(path.sep).join("/");
    if (entry.isDirectory()) {
      if (["node_modules", "dist", "screenshots", "team"].includes(entry.name)) continue;
      if (rel === "data/runtime") continue;
      walk(full, out);
    } else {
      out.push({ full, rel });
    }
  }
  return out;
}

const TEXT_EXT = new Set([".js", ".jsx", ".mjs", ".json", ".css", ".html", ".md", ".txt", ".gitignore"]);

test("identity is one setting with the product name and company line", () => {
  const identity = JSON.parse(fs.readFileSync(path.join(root, "config", "identity.json"), "utf8"));
  assert.deepEqual(Object.keys(identity).sort(), ["companyLine", "productName"]);
  assert.equal(identity.productName, "Mission Control");
  assert.equal(identity.companyLine, "Joshua's AI Company");
  assert.equal(/claude/i.test(identity.productName), false);
});

test("NOTICE names Paperclip and carries the MIT licence", () => {
  const notice = fs.readFileSync(path.join(root, "NOTICE"), "utf8");
  assert.match(notice, /Paperclip/);
  assert.match(notice, /Copyright \(c\) 2025 Paperclip AI/);
  assert.match(notice, /MIT License/);
  assert.match(notice, /Permission is hereby granted, free of charge/);
  assert.match(notice, /THE SOFTWARE IS PROVIDED "AS IS"/);
  assert.match(notice, /Space Grotesk/);
  assert.match(notice, /IBM Plex Sans/);
});

test("README explains the board, the run policy and the old wheel", () => {
  const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
  assert.match(readme, /Mission Control/);
  assert.match(readme, /Joshua's AI Company/);
  assert.match(readme, /Paperclip/);
  assert.match(readme, /MC_HOST/);
  assert.match(readme, /FLEET_MAP_PATH/);
  assert.match(readme, /one concurrent run/i);
  assert.match(readme, /forty turns|40 turns/i);
  assert.match(readme, /old wheel/i);
});

test("team wiring comes from ten PR 21 cards with the right lanes and limits", () => {
  const team = JSON.parse(fs.readFileSync(path.join(root, "config", "team.json"), "utf8"));
  assert.equal(team.departments.length, 10);
  for (const dept of team.departments) {
    assert.ok(fs.existsSync(path.join(root, dept.card)), `missing card for ${dept.id}`);
    assert.ok(fs.existsSync(path.join(root, dept.soul)), `missing soul for ${dept.id}`);
    assert.ok(dept.adapter && dept.surface && dept.model && dept.wakes, `incomplete card data for ${dept.id}`);
  }
  const byId = new Map(team.departments.map((d) => [d.id, d]));
  assert.equal(byId.get("ceo").surface, "Claude Code headless");
  assert.match(byId.get("ceo").model, /Sonnet hourly/);
  assert.match(byId.get("ceo").model, /Opus 5\.5/);
  assert.match(byId.get("ceo").wakes, /hourly/i);
  assert.equal(byId.get("cto").surface, "Codex CLI");
  assert.equal(byId.get("cmo").surface, "agy");
  assert.equal(byId.get("designer").surface, "agy");
  assert.equal(byId.get("engineer").surface, "Free Claude Code");
  assert.equal(team.execution.maxConcurrentRuns, 1);
  assert.equal(team.execution.maxTurnsPerRun, 40);
  assert.equal(team.execution.dangerouslySkipPermissions, false);
  assert.equal(team.execution.dangerouslyBypassApprovalsAndSandbox, false);
  assert.equal(team.execution.providerKeysAllowed, false);
  assert.match(team.execution.authMode, /Signed-in apps only/);
  assert.equal(team.execution.enabled, false);
  assert.equal(team.pipeline.length, 6);
});

test("no hostnames, addresses or fixed ports in committed source, data or docs", () => {
  const rules = [
    { name: "loopback IPv4", re: new RegExp("\\b" + ["127", "0", "0", "1"].join("\\.") + "\\b") },
    { name: "loopback name", re: new RegExp("\\b" + "local" + "host" + "\\b", "i") },
    { name: "URL with a host", re: new RegExp("https?:" + "\\/\\/" + "[A-Za-z0-9]") },
    { name: "IPv4 address", re: new RegExp("\\b(?:" + "\\d{1,3}\\." + "){3}" + "\\d{1,3}\\b") },
    { name: "fixed port", re: new RegExp("\\b(?:" + ["31" + "00", "31" + "88", "43" + "10", "54" + "32"].join("|") + ")\\b") },
    { name: "Windows user path", re: new RegExp("[A-Za-z]:[\\\\/]" + "Users" + "[\\\\/]" + "|/c/" + "Users/", "i") },
    { name: "user folder name", re: new RegExp("\\b" + "jo" + "shi" + "\\b", "i") },
  ];
  const files = walk(root).filter(({ rel }) => {
    if (rel === "tests/repo-rules.test.mjs") return false;
    const base = path.basename(rel);
    if (base === "package-lock.json") return false;
    return TEXT_EXT.has(path.extname(rel)) || base === ".gitignore";
  });
  assert.ok(files.length > 20, "expected to scan the service files");
  const failures = [];
  for (const { full, rel } of files) {
    const text = fs.readFileSync(full, "utf8");
    for (const rule of rules) {
      if (rule.re.test(text)) failures.push(`${rel}: ${rule.name}`);
    }
  }
  assert.deepEqual(failures, []);
});

test("the footer keeps #TeamClaudeForLife and no product name carries Claude", () => {
  const app = fs.readFileSync(path.join(root, "src", "App.jsx"), "utf8");
  assert.ok(app.includes("#TeamClaudeForLife"));
  const identity = JSON.parse(fs.readFileSync(path.join(root, "config", "identity.json"), "utf8"));
  assert.equal(identity.productName.toLowerCase().includes("claude"), false);
  const index = fs.readFileSync(path.join(root, "index.html"), "utf8");
  assert.match(index, /<title>Mission Control<\/title>/);
  assert.equal(/<title>[^<]*Claude[^<]*<\/title>/i.test(index), false);
});

test("glass bars, carbon ground, yellow accent and reduced motion stay in the stylesheet", () => {
  const css = fs.readFileSync(path.join(root, "src", "styles.css"), "utf8");
  assert.match(css, /--sig:\s*#ffd21e/i);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /carbonZoom/);
  assert.match(css, /backdrop-filter:\s*blur/);
  assert.equal(/#7c3aed|#8b5cf6|purple/i.test(css), false);
});
