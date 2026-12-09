#!/usr/bin/env node
/**
 * write-handoff — snapshot the branch, changed files and diffstat for Tab 7.
 *
 * Run from the repo root just before committing:
 *   node scripts/write-handoff.mjs --typecheck=passed --build=passed
 */
import { execFileSync, spawnSync } from "node:child_process";
import { writeFileSync, mkdirSync, readFileSync } from "node:fs";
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

const files = [
  ...new Set([...branchFiles, ...status, "services/mission-control/public/eval-reports/nov29/handoff.json"]),
].sort();

let diffstat = "";
try {
  diffstat = execFileSync("git", ["diff", "--stat", "main", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
} catch {
  diffstat = "(main not available locally)";
}

// Each lane's own report is the source of truth for its counts.
const readReport = (name) => {
  try {
    return JSON.parse(readFileSync(resolve(ROOT, "services/mission-control/public/eval-reports/nov29", name), "utf8"));
  } catch {
    return {};
  }
};
const lcmxReport = readReport("lcm-x-report.json");
const lcmxHeadline = lcmxReport.headline ?? {};
const gateReport = readReport("lightx2v-report.json");
const gateHeadline = gateReport.headline ?? {};

// Test counts are measured by running the suites here, never typed in.
const runTest = (files) => {
  const run = spawnSync(process.execPath, ["--test", ...files], { cwd: ROOT, encoding: "utf8" });
  const output = `${run.stdout ?? ""}\n${run.stderr ?? ""}`;
  const passed = output.match(/ℹ pass (\d+)/)?.[1];
  const failed = output.match(/ℹ fail (\d+)/)?.[1];
  if (passed == null || failed == null) return `FAILED TO RUN (exit ${run.status ?? "?"})`;
  return run.status === 0 ? `${passed} passed / ${failed} failed` : `${passed} passed / ${failed} failed (exit ${run.status})`;
};

const runScript = (script) => {
  const npm = process.platform === "win32" ? "npm.cmd" : "npm";
  const run = spawnSync(npm, ["--prefix", "services/mission-control", "run", script], {
    cwd: ROOT,
    encoding: "utf8",
    shell: true,
  });
  return run.status === 0 ? "passed" : `failed (exit ${run.status ?? "?"})`;
};

const gateRun = spawnSync(process.execPath, ["scripts/verify-lightx2v-assets.mjs"], { cwd: ROOT, encoding: "utf8" });
const claudiaGateRun = spawnSync(process.execPath, ["scripts/verify-claudia-assets.mjs"], {
  cwd: ROOT,
  encoding: "utf8",
});
const claudiaGateMounted = /mounted: (\d+)/.exec(`${claudiaGateRun.stdout ?? ""}\n${claudiaGateRun.stderr ?? ""}`)?.[1];
const sheetGateRun = spawnSync(process.execPath, ["scripts/verify-character-sheets.mjs"], {
  cwd: ROOT,
  encoding: "utf8",
});
const sheetGateMounted = /mounted: (\d+)/.exec(`${sheetGateRun.stdout ?? ""}\n${sheetGateRun.stderr ?? ""}`)?.[1];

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
    typecheck: runScript("typecheck"),
    build: runScript("build"),
    rosterTests: runTest(["services/hermes-router/src/rosterLoader.test.ts"]),
    boardroomTests: runTest(["services/hermes-router/src/boardroom.test.ts"]),
    tlaCheckTests: runTest(["services/mission-control/vite-plugins/tlaCheck.test.ts"]),
    claudiaSoulTests: runTest(["services/mission-control/src/claudia/soul.test.ts"]),
    claudiaSoulDriftTests: runTest(["scripts/check-claudia-soul.test.mjs"]),
    characterSheetTests: runTest(["scripts/verify-character-sheets.test.mjs"]),
    sheetContractTests: runTest(["services/mission-control/src/characters/sheet.test.ts"]),
    toggleLabelTests: runTest(["services/mission-control/src/ui/toggle-labels.test.ts"]),
    claudiaAssetTests: runTest(["scripts/verify-claudia-assets.test.mjs"]),
    lightx2vGateTests: runTest(["scripts/verify-lightx2v-assets.test.mjs"]),
    lightx2vGate:
      gateRun.status === 0
        ? "exit 0 — assets mountable"
        : `exit ${gateRun.status ?? "?"} — mount refused, pending hash + Fable sign-off`,
    claudiaAssetGate:
      claudiaGateRun.status === 0
        ? `exit 0 — ${claudiaGateMounted ?? "?"} source assets verified`
        : `exit ${claudiaGateRun.status ?? "?"} — Claudia asset gate refused`,
    characterSheetGate:
      sheetGateRun.status === 0
        ? `exit 0 — ${sheetGateMounted ?? "?"} character sheet${sheetGateMounted === "1" ? "" : "s"} mounted`
        : `exit ${sheetGateRun.status ?? "?"} — character sheet gate refused`,
    lcmxHostSuite:
      lcmxHeadline.exitCode === undefined
        ? "not captured"
        : lcmxHeadline.complete === false
          ? `NOT VERIFIED — suite stopped at ${lcmxReport.partialRun?.lastPercent ?? "?"}% on Linux (${lcmxReport.partialRun?.markers?.failed ?? "?"} failures seen); Windows collection exit ${lcmxHeadline.exitCode}`
          : `${lcmxHeadline.passed} passed / ${lcmxHeadline.failed} failed / ${lcmxHeadline.errors} errors / ${lcmxHeadline.skipped} skipped on ${lcmxReport.hostLane?.hostKey ?? "host lane"} (exit ${lcmxHeadline.exitCode}, ${lcmxHeadline.durationSeconds}s)`,
    studioRoot: "C:\\STUDIO-4070TI\\sandbox",
  },
};

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, `${JSON.stringify(payload, null, 2)}\n`);
console.log(`wrote ${OUT} — ${files.length} files, head ${payload.head}`);
