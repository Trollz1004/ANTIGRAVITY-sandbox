<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { appState } from "../store.ts";
import {
  AVATAR_VARIANTS,
  evaluateGovernanceVotes,
  SANCTUARY_SEATS,
  TROLLZ_BRB_LINES,
  type AvatarAnimState,
  type GovernanceVote,
  type SanctuarySeatId,
} from "../sanctuary/seats.ts";
import {
  filterSwarmAgents,
  SWARM_148_AGENTS,
  SWARM_DIVISIONS,
  type SwarmAgentCard,
  type SwarmDivision,
} from "../sanctuary/swarm148.ts";
import {
  computeMountPlymouthAurora,
  getMountPlymouthHour,
  type FleetNodeId,
} from "../sanctuary/telemetry.ts";
import {
  castGovernanceVote,
  cycleBrbLine,
  deploySwarmAgent,
  fireLoomDispatch,
  pushMmoEvent,
  refreshFleetTelemetry,
  sanctuaryStore,
  toggleFleetBreaker,
  type CameraPresetId,
} from "../sanctuary/sanctuaryStore.ts";
import { mountSanctuaryEngine, type SanctuaryEngineHandle } from "../sanctuary/engine.ts";
import {
  createHandGestureController,
  type HandGestureController,
  type SpatialGestureEvent,
  type SpatialGestureKind,
} from "../sanctuary/handGestureWorker.ts";

type DockSection = "cameras" | "swarm" | "governance" | "breakers" | "variants";

const canvasHost = ref<HTMLDivElement | null>(null);
const dockOpen = ref(true);
const activeDock = ref<DockSection>("cameras");
const scrollOpen = ref(true);
const webglError = ref<string | null>(null);
const swarmQuery = ref("");
const swarmDivision = ref<SwarmDivision | "All">("All");

let engine: SanctuaryEngineHandle | null = null;
let gestureCtrl: HandGestureController | null = null;
let brbTimer = 0;
let telemetryTimer = 0;

const CAMERA_PRESETS: Array<{ id: CameraPresetId; label: string }> = [
  { id: "overview", label: "Courtyard Overview" },
  { id: "dais", label: "Seat 7 Dais" },
  { id: "actor", label: "Focus Co-Founder" },
  { id: "breakers", label: "Breaker Busbar" },
  { id: "governance", label: "Governance Ring" },
];

const AI_SEAT_CYCLE: Array<Exclude<SanctuarySeatId, "joshua">> = [
  "muse",
  "claude-opus",
  "gemini",
  "perplexity",
  "grok",
  "codex",
];

const BRAINSTORM_LINES: Array<{ seatId: SanctuarySeatId; text: string }> = [
  {
    seatId: "gemini",
    text: "Pass 1 intake calibrated on gemini-decision-1; zero output tokens spent before routing.",
  },
  {
    seatId: "claude-opus",
    text: "Architecture verified: pure state machines isolated from WebGL and server middlewares.",
  },
  {
    seatId: "perplexity",
    text: "Cross-checked asset manifest: every rigged VRM avatar sits cleanly under the 5 MB ceiling.",
  },
  {
    seatId: "grok",
    text: "Adversarial probe run: Lane B local-only boundary held firm with zero cloud leakage.",
  },
  {
    seatId: "codex",
    text: "MCP keyholder nominal: Blender headless daemon locked to localhost and Poly Haven CC0.",
  },
  {
    seatId: "muse",
    text: "Legacy Guardian holo-shield steady; preserving all 10 original evaluation proof tabs.",
  },
];

let brainstormCursor = 0;

const focusedSeatSpec = computed(
  () => SANCTUARY_SEATS.find((s) => s.id === sanctuaryStore.focusedSeat) ?? SANCTUARY_SEATS[2],
);

const effectiveSolarHour = computed(() =>
  sanctuaryStore.solarHourOverride !== null
    ? sanctuaryStore.solarHourOverride
    : sanctuaryStore.currentSolarHour,
);

const auroraInfo = computed(() => computeMountPlymouthAurora(effectiveSolarHour.value));

const filteredSwarm = computed(() =>
  filterSwarmAgents(swarmQuery.value, swarmDivision.value),
);

const activeProposal = computed(
  () =>
    sanctuaryStore.proposals.find((p) => p.id === sanctuaryStore.activeProposalId) ??
    sanctuaryStore.proposals[0],
);

const activeTally = computed(() => evaluateGovernanceVotes(activeProposal.value.votes));

const trippedCount = computed(
  () => sanctuaryStore.fleetNodes.filter((n) => n.breaker === "TRIPPED").length,
);

const currentBrbLine = computed(
  () => TROLLZ_BRB_LINES[sanctuaryStore.brbLineIndex % TROLLZ_BRB_LINES.length],
);

function selectCamera(preset: CameraPresetId) {
  sanctuaryStore.cameraPreset = preset;
  engine?.setCameraPreset(preset, sanctuaryStore.focusedSeat);
}

function selectSeat(seatId: SanctuarySeatId) {
  sanctuaryStore.focusedSeat = seatId;
  sanctuaryStore.cameraPreset = seatId === "joshua" ? "dais" : "actor";
  engine?.setCameraPreset(sanctuaryStore.cameraPreset, seatId);
}

function toggleElectricianMode() {
  sanctuaryStore.electricianMode = !sanctuaryStore.electricianMode;
  if (sanctuaryStore.electricianMode) {
    activeDock.value = "breakers";
    dockOpen.value = true;
    pushMmoEvent(
      "Electrician Mode",
      "Copper busbar overlay energized · Alienware / T5500 / Studio-4070Ti conduits live",
      "nominal",
    );
  } else {
    pushMmoEvent("Electrician Mode", "Diagnostic busbar overlay stowed", "nominal");
  }
}

function toggleBroadcastMode() {
  sanctuaryStore.broadcastMode = !sanctuaryStore.broadcastMode;
}

function toggleBrbMode() {
  sanctuaryStore.brbMode = !sanctuaryStore.brbMode;
  if (sanctuaryStore.brbMode) {
    cycleBrbLine();
  }
}

async function toggleSpatialAudio() {
  if (!engine) return;
  const next = !sanctuaryStore.audioEnabled;
  const active = await engine.triggerAudioToggle(next);
  sanctuaryStore.audioEnabled = active;
}

function soundSeat7Gong() {
  engine?.playGong();
  fireLoomDispatch({
    seatId: "joshua",
    tone: "escalation",
    anim: "gesturing",
    stageLabel: "Seat 7 Dais",
    summary: "Founder gong sounded · All 6 AI consoles synchronized",
    thought: "Seat 7 Founder attention call acknowledged across the courtyard.",
  });
}

function triggerBrainstormPulse() {
  const line = BRAINSTORM_LINES[brainstormCursor % BRAINSTORM_LINES.length];
  brainstormCursor += 1;
  sanctuaryStore.focusedSeat = line.seatId;
  fireLoomDispatch({
    seatId: line.seatId,
    tone: "nominal",
    anim: "speaking",
    stageLabel: "Broadcast",
    summary: `${line.seatId} broadcast ──► ${line.text.slice(0, 56)}…`,
    thought: line.text,
  });
  if (line.seatId !== "joshua") {
    engine?.triggerLoomPulse(line.seatId, "nominal");
  }
}

function handleSwarmDeploy(agent: SwarmAgentCard) {
  deploySwarmAgent(agent);
  engine?.triggerLoomPulse(agent.seatId, "nominal");
}

function handleGovernanceVote(seatId: SanctuarySeatId, vote: GovernanceVote) {
  castGovernanceVote(activeProposal.value.id, seatId, vote);
  if (seatId === "joshua") {
    engine?.playGong();
  } else {
    const tone = vote === "reject" ? "refusal" : "nominal";
    engine?.triggerLoomPulse(seatId, tone);
  }
}

function handleVariantSelect(variantId: string) {
  const seatId = sanctuaryStore.focusedSeat;
  sanctuaryStore.seatVariants[seatId] = variantId;
  engine?.applyVariant(seatId, variantId);
  const spec = AVATAR_VARIANTS.find((v) => v.id === variantId);
  pushMmoEvent(
    "Avatar Wardrobe",
    `${seatId} switched to ${spec?.label ?? variantId} (clothed preset)`,
    "nominal",
  );
}

function handleAnimSelect(anim: AvatarAnimState) {
  sanctuaryStore.seatAnims[sanctuaryStore.focusedSeat] = anim;
}

async function handleBreakerAction(nodeId: FleetNodeId, action: "trip" | "reset") {
  await toggleFleetBreaker(nodeId, action);
  if (action === "trip" && !sanctuaryStore.electricianMode) {
    sanctuaryStore.electricianMode = true;
  }
}

function setSolarPreset(hour: number | null) {
  sanctuaryStore.solarHourOverride = hour;
  if (hour === null) {
    sanctuaryStore.currentSolarHour = getMountPlymouthHour();
  }
}

function handleGestureEvent(ev: SpatialGestureEvent) {
  if (ev.gesture === "FLICK_ROUTE") {
    const nextSeat = AI_SEAT_CYCLE[brainstormCursor % AI_SEAT_CYCLE.length];
    brainstormCursor += 1;
    sanctuaryStore.focusedSeat = nextSeat;
    fireLoomDispatch({
      seatId: nextSeat,
      tone: "nominal",
      anim: "typing",
      stageLabel: "Spatial Gesture",
      summary: `FLICK_ROUTE (${ev.source}) ──► Dispatched task arc to ${nextSeat}`,
      thought: `Spatial flick received; active compute routed to ${nextSeat}.`,
    });
    engine?.triggerLoomPulse(nextSeat, "nominal");
    sanctuaryStore.gestureStatus = `Gesture FLICK_ROUTE dispatched to ${nextSeat}`;
  } else if (ev.gesture === "GAVEL_SLAM") {
    handleGovernanceVote("joshua", "approve");
    sanctuaryStore.gestureStatus = "Gesture GAVEL_SLAM resolved Seat 7 tie-break (APPROVE)";
  } else if (ev.gesture === "WAVE_SWIPE") {
    const idx = CAMERA_PRESETS.findIndex((p) => p.id === sanctuaryStore.cameraPreset);
    const nextPreset = CAMERA_PRESETS[(idx + 1) % CAMERA_PRESETS.length];
    selectCamera(nextPreset.id);
    sanctuaryStore.gestureStatus = `Gesture WAVE_SWIPE cycled camera to ${nextPreset.label}`;
  }
}

async function toggleGestureWorker() {
  if (!gestureCtrl) return;
  if (sanctuaryStore.gesturesActive) {
    gestureCtrl.stop();
    sanctuaryStore.gesturesActive = false;
    sanctuaryStore.gestureStatus = "Hand-gesture camera stopped · Dock & keyboard triggers active";
    return;
  }
  const res = await gestureCtrl.startCamera();
  sanctuaryStore.gesturesActive = res.ok;
  sanctuaryStore.gestureStatus = res.status;
}

function triggerGestureFallback(kind: SpatialGestureKind) {
  gestureCtrl?.triggerFallback(kind);
}

function onWindowKeydown(e: KeyboardEvent) {
  const target = e.target as HTMLElement | null;
  if (
    target &&
    (target.tagName === "INPUT" ||
      target.tagName === "TEXTAREA" ||
      target.tagName === "SELECT" ||
      target.isContentEditable)
  ) {
    return;
  }
  if (e.metaKey || e.ctrlKey || e.altKey) return;

  const key = e.key.toLowerCase();
  if (key === "e") {
    e.preventDefault();
    toggleElectricianMode();
  } else if (key === "b") {
    e.preventDefault();
    toggleBroadcastMode();
  } else if (key === "h") {
    e.preventDefault();
    dockOpen.value = !dockOpen.value;
  } else if (key === "s") {
    e.preventDefault();
    toggleBrbMode();
  }
}

watch(
  () => appState.motion,
  (motionOn) => {
    engine?.setMotion(motionOn);
  },
);

watch(
  () => sanctuaryStore.loomArcs.length,
  () => {
    const latest = sanctuaryStore.loomArcs[sanctuaryStore.loomArcs.length - 1];
    if (latest) {
      engine?.triggerLoomPulse(latest.targetSeat, latest.tone);
    }
  },
);

onMounted(() => {
  window.addEventListener("keydown", onWindowKeydown);
  gestureCtrl = createHandGestureController(handleGestureEvent);
  refreshFleetTelemetry();

  if (canvasHost.value) {
    engine = mountSanctuaryEngine({
      container: canvasHost.value,
      motion: appState.motion,
      onSelectSeat(seatId) {
        sanctuaryStore.focusedSeat = seatId;
        pushMmoEvent("Seat Focus", `Selected ${seatId} station in 3D Sanctuary`, "nominal");
      },
      onBreakerClick(nodeId) {
        const node = sanctuaryStore.fleetNodes.find((n) => n.id === nodeId);
        if (!node) return;
        const action = node.breaker === "TRIPPED" ? "reset" : "trip";
        void handleBreakerAction(nodeId, action);
      },
      onWebGLContextError(message) {
        webglError.value = message;
      },
    });
  }

  brbTimer = window.setInterval(() => {
    if (sanctuaryStore.brbMode) {
      cycleBrbLine();
    }
    if (sanctuaryStore.solarHourOverride === null) {
      sanctuaryStore.currentSolarHour = getMountPlymouthHour();
    }
  }, 5500);

  telemetryTimer = window.setInterval(() => {
    void refreshFleetTelemetry();
  }, 15000);
});

onBeforeUnmount(() => {
  window.removeEventListener("keydown", onWindowKeydown);
  window.clearInterval(brbTimer);
  window.clearInterval(telemetryTimer);
  gestureCtrl?.dispose();
  gestureCtrl = null;
  engine?.dispose();
  engine = null;
});
</script>

<template>
  <section class="sanctuary-shell" aria-label="3D Command Sanctuary">
    <div
      class="sanctuary-viewport"
      :data-electrician="String(sanctuaryStore.electricianMode)"
      :data-broadcast="String(sanctuaryStore.broadcastMode)"
      :data-brb="String(sanctuaryStore.brbMode)"
    >
      <!-- Isolated WebGL2 mount container (no Vue children inside!) -->
      <div
        ref="canvasHost"
        class="sanctuary-canvas-host"
        data-testid="sanctuary-canvas"
        :data-avatars="sanctuaryStore.sceneStats.avatarsLoaded"
        :data-draw-calls="sanctuaryStore.sceneStats.drawCalls"
        :data-triangles="sanctuaryStore.sceneStats.triangles"
      ></div>

      <!-- WebGL fallback if graphics context is unavailable -->
      <div v-if="webglError" class="sanctuary-fallback" role="alert">
        <h2>WebGL2 Context Unavailable</h2>
        <p>{{ webglError }}</p>
        <p class="hint">
          All governance, 148-agent swarm controls, and Electrician Mode telemetry below remain
          active.
        </p>
      </div>

      <!-- Compact Top-Left Sanctuary Identity & Sky Readout (no backdrop-filter over WebGL) -->
      <div class="hud-topleft">
        <div class="hud-title-row">
          <h1 class="hud-title">3D Command Sanctuary</h1>
        </div>
        <p class="hud-meta">
          <span>{{ auroraInfo.label }}</span>
          <span aria-hidden="true">·</span>
          <span>{{ sanctuaryStore.sceneStats.avatarsLoaded }}/7 Rigged VRM</span>
          <span aria-hidden="true">·</span>
          <span>Focus: {{ focusedSeatSpec.shortName }}</span>
          <template v-if="trippedCount > 0">
            <span aria-hidden="true">·</span>
            <span class="meta-alert">{{ trippedCount }} Breaker Tripped</span>
          </template>
        </p>
      </div>

      <!-- Compact Top-Right Quick Action Bar -->
      <div class="hud-topright" role="toolbar" aria-label="Sanctuary modes">
        <button
          type="button"
          class="hud-btn"
          :class="{ 'is-active': sanctuaryStore.electricianMode }"
          data-testid="btn-electrician"
          @click="toggleElectricianMode"
        >
          Electrician (E)
        </button>
        <button
          type="button"
          class="hud-btn"
          :class="{ 'is-active': sanctuaryStore.broadcastMode }"
          data-testid="btn-broadcast"
          @click="toggleBroadcastMode"
        >
          Broadcast (B)
        </button>
        <button
          type="button"
          class="hud-btn"
          :class="{ 'is-active': sanctuaryStore.brbMode }"
          data-testid="btn-brb"
          @click="toggleBrbMode"
        >
          Trollz BRB (S)
        </button>
        <button
          type="button"
          class="hud-btn"
          :class="{ 'is-active': sanctuaryStore.audioEnabled }"
          data-testid="btn-audio"
          @click="toggleSpatialAudio"
        >
          {{ sanctuaryStore.audioEnabled ? "Audio On" : "Spatial Audio" }}
        </button>
        <button
          type="button"
          class="hud-btn"
          data-testid="btn-toggle-dock"
          @click="dockOpen = !dockOpen"
        >
          {{ dockOpen ? "▾ Hide Dock (H)" : "▴ Show Dock (H)" }}
        </button>
      </div>

      <!-- Floating Translucent Holographic MMO Event Scroll (right side) -->
      <aside class="mmo-scroll" :class="{ 'is-collapsed': !scrollOpen }" aria-label="MMO event scroll">
        <header class="mmo-scroll-head">
          <span class="mmo-scroll-title">Holographic Event Scroll</span>
          <button
            type="button"
            class="hud-btn-sm"
            @click="scrollOpen = !scrollOpen"
          >
            {{ scrollOpen ? "Hide" : "Show" }}
          </button>
        </header>
        <ol v-if="scrollOpen" class="mmo-scroll-list">
          <li
            v-for="ev in sanctuaryStore.mmoScroll.slice(0, 7)"
            :key="ev.id"
            class="mmo-item"
            :data-tone="ev.tone"
          >
            <span class="mmo-stage">[{{ ev.stage }}]</span>
            <span class="mmo-msg">{{ ev.message }}</span>
            <span class="mmo-time">{{ ev.time }}</span>
          </li>
        </ol>
      </aside>

      <!-- Broadcast Mode Live Brainstorm & Thought Stream Overlay (Hotkey B) -->
      <aside
        v-if="sanctuaryStore.broadcastMode"
        class="broadcast-panel"
        data-testid="broadcast-overlay"
        aria-label="Broadcast co-founder stream"
      >
        <header class="broadcast-head">
          <div>
            <strong>Broadcast Mode · Live Co-Founder Stream</strong>
            <span class="hud-sub">6 AI Stations + Seat 7 Founder Feed</span>
          </div>
          <div class="broadcast-actions">
            <button type="button" class="hud-btn-sm" @click="triggerBrainstormPulse">
              Spark Brainstorm
            </button>
            <button type="button" class="hud-btn-sm" @click="toggleBroadcastMode">Close</button>
          </div>
        </header>
        <ul class="broadcast-list">
          <li v-for="item in sanctuaryStore.broadcastThoughts.slice(0, 6)" :key="item.id">
            <div class="broadcast-speaker">
              <span>{{ item.speaker }}</span>
              <span class="mono">{{ item.time }}</span>
            </div>
            <p>{{ item.text }}</p>
          </li>
        </ul>
      </aside>

      <!-- "Trollz BRB / Screen Saver" Comic Overlay (Hotkey S) -->
      <div
        v-if="sanctuaryStore.brbMode"
        class="brb-overlay"
        data-testid="brb-overlay"
        role="dialog"
        aria-label="Trollz BRB Screen Saver"
      >
        <div class="brb-card">
          <span class="brb-kicker">TROLLZ1004 · MISSION CONTROL STANDBY</span>
          <h2 class="brb-headline">BRB — Courtyard On Autopilot</h2>
          <p class="brb-gag" data-testid="brb-gag-line">“{{ currentBrbLine }}”</p>
          <p class="hud-sub">
            All 7 stations locked in safe idle · Press <strong>S</strong> to return to live command.
          </p>
          <div class="brb-actions">
            <button type="button" class="hud-btn" @click="cycleBrbLine">Next Shop Excuse</button>
            <button type="button" class="hud-btn is-active" @click="toggleBrbMode">
              Return to Command
            </button>
          </div>
        </div>
      </div>

      <!-- Unified Collapsible Bottom Control Dock -->
      <section
        v-if="dockOpen"
        class="sanctuary-dock"
        data-testid="sanctuary-dock"
        aria-label="Command Sanctuary Controls"
      >
        <div class="dock-tabs" role="tablist" aria-label="Control dock sections">
          <button
            type="button"
            role="tab"
            class="dock-tab"
            :aria-selected="activeDock === 'cameras'"
            @click="activeDock = 'cameras'"
          >
            Cameras &amp; Gestures
          </button>
          <button
            type="button"
            role="tab"
            class="dock-tab"
            data-testid="dock-tab-swarm"
            :aria-selected="activeDock === 'swarm'"
            @click="activeDock = 'swarm'"
          >
            148 Specialized Agents · Swarm Engine
          </button>
          <button
            type="button"
            role="tab"
            class="dock-tab"
            data-testid="dock-tab-governance"
            :aria-selected="activeDock === 'governance'"
            @click="activeDock = 'governance'"
          >
            7-Seat Governance (4/7)
          </button>
          <button
            type="button"
            role="tab"
            class="dock-tab"
            data-testid="dock-tab-breakers"
            :aria-selected="activeDock === 'breakers'"
            @click="activeDock = 'breakers'"
          >
            Electrician Breakers
          </button>
          <button
            type="button"
            role="tab"
            class="dock-tab"
            data-testid="dock-tab-variants"
            :aria-selected="activeDock === 'variants'"
            @click="activeDock = 'variants'"
          >
            Avatar Variants
          </button>
        </div>

        <!-- Drawer 1: Cameras, 7-Seat Focus, Sky Time, Hand Gestures -->
        <div v-if="activeDock === 'cameras'" class="dock-body dock-grid-3">
          <div class="dock-block">
            <h3>Camera Presets</h3>
            <div class="btn-wrap">
              <button
                v-for="preset in CAMERA_PRESETS"
                :key="preset.id"
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.cameraPreset === preset.id }"
                @click="selectCamera(preset.id)"
              >
                {{ preset.label }}
              </button>
            </div>
            <h3 class="sub-head">Mount Plymouth Aurora Sky</h3>
            <div class="btn-wrap">
              <button
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.solarHourOverride === null }"
                @click="setSolarPreset(null)"
              >
                Live FL Time
              </button>
              <button
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.solarHourOverride === 12 }"
                @click="setSolarPreset(12)"
              >
                Emerald Day
              </button>
              <button
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.solarHourOverride === 18.5 }"
                @click="setSolarPreset(18.5)"
              >
                Twilight Amber
              </button>
              <button
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.solarHourOverride === 23 }"
                @click="setSolarPreset(23)"
              >
                Indigo Night
              </button>
            </div>
          </div>

          <div class="dock-block">
            <h3>7-Seat Cast Focus</h3>
            <div class="btn-wrap">
              <button
                v-for="seat in SANCTUARY_SEATS"
                :key="seat.id"
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.focusedSeat === seat.id }"
                @click="selectSeat(seat.id)"
              >
                #{{ seat.seatNumber }} {{ seat.shortName }}
              </button>
            </div>
            <p class="hud-sub" style="margin-top: 8px">
              {{ focusedSeatSpec.name }} — {{ focusedSeatSpec.role }} ·
              {{ focusedSeatSpec.signatureDetail }}
            </p>
          </div>

          <div class="dock-block">
            <h3>Spatial Hand Gestures &amp; Audio</h3>
            <p class="hud-sub">{{ sanctuaryStore.gestureStatus }}</p>
            <div class="btn-wrap">
              <button
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.gesturesActive }"
                @click="toggleGestureWorker"
              >
                {{ sanctuaryStore.gesturesActive ? "Stop Webcam Worker" : "Start Webcam Worker" }}
              </button>
              <button
                type="button"
                class="hud-btn-sm"
                @click="triggerGestureFallback('FLICK_ROUTE')"
              >
                Flick Route
              </button>
              <button
                type="button"
                class="hud-btn-sm"
                @click="triggerGestureFallback('GAVEL_SLAM')"
              >
                Gavel Slam
              </button>
              <button
                type="button"
                class="hud-btn-sm"
                @click="triggerGestureFallback('WAVE_SWIPE')"
              >
                Swipe Camera
              </button>
              <button type="button" class="hud-btn-sm" @click="soundSeat7Gong">
                Seat 7 Gong
              </button>
            </div>
          </div>
        </div>

        <!-- Drawer 2: 148 Specialized Agents · Swarm Engine -->
        <div v-else-if="activeDock === 'swarm'" class="dock-body" data-testid="swarm-panel">
          <div class="swarm-toolbar">
            <input
              v-model="swarmQuery"
              type="search"
              class="dock-input"
              placeholder="Search 148 specialists (e.g., game-designer, backend-architect, mcp-builder)..."
              aria-label="Search 148 specialized agents"
              data-testid="swarm-search"
            />
            <span class="hud-sub mono" data-testid="swarm-count">
              Showing {{ filteredSwarm.length }} / {{ SWARM_148_AGENTS.length }} specialists ·
              Active: {{ sanctuaryStore.deployedSwarm.length }}
            </span>
          </div>

          <div class="division-row">
            <button
              type="button"
              class="hud-btn-sm"
              :class="{ 'is-active': swarmDivision === 'All' }"
              @click="swarmDivision = 'All'"
            >
              All ({{ SWARM_148_AGENTS.length }})
            </button>
            <button
              v-for="div in SWARM_DIVISIONS"
              :key="div"
              type="button"
              class="hud-btn-sm"
              :class="{ 'is-active': swarmDivision === div }"
              @click="swarmDivision = div"
            >
              {{ div }}
            </button>
          </div>

          <div class="swarm-grid">
            <button
              v-for="agent in filteredSwarm"
              :key="agent.id"
              type="button"
              class="swarm-card"
              :class="{ 'is-deployed': sanctuaryStore.deployedSwarm.includes(agent.id) }"
              :data-agent-id="agent.id"
              @click="handleSwarmDeploy(agent)"
            >
              <div class="swarm-card-top">
                <strong class="mono">{{ agent.id }}</strong>
                <span class="swarm-seat">{{ agent.seatId }}</span>
              </div>
              <span class="swarm-div">{{ agent.division }} · {{ agent.specialty }}</span>
            </button>
          </div>
        </div>

        <!-- Drawer 3: Joshua-Claw 7-Seat Governance Board (4/7 Majority) -->
        <div v-else-if="activeDock === 'governance'" class="dock-body" data-testid="governance-panel">
          <div class="gov-header">
            <div>
              <strong>6 AI (Even) + 1 Human (Odd) = 7 Total · 4/7 Majority Rule</strong>
              <p class="hud-sub">{{ activeProposal.title }} — {{ activeProposal.summary }}</p>
            </div>
            <div class="gov-tally" :data-outcome="activeTally.outcome" data-testid="governance-tally">
              <strong>{{ activeTally.outcome }}</strong>
              <span>{{ activeTally.summary }}</span>
            </div>
          </div>

          <div class="gov-proposals">
            <button
              v-for="prop in sanctuaryStore.proposals"
              :key="prop.id"
              type="button"
              class="hud-btn-sm"
              :class="{ 'is-active': prop.id === sanctuaryStore.activeProposalId }"
              @click="sanctuaryStore.activeProposalId = prop.id"
            >
              {{ prop.title }}
            </button>
          </div>

          <div class="gov-grid">
            <article
              v-for="seat in SANCTUARY_SEATS"
              :key="seat.id"
              class="gov-seat-card"
              :class="{ 'is-dais': seat.kind === 'human' }"
              :data-seat-vote="activeProposal.votes[seat.id]"
            >
              <div class="gov-seat-top">
                <span>#{{ seat.seatNumber }} {{ seat.shortName }}</span>
                <span class="mono">{{ activeProposal.votes[seat.id].toUpperCase() }}</span>
              </div>
              <span class="hud-sub">{{ seat.role }}</span>
              <div class="gov-vote-btns">
                <button
                  type="button"
                  class="vote-btn"
                  :class="{ 'is-approve': activeProposal.votes[seat.id] === 'approve' }"
                  :data-testid="`vote-${seat.id}-approve`"
                  @click="handleGovernanceVote(seat.id, 'approve')"
                >
                  Approve
                </button>
                <button
                  type="button"
                  class="vote-btn"
                  :class="{ 'is-reject': activeProposal.votes[seat.id] === 'reject' }"
                  :data-testid="`vote-${seat.id}-reject`"
                  @click="handleGovernanceVote(seat.id, 'reject')"
                >
                  Reject
                </button>
                <button
                  type="button"
                  class="vote-btn"
                  :class="{ 'is-pending': activeProposal.votes[seat.id] === 'pending' }"
                  @click="handleGovernanceVote(seat.id, 'pending')"
                >
                  Pending
                </button>
              </div>
            </article>
          </div>
        </div>

        <!-- Drawer 4: Electrician Mode Hardware Fleet & Circuit Breakers -->
        <div v-else-if="activeDock === 'breakers'" class="dock-body" data-testid="breakers-panel">
          <div class="breakers-head">
            <div>
              <strong>Hardware Fleet Busbar &amp; Circuit Breakers</strong>
              <p class="hud-sub">
                Synced with local <code>tools/telemetry/house-probe.ps1</code> · Click levers in 3D
                or toggle below.
              </p>
            </div>
            <div class="btn-wrap">
              <button
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.electricianMode }"
                @click="toggleElectricianMode"
              >
                {{ sanctuaryStore.electricianMode ? "3D Busbars: ON" : "Energize 3D Busbars" }}
              </button>
              <button type="button" class="hud-btn-sm" @click="selectCamera('breakers')">
                Focus Breaker Panel
              </button>
              <button type="button" class="hud-btn-sm" @click="refreshFleetTelemetry">
                Refresh Telemetry
              </button>
            </div>
          </div>

          <div class="breaker-grid">
            <article
              v-for="node in sanctuaryStore.fleetNodes"
              :key="node.id"
              class="breaker-card"
              :data-breaker="node.breaker"
              :data-testid="`breaker-card-${node.id}`"
            >
              <div class="breaker-top">
                <strong>{{ node.label }}</strong>
                <span class="mono breaker-state">{{ node.breaker }}</span>
              </div>
              <p class="hud-sub">{{ node.role }}</p>
              <div class="breaker-metrics mono">
                <span>CPU {{ Math.round(node.cpuPct) }}%</span>
                <span>VRAM {{ node.vramUsedGb.toFixed(1) }}/{{ node.vramTotalGb }} GB</span>
                <span>Ping {{ node.breaker === "TRIPPED" ? "TRIP" : `${Math.round(node.latencyMs)}ms` }}</span>
                <span>{{ node.tempC }}°C</span>
              </div>
              <div class="btn-wrap">
                <button
                  type="button"
                  class="hud-btn-sm"
                  :disabled="node.breaker === 'TRIPPED'"
                  :data-testid="`trip-${node.id}`"
                  @click="handleBreakerAction(node.id, 'trip')"
                >
                  Trip Fault
                </button>
                <button
                  type="button"
                  class="hud-btn-sm is-active"
                  :disabled="node.breaker === 'CLOSED'"
                  :data-testid="`reset-${node.id}`"
                  @click="handleBreakerAction(node.id, 'reset')"
                >
                  Reset Breaker
                </button>
              </div>
            </article>
          </div>
        </div>

        <!-- Drawer 5: Interactive Avatar Costume & Variant Carousel -->
        <div v-else class="dock-body" data-testid="variants-panel">
          <div class="breakers-head">
            <div>
              <strong>Avatar Costume &amp; Variant Carousel — {{ focusedSeatSpec.name }}</strong>
              <p class="hud-sub">
                Hot-swap clothed outfits, gear accents, and expression profiles without resetting
                the 3D workspace.
              </p>
            </div>
            <div class="btn-wrap">
              <button
                v-for="seat in SANCTUARY_SEATS"
                :key="seat.id"
                type="button"
                class="hud-btn-sm"
                :class="{ 'is-active': sanctuaryStore.focusedSeat === seat.id }"
                @click="selectSeat(seat.id)"
              >
                #{{ seat.seatNumber }} {{ seat.shortName }}
              </button>
            </div>
          </div>

          <div class="variant-grid">
            <button
              v-for="variant in AVATAR_VARIANTS"
              :key="variant.id"
              type="button"
              class="variant-card"
              :class="{ 'is-active': sanctuaryStore.seatVariants[sanctuaryStore.focusedSeat] === variant.id }"
              :data-testid="`variant-${variant.id}`"
              @click="handleVariantSelect(variant.id)"
            >
              <div class="variant-swatches">
                <span class="swatch" :style="{ background: variant.coatTintHex }"></span>
                <span
                  class="swatch"
                  :style="{ background: variant.accentOverrideHex ?? focusedSeatSpec.accentHex }"
                ></span>
                <strong>{{ variant.label }}</strong>
              </div>
              <span class="hud-sub">{{ variant.outfitNote }}</span>
            </button>
          </div>

          <div class="btn-wrap" style="margin-top: 10px">
            <span class="hud-sub">Test Animation Pose:</span>
            <button
              v-for="anim in (['idle', 'typing', 'speaking', 'gesturing', 'alert'] as AvatarAnimState[])"
              :key="anim"
              type="button"
              class="hud-btn-sm"
              :class="{ 'is-active': sanctuaryStore.seatAnims[sanctuaryStore.focusedSeat] === anim }"
              @click="handleAnimSelect(anim)"
            >
              {{ anim }}
            </button>
          </div>
        </div>
      </section>
    </div>
  </section>
</template>

<style scoped>
.sanctuary-shell {
  width: 100%;
}

.sanctuary-viewport {
  position: relative;
  width: 100%;
  min-height: 76vh;
  height: clamp(600px, 80vh, 880px);
  border-radius: 14px;
  border: 1px solid #2b2d34;
  overflow: hidden;
  background: #06090d;
}

.sanctuary-canvas-host {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
}

.sanctuary-fallback {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 24px;
  text-align: center;
  background: #0b0e14;
  z-index: 6;
}

/* HUD panels strictly avoid backdrop-filter over WebGL for smooth rendering */
.hud-topleft {
  position: absolute;
  top: 14px;
  left: 14px;
  z-index: 5;
  max-width: min(560px, calc(100% - 28px));
  padding: 10px 14px;
  border-radius: 10px;
  background: rgba(10, 12, 16, 0.9);
  border: 1px solid #2b2d34;
  pointer-events: none;
}

.hud-title {
  margin: 0;
  font-family: "Chakra Petch", var(--sans);
  font-size: 1.2rem;
  font-weight: 700;
  letter-spacing: 0.03em;
  color: #f6f7f9;
}

.hud-meta {
  margin: 4px 0 0;
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  font-size: 0.8rem;
  color: #ced2da;
}

.meta-alert {
  color: #ffc44d;
  font-weight: 600;
}

.hud-topright {
  position: absolute;
  top: 14px;
  right: 14px;
  z-index: 5;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 6px;
  max-width: min(600px, calc(100% - 28px));
}

.hud-btn,
.hud-btn-sm {
  white-space: nowrap;
  border-radius: 8px;
  border: 1px solid #353944;
  background: rgba(14, 17, 23, 0.92);
  color: #f6f7f9;
  cursor: pointer;
  font-family: var(--sans);
}

.hud-btn {
  min-height: 36px;
  padding: 6px 12px;
  font-size: 0.82rem;
  font-weight: 600;
}

.hud-btn-sm {
  min-height: 30px;
  padding: 4px 10px;
  font-size: 0.78rem;
}

.hud-btn:hover:not(:disabled),
.hud-btn-sm:hover:not(:disabled) {
  border-color: #7fd4ff;
}

.hud-btn.is-active,
.hud-btn-sm.is-active {
  background: #173242;
  border-color: #7fd4ff;
  color: #ffffff;
}

.hud-btn:disabled,
.hud-btn-sm:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.hud-sub {
  margin: 0;
  font-size: 0.78rem;
  color: #b6bbc5;
}

/* Holographic MMO Event Scroll */
.mmo-scroll {
  position: absolute;
  top: 66px;
  right: 14px;
  z-index: 4;
  width: 320px;
  max-width: calc(100% - 28px);
  border-radius: 10px;
  border: 1px solid #2e4554;
  background: rgba(10, 14, 20, 0.88);
  padding: 8px 10px;
}

.mmo-scroll.is-collapsed {
  width: auto;
}

.mmo-scroll-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.mmo-scroll-title {
  font-family: "Chakra Petch", var(--sans);
  font-size: 0.78rem;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
  color: #7fd4ff;
}

.mmo-scroll-list {
  list-style: none;
  margin: 8px 0 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
  max-height: 185px;
  overflow-y: auto;
}

.mmo-item {
  display: grid;
  grid-template-columns: auto 1fr auto;
  gap: 6px;
  align-items: baseline;
  font-size: 0.74rem;
  line-height: 1.35;
  padding: 4px 6px;
  border-left: 2px solid #7fd4ff;
  background: rgba(18, 22, 30, 0.9);
  border-radius: 4px;
}

.mmo-item[data-tone="escalation"] {
  border-left-color: #ffc44d;
}

.mmo-item[data-tone="refusal"] {
  border-left-color: #ff9a94;
}

.mmo-stage {
  font-family: var(--mono);
  font-weight: 700;
  color: #7fd4ff;
  white-space: nowrap;
}

.mmo-item[data-tone="escalation"] .mmo-stage {
  color: #ffc44d;
}

.mmo-item[data-tone="refusal"] .mmo-stage {
  color: #ff9a94;
}

.mmo-msg {
  color: #e4e8f0;
  overflow-wrap: anywhere;
}

.mmo-time {
  font-family: var(--mono);
  font-size: 0.68rem;
  color: #9ba3b0;
  white-space: nowrap;
}

/* Broadcast Mode Overlay */
.broadcast-panel {
  position: absolute;
  top: 76px;
  left: 14px;
  z-index: 6;
  width: min(440px, calc(100% - 28px));
  border-radius: 10px;
  border: 1px solid #3f6a80;
  background: rgba(10, 13, 19, 0.94);
  padding: 12px 14px;
}

.broadcast-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 10px;
}

.broadcast-head strong {
  display: block;
  font-size: 0.92rem;
  color: #f6f7f9;
}

.broadcast-actions {
  display: flex;
  gap: 6px;
}

.broadcast-list {
  list-style: none;
  margin: 0;
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  max-height: 220px;
  overflow-y: auto;
}

.broadcast-list li {
  margin: 0;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #282c36;
  background: #12151c;
}

.broadcast-list p {
  margin: 4px 0 0;
  font-size: 0.82rem;
  color: #e4e8f0;
}

.broadcast-speaker {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.76rem;
  font-weight: 700;
  color: #7fd4ff;
}

/* Trollz BRB Screen Saver Overlay */
.brb-overlay {
  position: absolute;
  inset: 0;
  z-index: 8;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 20px;
  background: rgba(7, 9, 13, 0.86);
}

.brb-card {
  max-width: 520px;
  width: 100%;
  border-radius: 14px;
  border: 2px solid #ffc44d;
  background: #11141b;
  padding: 24px;
  text-align: center;
}

.brb-kicker {
  font-family: var(--mono);
  font-size: 0.76rem;
  letter-spacing: 0.12em;
  color: #ffc44d;
}

.brb-headline {
  margin: 8px 0 10px;
  font-family: "Chakra Petch", var(--sans);
  font-size: 1.55rem;
  color: #f6f7f9;
}

.brb-gag {
  margin: 0 0 12px;
  font-size: 1.15rem;
  font-weight: 600;
  color: #7fd4ff;
}

.brb-actions {
  margin-top: 16px;
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
}

/* Unified Collapsible Bottom Control Dock */
.sanctuary-dock {
  position: absolute;
  left: 14px;
  right: 14px;
  bottom: 14px;
  z-index: 5;
  border-radius: 12px;
  border: 1px solid #2b2d34;
  background: rgba(11, 13, 18, 0.94);
  display: flex;
  flex-direction: column;
  max-height: 44%;
}

.dock-tabs {
  display: flex;
  gap: 4px;
  overflow-x: auto;
  padding: 8px 10px 0;
  border-bottom: 1px solid #252831;
}

.dock-tab {
  white-space: nowrap;
  border: 1px solid transparent;
  border-bottom: none;
  border-radius: 8px 8px 0 0;
  background: transparent;
  color: #b6bbc5;
  padding: 7px 12px;
  font-size: 0.8rem;
  font-weight: 600;
  cursor: pointer;
}

.dock-tab[aria-selected="true"] {
  background: #171c26;
  border-color: #32495a;
  color: #f6f7f9;
}

.dock-body {
  padding: 12px;
  overflow-y: auto;
}

.dock-grid-3 {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 12px;
}

.dock-block h3 {
  margin: 0 0 8px;
  font-size: 0.84rem;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: #ced2da;
}

.sub-head {
  margin-top: 10px !important;
}

.btn-wrap {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  align-items: center;
}

/* Swarm 148 Matrix */
.swarm-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  margin-bottom: 8px;
}

.dock-input {
  flex: 1 1 280px;
  min-height: 36px;
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid #353944;
  background: #0d1016;
  color: #f6f7f9;
  font: inherit;
  font-size: 0.86rem;
}

.division-row {
  display: flex;
  gap: 6px;
  overflow-x: auto;
  padding-bottom: 8px;
}

.swarm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(205px, 1fr));
  gap: 8px;
  max-height: 165px;
  overflow-y: auto;
}

.swarm-card {
  text-align: left;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #2b2e38;
  background: #131720;
  color: #f6f7f9;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.swarm-card:hover {
  border-color: #7fd4ff;
}

.swarm-card.is-deployed {
  border-color: #5ce6a0;
  background: #11241c;
}

.swarm-card-top {
  display: flex;
  justify-content: space-between;
  gap: 6px;
  font-size: 0.78rem;
}

.swarm-seat {
  color: #7fd4ff;
  font-size: 0.72rem;
  white-space: nowrap;
}

.swarm-div {
  font-size: 0.72rem;
  color: #b6bbc5;
}

/* 7-Seat Governance */
.gov-header {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 8px;
}

.gov-tally {
  padding: 6px 12px;
  border-radius: 8px;
  border: 1px solid #3f6a80;
  background: #14222c;
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 0.78rem;
}

.gov-tally[data-outcome="APPROVED"] {
  border-color: #5ce6a0;
  background: #11251d;
  color: #5ce6a0;
}

.gov-tally[data-outcome="REJECTED"] {
  border-color: #ff9a94;
  background: #2b1514;
  color: #ff9a94;
}

.gov-tally[data-outcome="AWAITING_SEAT_7"] {
  border-color: #ffc44d;
  background: #292111;
  color: #ffc44d;
}

.gov-proposals {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 8px;
}

.gov-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(170px, 1fr));
  gap: 8px;
}

.gov-seat-card {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid #2b2e38;
  background: #131720;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.gov-seat-card.is-dais {
  border-color: #ffc44d;
  background: #1b1812;
}

.gov-seat-top {
  display: flex;
  justify-content: space-between;
  font-size: 0.78rem;
  font-weight: 700;
}

.gov-vote-btns {
  display: flex;
  gap: 4px;
}

.vote-btn {
  flex: 1;
  padding: 4px 6px;
  border-radius: 6px;
  border: 1px solid #323642;
  background: #0d1016;
  color: #ced2da;
  font-size: 0.72rem;
  cursor: pointer;
}

.vote-btn.is-approve {
  border-color: #5ce6a0;
  background: #132c20;
  color: #5ce6a0;
  font-weight: 700;
}

.vote-btn.is-reject {
  border-color: #ff9a94;
  background: #2e1615;
  color: #ff9a94;
  font-weight: 700;
}

.vote-btn.is-pending {
  border-color: #ffc44d;
  background: #292111;
  color: #ffc44d;
}

/* Electrician Breakers */
.breakers-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 10px;
}

.breaker-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(260px, 1fr));
  gap: 10px;
}

.breaker-card {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #2d3842;
  background: #12161f;
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.breaker-card[data-breaker="TRIPPED"] {
  border-color: #ffc44d;
  background: #241b0f;
}

.breaker-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  font-size: 0.86rem;
}

.breaker-state {
  color: #5ce6a0;
  font-weight: 700;
}

.breaker-card[data-breaker="TRIPPED"] .breaker-state {
  color: #ffc44d;
}

.breaker-metrics {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  font-size: 0.76rem;
  color: #ced2da;
}

/* Avatar Variants */
.variant-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
  gap: 8px;
}

.variant-card {
  text-align: left;
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid #2b2e38;
  background: #131720;
  color: #f6f7f9;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.variant-card.is-active {
  border-color: #7fd4ff;
  background: #142633;
}

.variant-swatches {
  display: flex;
  align-items: center;
  gap: 6px;
  font-size: 0.82rem;
}

.swatch {
  width: 12px;
  height: 12px;
  border-radius: 3px;
  border: 1px solid rgba(255, 255, 255, 0.25);
  flex-shrink: 0;
}

@media (max-width: 900px) {
  .dock-grid-3 {
    grid-template-columns: 1fr;
  }
  .mmo-scroll {
    display: none;
  }
}

@media (max-width: 640px) {
  .sanctuary-viewport {
    height: auto;
    min-height: 620px;
  }
  .sanctuary-canvas-host {
    position: relative;
    height: 360px;
  }
  .hud-topleft,
  .hud-topright,
  .sanctuary-dock {
    position: static;
    max-width: none;
    border-radius: 0;
    border-left: none;
    border-right: none;
  }
  .sanctuary-dock {
    max-height: none;
  }
}
</style>
