<script setup lang="ts">
import { computed, ref } from "vue";
import { appState } from "../store";
import { motionControl } from "../ui/toggle-labels.ts";

const report = computed(() => appState.reports.hermes ?? {});
const motionReport = computed(() => appState.reports.css ?? {});

const STEPS = [
  {
    title: "1 · Plan locked",
    body: "pre_tool_call blocks every mutating tool. The only writable path is .hermes/plans/.",
    detail: "plan_mode/plugin.py:809 registers the hook; the handler lives at :2571.",
  },
  {
    title: "2 · Review hashed plan",
    body: "The plan is shown with an exact revision number; its SHA-256 digest is computed over the file bytes.",
    detail: "plan_mode/approval.py:51 — plan_digest() returns hashlib.sha256(...).hexdigest().",
  },
  {
    title: "3 · Approve rev N",
    body: "Approval binds activation + revision + digest. Editing the plan after approval requires rev N+1.",
    detail: "make_rule_key binds the digest prefix so a stale card cannot authorise new bytes.",
  },
  {
    title: "4 · Execute — git is held",
    body: "While the approved plan executes, terminal git commit / git push are blocked unless you asked.",
    detail: "plugin.py:243 detects a command that starts with git commit or git push; allow_commits defaults to off.",
  },
];

const step = ref(0);
const pushAttempted = ref(false);

const pushBlocked = computed(() => step.value === 3 && pushAttempted.value);
const motionSwitch = computed(() => motionControl(appState.motion));

function advance() {
  if (step.value < STEPS.length - 1) step.value += 1;
}
function reset() {
  step.value = 0;
  pushAttempted.value = false;
}

const showcase = [
  { title: "Entrance", cls: "anim-enter", note: "slide-up + fade on mount (mc-slide-up)" },
  { title: "Hover lift", cls: "anim-hover-lift", note: "translateY(-3px) + shadow, also on :focus-visible" },
  { title: "Zoom entrance", cls: "anim-enter-zoom", note: "mc-zoom-in for panels" },
];

function copy(text: string) {
  void navigator.clipboard?.writeText(text);
}

function toggleMotion(on: boolean) {
  appState.motion = on;
  document.documentElement.dataset.motion = on ? "on" : "off";
}
</script>

<template>
  <section>
    <h1 class="anim-enter">Hermes plan lock &amp; accessible motion</h1>

    <div class="report-error anim-enter" style="border-color: rgba(255,196,77,0.5); background: rgba(255,196,77,0.08); color: var(--warn)">
      <strong>Security boundary — read this first.</strong>
      <div style="color: var(--text-soft); margin-top: 6px">
        Plan mode is a Hermes-native guardrail, not an OS sandbox.
        <span class="mono">{{ report.securityBoundary?.quote }}</span>
        Alias scripts, <span class="mono">execute_code</span>, MCP git tools and
        <span class="mono">git merge/revert/cherry-pick/am</span> are not caught either. Pair it with branch
        protection and required PR checks.
      </div>
    </div>

    <div class="grid cols-2" style="margin-top: 16px">
      <div class="card anim-enter">
        <header>
          <h3>Walkthrough</h3>
          <span class="badge" :class="step === 3 ? 'warn' : 'info'">step {{ step + 1 }}/4</span>
        </header>
        <div class="loader-bar" aria-hidden="true" style="margin-bottom: 12px"></div>
        <div v-for="(entry, index) in STEPS" :key="entry.title" class="card" style="background: var(--carbon-2); padding: 12px; margin-bottom: 8px; opacity: index <= step ? 1 : 0.45">
          <strong>{{ entry.title }}</strong>
          <p style="margin: 4px 0 0; font-size: 0.9rem">{{ entry.body }}</p>
          <p class="hint mono" style="margin: 4px 0 0">{{ entry.detail }}</p>
        </div>
        <div class="pill-row">
          <button class="btn primary" :disabled="step === 3" @click="advance">Next step</button>
          <button class="btn" @click="reset">Reset</button>
        </div>
      </div>

      <div class="card anim-enter anim-delay-1">
        <header>
          <h3>Git guard</h3>
          <span class="badge" :class="pushBlocked ? 'fail' : 'pass'">{{ pushBlocked ? "blocked" : "idle" }}</span>
        </header>
        <p style="margin: 0">Reach step 4, then try to push:</p>
        <button class="btn danger" :disabled="step !== 3" @click="pushAttempted = true">git push origin main</button>
        <div v-if="pushBlocked" class="report-error">
          BLOCKED — plan-mode intercepted the terminal call.<br />
          <span style="color: var(--text-soft)">allow_commits is off, so git push is refused while the approved plan executes.</span>
        </div>
        <div v-else-if="step === 3" class="hint">Push is armed but the guard fires on the click.</div>
        <div v-else class="hint">Locked until the plan reaches the execute step.</div>

        <h3 style="margin-top: 8px">Real suite</h3>
        <div class="stat pass">
          <b>{{ report.headline?.passed ?? 0 }}</b>
          <span>passed · {{ report.headline?.skipped ?? 0 }} skipped · {{ report.headline?.xfailed ?? 0 }} xfailed · exit {{ report.headline?.exitCode }}</span>
        </div>
        <button class="btn" @click="copy(report.runs?.[0]?.command ?? '')">Copy test command</button>
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <div>
          <h3>MIT css-animation-snippets, adapted to carbon fibre</h3>
          <div class="meta">Live on this panel — flip Reduced Motion and watch every class stop dead.</div>
        </div>
        <label class="switch" :data-on="String(motionSwitch.checked)">
          <input
            type="checkbox"
            :checked="motionSwitch.checked"
            @change="toggleMotion(($event.target as HTMLInputElement).checked)"
          />
          Motion {{ motionSwitch.label }}
        </label>
      </header>

      <div class="grid cols-3" style="gap: 12px">
        <div
          v-for="item in showcase"
          :key="item.title"
          class="card"
          :class="item.cls"
          style="background: var(--carbon-2); min-height: 120px; justify-content: center; cursor: pointer"
          tabindex="0"
        >
          <strong>{{ item.title }}</strong>
          <span class="hint">{{ item.note }}</span>
        </div>
      </div>

      <div class="grid cols-3" style="gap: 12px; margin-top: 12px; align-items: center">
        <div>
          <div class="hint">Loader · bar</div>
          <div class="loader-bar" aria-hidden="true"></div>
        </div>
        <div>
          <div class="hint">Loader · spinner</div>
          <div class="loader-spin" role="status" aria-label="loading"></div>
        </div>
        <div>
          <div class="hint">Loader · dots</div>
          <div class="loader-dots" aria-hidden="true"><i></i><i></i><i></i></div>
        </div>
      </div>

      <div class="grid cols-2" style="gap: 12px; margin-top: 14px">
        <div class="card anim-reveal" style="background: var(--carbon-2)">
          <strong>Scroll reveal (demonstration)</strong>
          <span class="hint">This card uses the same .is-visible contract as scroll-reveal.js (threshold 0.15 upstream).</span>
        </div>
        <div class="card anim-reveal" style="background: var(--carbon-2)">
          <strong>Reduced-motion parity</strong>
          <span class="hint">Upstream forces 1 ms durations and keeps loaders visible; the same rules apply here.</span>
        </div>
      </div>

      <details class="drawer">
        <summary>▸ Audit evidence ({{ motionReport.checks?.length ?? 0 }} checks)</summary>
        <pre>{{ (motionReport.checks ?? []).map((c: any) => `${c.pass ? "PASS" : "FAIL"} ${c.label}\n  ${c.evidence}`).join("\n") }}</pre>
      </details>
    </div>
  </section>
</template>
