<script setup lang="ts">
import { computed, ref } from "vue";
import { appState } from "../store";
import rosterIndex from "../../../../.agents/skills/roster-index.json";
import { validateSelection, type RosterIndex } from "../../../hermes-router/src/rosterLoader";

const roster = rosterIndex as unknown as RosterIndex;
const report = computed(() => appState.reports.agency ?? {});

const primary = ref<string[]>(["design-ui-finish-gate-reviewer"]);
const companions = ref<string[]>(["testing-evidence-collector"]);

const result = computed(() => validateSelection(roster, { primary: primary.value, companions: companions.value }));

function toggle(list: "primary" | "companions", id: string) {
  const target = list === "primary" ? primary : companions;
  target.value = target.value.includes(id) ? target.value.filter((entry) => entry !== id) : [...target.value, id];
}

function addBlocked(token: string) {
  primary.value = [...primary.value, token];
}

function reset() {
  primary.value = ["design-ui-finish-gate-reviewer"];
  companions.value = ["testing-evidence-collector"];
}

const grouped = computed(() => {
  const map = new Map<string, typeof roster.roles>();
  for (const role of roster.roles) {
    const list = map.get(role.capability) ?? [];
    list.push(role);
    map.set(role.capability, list);
  }
  return [...map.entries()];
});

const testOutput = computed<string>(() => report.value.wiring?.raw ?? "no captured test output");
const dryRun = computed<any>(() => report.value.dryRun ?? {});
</script>

<template>
  <section>
    <h1 class="anim-enter">Zero-bloat roster · 1 primary + 2 companions</h1>
    <p class="hint anim-enter">
      This tester calls the real <span class="mono">services/hermes-router/src/rosterLoader.ts</span> loaded from
      <span class="mono">.agents/skills/roster-index.json</span> — the same rules the router enforces at runtime.
    </p>

    <div class="grid cols-2" style="margin-top: 16px">
      <div class="card anim-enter">
        <header>
          <h3>Primary role (max 1)</h3>
          <span class="badge" :class="primary.length === 1 ? 'pass' : 'fail'">{{ primary.length }} selected</span>
        </header>
        <div v-for="[capability, roles] in grouped" :key="capability" style="margin-bottom: 10px">
          <div class="meta mono">{{ capability }}</div>
          <div class="pill-row">
            <button
              v-for="role in roles"
              :key="role.id"
              class="chip"
              :aria-pressed="primary.includes(role.id)"
              @click="toggle('primary', role.id)"
            >
              {{ role.id }}
            </button>
          </div>
        </div>
      </div>

      <div class="card anim-enter anim-delay-1">
        <header>
          <h3>Companion skills (max 2)</h3>
          <span class="badge" :class="companions.length <= 2 ? 'pass' : 'fail'">{{ companions.length }} selected</span>
        </header>
        <div class="pill-row">
          <button
            v-for="role in roster.roles"
            :key="role.id"
            class="chip"
            :aria-pressed="companions.includes(role.id)"
            @click="toggle('companions', role.id)"
          >
            {{ role.id }}
          </button>
        </div>

        <h3 style="margin-top: 14px">Try a blocked engine</h3>
        <div class="pill-row">
          <button
            v-for="engine in roster.policy.blockedEngines"
            :key="engine"
            class="chip blocked"
            :aria-pressed="primary.includes(engine)"
            @click="addBlocked(engine)"
          >
            {{ engine }}
          </button>
        </div>
        <button class="btn" style="margin-top: 12px" @click="reset">Reset to the valid selection</button>
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <h3>Policy verdict</h3>
        <span class="badge" :class="result.ok ? 'pass' : 'fail'">{{ result.ok ? "GO" : "REJECTED" }}</span>
      </header>

      <template v-if="result.ok">
        <p style="margin: 0"><strong>Exactly the files to load:</strong></p>
        <ul>
          <li v-for="file in result.files" :key="file" class="mono">{{ file }}</li>
        </ul>
      </template>

      <template v-else>
        <div class="report-error">
          <div v-for="error in result.errors" :key="error.code">
            {{ error.code }} — {{ error.message }}
            <span v-if="error.offenders.length" class="mono"> [{{ error.offenders.join(", ") }}]</span>
          </div>
        </div>
      </template>

      <dl class="kv">
        <dt>primary</dt>
        <dd class="mono">{{ result.primary?.id ?? "none" }}</dd>
        <dt>companions</dt>
        <dd class="mono">{{ result.companions.map((c) => c.id).join(", ") || "none" }}</dd>
      </dl>
    </div>

    <div class="grid cols-2" style="margin-top: 18px">
      <div class="card anim-enter">
        <header>
          <h3>Real dry run</h3>
          <span class="badge" :class="dryRun.exitCode === 0 ? 'pass' : 'fail'">exit {{ dryRun.exitCode ?? "—" }}</span>
        </header>
        <pre>{{ dryRun.command }}{{ "\n\n" }}{{ dryRun.raw }}</pre>
      </div>
      <div class="card anim-enter">
        <header>
          <h3>node --test rosterLoader</h3>
          <span class="badge" :class="report.verdict === 'pass' ? 'pass' : 'fail'">
            {{ report.headline?.passed ?? "—" }} passed
          </span>
        </header>
        <pre style="max-height: 300px">{{ testOutput }}</pre>
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <h3>Verified persona paths</h3>
      <div class="scroll-x">
        <table>
          <thead><tr><th>Role id</th><th>Path in agency-agents</th><th>Status</th></tr></thead>
          <tbody>
            <tr v-for="role in report.verifiedRoles ?? []" :key="role.id">
              <td class="mono">{{ role.id }}</td>
              <td class="mono">{{ role.path }}</td>
              <td>
                <span class="badge" :class="report.verdict === 'pass' ? 'pass' : 'warn'">
                  {{ report.verdict === "pass" ? "exists" : "unverified" }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint" style="margin: 0">
        The three families the order named — Persona Walkthrough, Payments &amp; Billing, Offer &amp; Lead Gen — all
        exist under division-prefixed filenames. Healthcare is present upstream and deliberately not indexed.
      </p>
    </div>
  </section>
</template>
