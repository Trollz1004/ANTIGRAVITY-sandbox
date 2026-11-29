<script setup lang="ts">
import { computed } from "vue";
import { appState, redact } from "../store";
import HologramPedestal from "../components/HologramPedestal.vue";

const report = computed(() => appState.reports.lightx2v ?? {});
const manifest = computed(() => report.value.stage ?? {});
const gate = computed<any>(() => report.value.realGateRun ?? {});
const unlocked = computed(() => gate.value.exitCode === 0);
const checklist = computed<any[]>(() => report.value.fableChecklist ?? []);
const todo = computed(() => checklist.value.filter((item) => !item.done).length);

const envVars = ["LIGHTX2V_API_KEY", "LIGHTX2V_CLOUD_API_KEY", "LIGHTX2V_BASE_URL"];
const slots = computed<string[]>(() => report.value.stage?.slots ?? []);
</script>

<template>
  <section>
    <h1 class="anim-enter">LightX2V SFW hologram &amp; asset security gate</h1>
    <p class="hint anim-enter">
      Where the approved holographic avatar, low-poly GLBs, particles and transparent WebM overlays will mount.
      The stage renders now; it stays empty until a verified hash and Fable's flag unlock it.
    </p>

    <div class="grid cols-2" style="margin-top: 16px">
      <div class="card anim-enter">
        <header>
          <h3>Neon hologram pedestal</h3>
          <span class="badge" :class="unlocked ? 'pass' : 'warn'">{{ unlocked ? "live" : "staged" }}</span>
        </header>
        <HologramPedestal :motion="appState.motion" :unlocked="unlocked" />
        <p class="hint" style="margin: 0">
          Task <span class="mono">{{ manifest.approvedReference?.taskId }}</span> — cleared for a
          non-commercial 24/7 Mission Control stream and the 3D Three.js dashboard.
        </p>
      </div>

      <div class="card anim-enter anim-delay-1">
        <header>
          <h3>Gate status</h3>
          <span class="badge" :class="gate.exitCode === 0 ? 'pass' : 'fail'">exit {{ gate.exitCode }}</span>
        </header>
        <div class="stat" :class="gate.exitCode === 0 ? 'pass' : 'fail'">
          <b>{{ report.headline?.mounted ?? 0 }}</b>
          <span>mountable · {{ report.headline?.blocked ?? 0 }} blocked</span>
        </div>
        <pre style="max-height: 190px">{{ redact(gate.raw ?? "gate not run") }}</pre>
        <div class="pill-row">
          <span class="badge pass">SFW scope lock</span>
          <span class="badge info">0 keys in repo</span>
          <span class="badge" :class="report.license === 'MIT' ? 'warn' : 'info'">license: {{ report.license }}</span>
        </div>
      </div>
    </div>

    <div class="grid cols-2" style="margin-top: 18px">
      <div class="card anim-reveal">
        <header>
          <h3>Fable sign-off checklist</h3>
          <span class="badge" :class="todo === 0 ? 'pass' : 'warn'">{{ todo }} pending</span>
        </header>
        <ul style="list-style: none; padding: 0">
          <li v-for="item in checklist" :key="item.item" style="display: flex; gap: 10px; align-items: flex-start">
            <span class="badge" :class="item.done ? 'pass' : 'warn'">{{ item.done ? "done" : "todo" }}</span>
            <span>{{ item.item }}</span>
          </li>
        </ul>
        <p class="hint" style="margin: 0">
          When Josh drops the verified files into
          <span class="mono">services/mission-control/public/assets/lightx2v-staged/</span> and Fable sets
          <span class="mono">"fableApproved": true</span>, this tab renders them with no code change.
        </p>
      </div>

      <div class="card anim-reveal">
        <header>
          <h3>Licence &amp; credentials</h3>
          <span class="badge warn">MIT, not Apache-2.0</span>
        </header>
        <p style="margin: 0">
          {{ report.licenseEvidence }}
        </p>
        <p class="hint" style="margin: 0">
          Only variable <em>names</em> appear here — no key was requested, created, echoed or stored.
        </p>
        <div class="pill-row">
          <span v-for="name in envVars" :key="name" class="badge info mono">{{ name }}</span>
        </div>
        <pre style="max-height: 150px">{{ (report.skill?.allowedTools ?? []).join("\n") }}</pre>
      </div>
    </div>

    <div class="card anim-reveal" style="margin-top: 18px">
      <header>
        <h3>Typed staging slots</h3>
        <span class="badge info">{{ slots.length }} slots</span>
      </header>
      <div class="scroll-x">
        <table>
          <thead><tr><th>Slot</th><th>Accepts</th></tr></thead>
          <tbody>
            <tr v-for="slot in slots" :key="slot">
              <td class="mono">{{ slot }}</td>
              <td class="mono">registered · awaiting verified asset</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details class="drawer">
        <summary>▸ SHA-256 gate tests ({{ report.headline?.passed ?? 0 }} passing)</summary>
        <pre>{{ report.stage?.gateRaw }}</pre>
      </details>
    </div>
  </section>
</template>
