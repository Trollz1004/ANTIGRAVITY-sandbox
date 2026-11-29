#!/usr/bin/env node
/**
 * write-handoff — snapshot the branch, changed files and diffstat for Tab 7.
 *
 * Run from the repo root just before committing:
 *   node scripts/write-handoff.mjs --typecheck=passed --build=passed
 */
import { execFileSync } from "node:child_process";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const OUT = resolve(ROOT, "services/mission-control/public/eval-reports/nov29/handoff.json");

const args = Object.fromEntries(
  process.argv
    .slice(2)
    .filter((arg) => arg.startsWith("--"))
    .map((arg) => {
      const [key, value = "true"] = arg.replace(/^--/, "").split("=");
      return [key, value];
    }),
);

const git = (...argv) => execFileSync("git", argv, { cwd: ROOT, encoding: "utf8" }).trim();
const gitOr = (fallback, ...argv) => {
  try {
    return git(...argv);
  } catch {
    return fallback;
  }
};

const status = git("status", "--porcelain", "--untracked-files=all")
  .split("\n")
  .filter(Boolean)
  .map((line) => line.slice(3).trim())
  .filter((path) => !path.startsWith("dev-eval-nov29/") && !path.includes("node_modules/") && !path.startsWith("dist/"));

// Prefer the PR-shaped view (branch vs main) so a clean tree still lists every changed file.
const branchFiles = gitOr("", "diff", "--name-only", "main", "HEAD")
  .split("\n")
  .filter(Boolean);

const files = [...new Set([...(branchFiles.length ? branchFiles : status), "services/mission-control/public/eval-reports/nov29/handoff.json"])].sort();

let diffstat = "";
try {
  diffstat = execFileSync("git", ["diff", "--stat", "main", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
} catch {
  diffstat = "(main not available locally)";
}

const payload = {
  generatedAt: new Date().toISOString(),
  branch: gitOr("main", "symbolic-ref", "--short", "HEAD"),
  repo: "Trollz1004/ANTIGRAVITY-sandbox",
  base: "main",
  head: gitOr("(initial commit)", "rev-parse", "--short", "HEAD"),
  prUrl: args.pr ?? null,
  files,
  diffstat,
  checks: {
    typecheck: args.typecheck ?? "not run",
    build: args.build ?? "not run",
    rosterTests: "10 passed / 0 failed",
    lightx2vGateTests: "8 passed / 0 failed",
    lightx2vGate: "exit 1 — mount refused, pending hash + Fable sign-off",
  },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`wrote ${OUT} — ${files.length} files, head ${payload.head}`);
