<script setup lang="ts">
import { computed, ref } from "vue";
import { appState } from "../store";

const handoff = computed<any>(() => appState.reports.handoff ?? {});
const copied = ref<string | null>(null);

interface Step {
  title: string;
  note: string;
  commands: string[];
}

const studioRoot = "C:\\STUDIO-4070TI\\sandbox";

const steps: Step[] = [
  {
    title: "1 · Sign in and lock the studio root",
    note: "The repo is private. gh's device flow stores the credential in Windows Credential Manager, never in this repo.",
    commands: [
      "gh auth status",
      "gh auth login --hostname github.com --git-protocol https --web",
      `$Studio = '${studioRoot}'`,
      "New-Item -ItemType Directory -Force -Path $Studio | Out-Null",
      "Set-Location $Studio",
      '$Evidence = Join-Path $env:USERPROFILE "mission-os-evidence"',
      "New-Item -ItemType Directory -Force -Path $Evidence | Out-Null",
    ],
  },
  {
    title: "2 · Clone and check out the workbench branch",
    note: "Clone into the studio root itself; no C:\\ANTIGRAVITY path and no literal username is used anywhere.",
    commands: [
      "gh repo clone Trollz1004/ANTIGRAVITY-sandbox $Studio",
      "git -C $Studio fetch origin",
      "git -C $Studio checkout feat/eval-nov29-workbench",
      "git -C $Studio rev-parse --short HEAD",
    ],
  },
  {
    title: "3 · Install the workbench dependencies",
    note: "Node 22.18+ is required: node --test strips TypeScript types for the roster and boardroom suites. Keep npm's cache under LOCALAPPDATA.",
    commands: [
      "node --version   # must be >= 22.18",
      "npm --version",
      '$env:npm_config_cache = Join-Path $env:LOCALAPPDATA "npm-cache"',
      'Set-Location "$Studio\\services\\mission-control"',
      "npm ci",
    ],
  },
  {
    title: "4 · Run every unit test and the asset gate",
    note: "The LightX2V gate is expected to exit 1 while it is closed: mounted 0, blocked 1, no SHA-256 and no Fable sign-off. LCM-X's full suite is not in this list on purpose: it imports fcntl and needs a Linux or macOS host, so this Windows box cannot reproduce it (its MCP reader does run here — see Tab 2).",
    commands: [
      "Set-Location $Studio",
      "node --test services/hermes-router/src/rosterLoader.test.ts",
      "node --test services/hermes-router/src/boardroom.test.ts",
      "node --test services/mission-control/vite-plugins/tlaCheck.test.ts",
      "node --test services/mission-control/src/claudia/soul.test.ts",
      "node --test services/mission-control/src/characters/sheet.test.ts",
      "node --test services/mission-control/src/ui/toggle-labels.test.ts",
      "node --test scripts/verify-character-sheets.test.mjs",
      "node scripts/verify-character-sheets.mjs",
      "node --test scripts/verify-claudia-assets.test.mjs",
      "node scripts/verify-claudia-assets.mjs",
      "node --test scripts/verify-lightx2v-assets.test.mjs",
      "node scripts/verify-lightx2v-assets.mjs   # exits 1 until Fable signs off",
      'Set-Location "$Studio\\services\\mission-control"',
      'npx --no-install everystate -json "$Studio\\specs\\MemoryDispatchLockBuggy.tla" -config "$Studio\\specs\\MemoryDispatchLockBuggy.cfg"',
      'npx --no-install everystate -json "$Studio\\specs\\MemoryDispatchLock.tla" -config "$Studio\\specs\\MemoryDispatchLock.cfg"',
    ],
  },
  {
    title: "5 · Typecheck and build the workbench",
    note: "Both must be clean before the local run; the same two commands gate this machine's preview.",
    commands: ['Set-Location "$Studio\\services\\mission-control"', "npm run typecheck", "npm run build"],
  },
  {
    title: "6 · Start it on loopback until FLEET_SHARED_TOKEN exists",
    note: "No token means loopback only (127.0.0.1). Set FLEET_SHARED_TOKEN first if this box must answer on the LAN.",
    commands: [
      'Set-Location "$Studio\\services\\mission-control"',
      '$env:PREVIEW_HOSTNAME = "127.0.0.1,localhost"',
      '$bind = if ($env:FLEET_SHARED_TOKEN) { "0.0.0.0" } else { "127.0.0.1" }',
      'Write-Host "workbench: http://127.0.0.1:3001 (bind $bind)"',
      "npx --no-install vite --host $bind --port 3001 --strictPort",
    ],
  },
];

const allCommands = computed(() => steps.flatMap((step) => step.commands).join("\n"));

const checks = computed(() => [
  { label: "Five MIT tool suites", value: visible() },
  { label: "Roster policy", value: handoff.value.checks?.rosterTests ?? "see run log" },
  { label: "Boardroom contracts", value: handoff.value.checks?.boardroomTests ?? "see run log" },
  { label: "TLA+ plugin test", value: handoff.value.checks?.tlaCheckTests ?? "see run log" },
  { label: "Claudia soul drift", value: handoff.value.checks?.claudiaSoulTests ?? "see run log" },
  { label: "Soul drift check tests", value: handoff.value.checks?.claudiaSoulDriftTests ?? "see run log" },
  { label: "Character sheet tests", value: handoff.value.checks?.characterSheetTests ?? "see run log" },
  { label: "Sheet contract tests", value: handoff.value.checks?.sheetContractTests ?? "see run log" },
  { label: "Toggle label tests", value: handoff.value.checks?.toggleLabelTests ?? "see run log" },
  { label: "Character sheet gate", value: handoff.value.checks?.characterSheetGate ?? "see run log" },
  { label: "Claudia asset gate", value: handoff.value.checks?.claudiaAssetGate ?? "see run log" },
  { label: "Claudia gate tests", value: handoff.value.checks?.claudiaAssetTests ?? "see run log" },
  { label: "LightX2V gate tests", value: handoff.value.checks?.lightx2vGateTests ?? "see run log" },
  { label: "LightX2V gate run", value: handoff.value.checks?.lightx2vGate ?? "see run log" },
  { label: "LCM-X pinned-host suite", value: handoff.value.checks?.lcmxHostSuite ?? "see lcm-x-report.json" },
  { label: "Workbench typecheck", value: handoff.value.checks?.typecheck ?? "see run log" },
  { label: "Workbench build", value: handoff.value.checks?.build ?? "see run log" },
]);

function visible() {
  const r = appState.reports;
  return [
    `lcm-x exit ${r.lcmx?.headline?.exitCode}`,
    `everystate ${r.everystate?.headline?.passed}/4`,
    `agency ${r.agency?.headline?.passed}/10`,
    `hermes ${r.hermes?.headline?.passed}`,
    `css ${r.css?.checks?.length}/6`,
  ].join(" · ");
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    copied.value = text;
    window.setTimeout(() => (copied.value = null), 1600);
  } catch {
    copied.value = null;
  }
}
</script>

<template>
  <section>
    <h1 class="anim-enter">Tablet → STUDIO-4070TI handoff (Windows 11 Pro)</h1>
    <p class="hint anim-enter">
      Every command below is copy-paste PowerShell rooted at <span class="mono">{{ studioRoot }}</span>. No
      <span class="mono">C:\ANTIGRAVITY</span> path and no literal username: the only home paths are
      <span class="mono">$env:USERPROFILE</span> and <span class="mono">$env:LOCALAPPDATA</span>.
    </p>

    <div class="card anim-enter" style="margin-top: 16px">
      <header>
        <h3>Branch</h3>
        <span class="badge info mono">{{ handoff.branch ?? "feat/eval-nov29-workbench" }}</span>
      </header>
      <dl class="kv">
        <dt>Repository</dt><dd class="mono">{{ handoff.repo ?? "Trollz1004/ANTIGRAVITY-sandbox" }}</dd>
        <dt>Base</dt><dd class="mono">{{ handoff.base ?? "main" }}</dd>
        <dt>Studio root</dt><dd class="mono">{{ studioRoot }}</dd>
        <dt>Head at capture</dt>
        <dd class="mono">{{ handoff.head ?? "(see PR)" }}</dd>
        <dt>Pull request</dt>
        <dd>
          <a v-if="handoff.prUrl" :href="handoff.prUrl" target="_blank" rel="noreferrer">{{ handoff.prUrl }}</a>
          <span v-else>Draft PR opens after the push; the link lands in the chat summary.</span>
        </dd>
      </dl>
      <p class="hint" style="margin: 0">
        The repository stays private until Fable completes the audit; <span class="mono">gh auth login</span> in
        step 1 is what makes the clone work on the studio box.
      </p>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <div>
          <h3>Copy-paste run order</h3>
          <div class="meta">Run top to bottom in Windows PowerShell 7; each block is independent.</div>
        </div>
        <button class="btn" @click="copy(allCommands)">{{ copied === allCommands ? "Copied ✓" : "Copy all" }}</button>
      </header>

      <div v-for="step in steps" :key="step.title" style="margin-top: 6px">
        <h3 style="margin-bottom: 2px">{{ step.title }}</h3>
        <p class="hint" style="margin: 0 0 8px">{{ step.note }}</p>
        <pre>{{ step.commands.join("\n") }}</pre>
        <button class="btn" style="margin-top: 6px" @click="copy(step.commands.join('\n'))">
          {{ copied === step.commands.join("\n") ? "Copied ✓" : "Copy block" }}
        </button>
      </div>
    </div>

    <div class="grid cols-2" style="margin-top: 18px">
      <div class="card anim-enter">
        <header>
          <h3>Check statuses</h3>
          <span class="badge" :class="handoff.checks ? 'pass' : 'warn'">{{ handoff.checks ? "recorded" : "pending" }}</span>
        </header>
        <table>
          <thead><tr><th>Check</th><th>Result</th></tr></thead>
          <tbody>
            <tr v-for="check in checks" :key="check.label">
              <td>{{ check.label }}</td>
              <td class="mono">{{ check.value }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <div class="card anim-enter">
        <header>
          <h3>Changed files</h3>
          <span class="badge info">{{ (handoff.files ?? []).length }}</span>
        </header>
        <div class="scroll-x" style="max-height: 330px">
          <table>
            <thead><tr><th>File</th></tr></thead>
            <tbody>
              <tr v-for="file in handoff.files ?? []" :key="file">
                <td class="mono">{{ file }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <h3>What this branch already proved</h3>
        <span class="badge pass">captured</span>
      </header>
      <ul>
        <li>
          LCM-X runs on its pinned Hermes host (<span class="mono">{{ appState.reports.lcmx?.hostLane?.hostKey ?? "lane pending" }}</span>),
          not on the incomplete stub.
        </li>
        <li>Roster loader: 1 primary + 2 companions, blocked engines refused in code.</li>
        <li>everystate: the buggy dispatch lock fails (exit 12) and the atomic lock passes (exit 0).</li>
        <li>ClawX boardroom: 7 seats, one human tie-breaker, live transport refused until a real adapter lands.</li>
        <li>LightX2V: gate closed on purpose — mounted 0, blocked 1, pending a real SHA-256 and Fable sign-off.</li>
      </ul>
      <details class="drawer" v-if="handoff.diffstat">
        <summary>▸ git diff --stat</summary>
        <pre>{{ handoff.diffstat }}</pre>
      </details>
      <p class="hint" style="margin: 0">
        Scratch checkouts under <span class="mono">dev-eval-nov29/</span> are gitignored: the branch carries the
        integration code, the specs and the captured JSON reports, not the multi-hundred-megabyte clones.
      </p>
    </div>
  </section>
</template>
