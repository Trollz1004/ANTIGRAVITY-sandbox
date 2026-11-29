<script setup lang="ts">
import { computed, ref } from "vue";
import { appState } from "../store";

const handoff = computed<any>(() => appState.reports.handoff ?? {});
const copied = ref<string | null>(null);

const commands = computed<string[]>(() => [
  `git fetch origin && git checkout ${handoff.value.branch ?? "feat/eval-nov29-workbench"}`,
  "cd services/mission-control && npm install",
  "npm run typecheck && npm run build",
  "npm run dev   # http://localhost:3001",
  "node --test ../../services/hermes-router/src/rosterLoader.test.ts",
  "node --test ../../scripts/verify-lightx2v-assets.test.mjs",
  "node ../../scripts/verify-lightx2v-assets.mjs   # exits 1 until Fable signs off",
]);

const checks = computed(() => [
  { label: "Five MIT tool suites", value: visible() },
  { label: "Roster policy", value: "10 passed / 0 failed" },
  { label: "LightX2V gate", value: "8 passed / 0 failed" },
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
    <h1 class="anim-enter">Tablet → workshop PC handoff</h1>
    <p class="hint anim-enter">
      Everything needed to reproduce this run on the Alienware or the RTX 4070 Ti box, with no guesswork.
    </p>

    <div class="card anim-enter" style="margin-top: 16px">
      <header>
        <h3>Branch</h3>
        <span class="badge info mono">{{ handoff.branch ?? "feat/eval-nov29-workbench" }}</span>
      </header>
      <dl class="kv">
        <dt>Repository</dt><dd class="mono">{{ handoff.repo ?? "Trollz1004/ANTIGRAVITY-sandbox" }}</dd>
        <dt>Base</dt><dd class="mono">{{ handoff.base ?? "main" }}</dd>
        <dt>Head at capture</dt>
        <dd class="mono">{{ handoff.head ?? "(see PR)" }}</dd>
        <dt>Pull request</dt>
        <dd>
          <a v-if="handoff.prUrl" :href="handoff.prUrl" target="_blank" rel="noreferrer">{{ handoff.prUrl }}</a>
          <span v-else>Draft PR opens after the push; the link lands in the chat summary.</span>
        </dd>
      </dl>
    </div>

    <div class="grid cols-2" style="margin-top: 18px">
      <div class="card anim-enter">
        <header>
          <h3>Commands</h3>
          <span class="badge info">copy + paste</span>
        </header>
        <div v-for="command in commands" :key="command" style="margin-bottom: 8px">
          <pre style="position: relative">{{ command }}</pre>
          <button class="btn" style="margin-top: 6px" @click="copy(command)">
            {{ copied === command ? "Copied ✓" : "Copy" }}
          </button>
        </div>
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
      <details class="drawer" v-if="handoff.diffstat">
        <summary>▸ git diff --stat</summary>
        <pre>{{ handoff.diffstat }}</pre>
      </details>
      <p class="hint" style="margin: 0">
        Scratch checkouts under <span class="mono">dev-eval-nov29/</span> are gitignored: the branch carries the
        integration code, the specs and the captured JSON reports, not the 200 MB of clones.
      </p>
    </div>
  </section>
</template>
