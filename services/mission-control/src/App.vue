<script setup lang="ts">
/**
 * Mission OS shell. The default page is the Piece 1 stage (ClaudiaStage).
 * ?view=stream shows only the stream view; ?show=... opens the proof pages.
 * Every older workbench screen stays reachable from "Workbench & more screens".
 */
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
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
import ClaudiaStage from "./cards/stage/ClaudiaStage.vue";
import ClaudiaShowcase from "./cards/stage/ClaudiaShowcase.vue";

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

const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
const isStream = params.get("view") === "stream";
const isShowcase = Boolean(params.get("show"));

const active = ref(0);
const activeTab = computed(() => TABS[active.value]);
const activeComponent = computed(() => activeTab.value.component);
const isSanctuary = computed(() => activeTab.value.id === "sanctuary" || activeTab.value.id === "windows");
const reducedMotion = computed(() => reducedMotionControl(appState.motion));
const workbenchOpen = ref(false);
const reportsLoaded = ref(false);
const sheetEl = ref<HTMLElement | null>(null);
const closeEl = ref<HTMLButtonElement | null>(null);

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

async function openWorkbench() {
  workbenchOpen.value = true;
  if (!reportsLoaded.value) {
    reportsLoaded.value = true;
    void loadReports();
  }
  await nextTick();
  observeReveals(document);
  closeEl.value?.focus({ preventScroll: true });
}

/** Keep Tab inside the open Workbench dialog. */
function trapTab(event: KeyboardEvent) {
  const root = sheetEl.value;
  if (!root) return;
  const items = Array.from(
    root.querySelectorAll<HTMLElement>('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])'),
  ).filter((el) => !el.hasAttribute("disabled") && el.offsetParent !== null);
  if (!items.length) return;
  const first = items[0];
  const last = items[items.length - 1];
  if (event.shiftKey && document.activeElement === first) {
    event.preventDefault();
    last.focus();
  } else if (!event.shiftKey && document.activeElement === last) {
    event.preventDefault();
    first.focus();
  }
}

function closeWorkbench() {
  workbenchOpen.value = false;
  const fab = document.querySelector<HTMLElement>(".wb-open");
  fab?.focus({ preventScroll: true });
}

/** Escape closes Workbench even after a click moved focus off its controls. */
function onSheetKey(event: KeyboardEvent) {
  if (event.key !== "Escape") return;
  const target = event.target as HTMLElement | null;
  if (target?.closest?.(".wb-sheet")) return;
  event.preventDefault();
  closeWorkbench();
}

watch(workbenchOpen, (open) => {
  if (open) document.addEventListener("keydown", onSheetKey);
  else document.removeEventListener("keydown", onSheetKey);
});

onBeforeUnmount(() => document.removeEventListener("keydown", onSheetKey));

watch(active, async () => {
  await nextTick();
  observeReveals(document);
  window.scrollTo({ top: 0, behavior: appState.motion ? "smooth" : "auto" });
});

onMounted(async () => {
  document.documentElement.dataset.motion = appState.motion ? "on" : "off";
  await nextTick();
  observeReveals(document);
});
</script>

<template>
  <ClaudiaStage v-if="isStream" />
  <ClaudiaShowcase v-else-if="isShowcase" />
  <div v-else class="mission-os">
    <ClaudiaStage />

    <button
      type="button"
      class="wb-open"
      :aria-expanded="workbenchOpen"
      aria-haspopup="dialog"
      @click="openWorkbench"
    >
      <span class="wb-long">Workbench</span><span class="wb-short">More</span>
    </button>

    <div
      v-if="workbenchOpen"
      ref="sheetEl"
      class="wb-sheet"
      role="dialog"
      aria-modal="true"
      aria-label="Workbench and more screens"
      @keydown.esc.stop.prevent="closeWorkbench"
      @keydown.tab="trapTab"
    >
      <div class="shell" :class="{ 'is-sanctuary': isSanctuary }">
        <header class="topbar">
          <div class="brand">
            <strong>Mission OS — Workbench</strong>
            <span>Older screens: 3D Command Sanctuary, evaluation proofs and tools</span>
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
            <button ref="closeEl" type="button" class="btn wb-close" @click="closeWorkbench">Close and go back</button>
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
    </div>
  </div>
</template>
