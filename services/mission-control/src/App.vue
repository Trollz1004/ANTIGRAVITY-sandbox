<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { appState, loadReports, observeReveals } from "./store";
import OverviewTab from "./tabs/OverviewTab.vue";
import MemoryTab from "./tabs/MemoryTab.vue";
import VerifyLabTab from "./tabs/VerifyLabTab.vue";
import RosterTab from "./tabs/RosterTab.vue";
import HermesMotionTab from "./tabs/HermesMotionTab.vue";
import LightX2VTab from "./tabs/LightX2VTab.vue";
import BoardroomTab from "./tabs/BoardroomTab.vue";
import HandoffTab from "./tabs/HandoffTab.vue";
import ClaudiaTab from "./tabs/ClaudiaTab.vue";
import StudioTab from "./tabs/StudioTab.vue";
import SanctuaryTab from "./tabs/SanctuaryTab.vue";
import DecisionGateTab from "./tabs/DecisionGateTab.vue";
import WindowCardsTab from "./tabs/WindowCardsTab.vue";
import AiNotices from "./notices/AiNotices.vue";
import { reducedMotionControl } from "./ui/toggle-labels.ts";

const TABS = [
  { id: "windows", label: "Windows · Claudia", component: WindowCardsTab },
  { id: "sanctuary", label: "3D Command Sanctuary", component: SanctuaryTab },
  { id: "decision-gate", label: "Decision Gate (v1beta)", component: DecisionGateTab },
  { id: "overview", label: "1 · Executive Proof", component: OverviewTab },
  { id: "memory", label: "2 · LCM-X / Lossless Core", component: MemoryTab },
  { id: "verify", label: "3 · Verification Lab", component: VerifyLabTab },
  { id: "roster", label: "4 · Roster 1+2", component: RosterTab },
  { id: "hermes", label: "5 · Plan Lock & Motion", component: HermesMotionTab },
  { id: "lightx2v", label: "6 · LightX2V Stage", component: LightX2VTab },
  { id: "handoff", label: "7 · Handoff & PR", component: HandoffTab },
  { id: "boardroom", label: "8 · ClawX Boardroom", component: BoardroomTab },
  { id: "claudia", label: "9 · Claudia", component: ClaudiaTab },
  { id: "studio", label: "10 · Studio · Import", component: StudioTab },
] as const;

const active = ref(0);
const activeTab = computed(() => TABS[active.value]);
const activeComponent = computed(() => activeTab.value.component);
const isSanctuary = computed(() => activeTab.value.id === "sanctuary" || activeTab.value.id === "windows");
const reducedMotion = computed(() => reducedMotionControl(appState.motion));

function setReducedMotion(on: boolean) {
  setMotion(!on);
}

function setMotion(next: boolean) {
  appState.motion = next;
  document.documentElement.dataset.motion = next ? "on" : "off";
  // Give the CSS a frame to settle, then re-arm reveals.
  window.setTimeout(() => observeReveals(document), 30);
}

function go(index: number) {
  active.value = index;
  appState.tab = index;
}

watch(active, async () => {
  await nextTick();
  observeReveals(document);
  window.scrollTo({ top: 0, behavior: appState.motion ? "smooth" : "auto" });
});

onMounted(async () => {
  document.documentElement.dataset.motion = appState.motion ? "on" : "off";
  await loadReports();
  await nextTick();
  observeReveals(document);
});
</script>

<template>
  <div class="shell" :class="{ 'is-sanctuary': isSanctuary }">
    <header class="topbar">
      <div class="brand">
        <strong>Mission OS — 3D Command Sanctuary &amp; Workbench</strong>
        <span>7-Seat 3D Sanctuary · Gemini Decision 1 Gate · Real CLI Proofs</span>
      </div>
      <AiNotices />
      <div class="toggles">
        <label class="switch" :data-on="String(reducedMotion.checked)">
          <input
            type="checkbox"
            :checked="reducedMotion.checked"
            @change="setReducedMotion(($event.target as HTMLInputElement).checked)"
          />
          Reduced Motion {{ reducedMotion.label }}
        </label>
        <label class="switch" :data-on="String(appState.redact)">
          <input
            type="checkbox"
            :checked="appState.redact"
            @change="appState.redact = ($event.target as HTMLInputElement).checked"
          />
          Stream-Safe Redaction {{ appState.redact ? "on" : "off" }}
        </label>
      </div>
    </header>

    <nav class="tabbar" role="tablist" aria-label="Workbench sections">
      <button
        v-for="(tab, index) in TABS"
        :key="tab.id"
        class="tab"
        role="tab"
        :aria-selected="index === active"
        :class="{ 'is-active': index === active }"
        :data-tab-id="tab.id"
        @click="go(index)"
      >
        {{ tab.label }}
      </button>
    </nav>

    <div v-if="appState.errors.length" class="report-error" style="margin-top: 14px">
      <strong>Report load failures</strong>
      <div v-for="err in appState.errors" :key="err">{{ err }}</div>
    </div>

    <main class="panel" role="tabpanel">
      <div v-if="appState.loading && !isSanctuary && activeTab.id !== 'decision-gate'" class="card">
        <div class="loader-bar" aria-hidden="true" style="margin-bottom: 12px"></div>
        <p class="hint">Loading captured evaluation reports…</p>
      </div>
      <component :is="activeComponent" v-else />
    </main>

    <p class="footer-note">
      3D Command Sanctuary runs locally with zero external API keys required. Decision Gate uses the
      real server-side <code>gemini-decision-1</code> v1beta Decisions API when
      <code>GEMINI_API_KEY</code> is configured. All 10 original evaluation proof tabs remain intact.
    </p>
  </div>
</template>
