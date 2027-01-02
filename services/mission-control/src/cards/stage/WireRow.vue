<script setup lang="ts">
import { computed } from "vue";
import type { JobEvent } from "./types.ts";
import { wireBoxes, type Tone, type WireBox } from "./rules.ts";
import StatusMark from "./StatusMark.vue";

const props = defineProps<{
  job: JobEvent | null;
}>();

const boxes = computed<WireBox[]>(() => wireBoxes(props.job));

const TONE_COLOR: Record<Tone, string> = {
  done: "#63CDC4",
  active: "#F6C453",
  failed: "#FF8B78",
  idle: "#8E97C4",
};

const TONE_WORD: Record<Tone, string> = {
  done: "finished",
  active: "working here",
  failed: "stopped here",
  idle: "not started",
};
</script>

<template>
  <div class="wire" role="list" aria-label="Wiring from your ask to your yes">
    <div
      v-for="(box, index) in boxes"
      :key="box.key"
      class="wire-item"
      role="listitem"
      :style="{ '--c': TONE_COLOR[box.tone] }"
      :class="[`tone-${box.tone}`, { 'has-prev': index > 0 }]"
    >
      <span class="wire-line" aria-hidden="true"></span>
      <div class="wire-box">
        <span class="wire-icon" aria-hidden="true">
          <!-- our own drawn icons, one per step -->
          <svg v-if="box.key === 'asked'" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M6 7h20v13H14l-6 5v-5H6z" />
            <path d="M11 12h10M11 16h6" />
          </svg>
          <svg v-else-if="box.key === 'plan'" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M9 9h14M9 16h14M9 23h9" />
            <circle cx="5" cy="9" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="5" cy="16" r="1.6" fill="currentColor" stroke="none" />
            <circle cx="5" cy="23" r="1.6" fill="currentColor" stroke="none" />
          </svg>
          <svg v-else-if="box.key === 'make'" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M19 5l8 8-3 3-8-8z" />
            <path d="M16 11L6 21l5 5 10-10" />
          </svg>
          <svg v-else-if="box.key === 'check'" viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="14" cy="14" r="8" />
            <path d="M20 20l7 7M10.5 14.5l2.5 2.5 4-5" />
          </svg>
          <svg v-else viewBox="0 0 32 32" width="32" height="32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">
            <path d="M7 17l6 6L26 9" />
            <circle cx="16" cy="16" r="13" />
          </svg>
        </span>
        <strong class="wire-label">{{ box.label }}</strong>
        <span class="wire-state">
          <StatusMark
            v-if="box.tone === 'failed'"
            shape="cross"
            :color="TONE_COLOR.failed"
            :size="20"
          />
          <StatusMark
            v-else-if="box.tone === 'done'"
            shape="check"
            :color="TONE_COLOR.done"
            :size="20"
          />
          <StatusMark
            v-else-if="box.tone === 'active'"
            shape="arc"
            :color="TONE_COLOR.active"
            :size="20"
          />
          <StatusMark v-else shape="dot" :color="TONE_COLOR.idle" :size="20" />
        </span>
      </div>
      <span v-if="box.tone === 'failed'" class="wire-note">{{ box.note }}</span>
      <span v-else class="wire-note is-quiet">{{ TONE_WORD[box.tone] }}</span>
    </div>
  </div>
</template>

<style scoped>
.wire {
  display: flex;
  flex-wrap: nowrap;
  gap: 0;
  overflow-x: auto;
  padding: 6px 2px 10px;
}
.wire-item {
  position: relative;
  flex: 1 1 0;
  min-width: 132px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 6px 6px 0;
}
.wire-line {
  position: absolute;
  top: 44px;
  left: -50%;
  width: 100%;
  height: 4px;
  background: linear-gradient(90deg, rgba(142, 151, 196, 0.5), var(--c));
  border-radius: 2px;
  z-index: 0;
}
.wire-item:first-child .wire-line {
  display: none;
}
.wire-box {
  position: relative;
  z-index: 1;
  width: 100%;
  min-height: 112px;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 10px 8px;
  border-radius: 16px;
  background: #0a0e22;
  border: 3px solid var(--c);
  box-shadow: 0 0 0 1px rgba(10, 14, 34, 0.9);
}
.tone-done .wire-box {
  background: #0d2028;
}
.tone-active .wire-box {
  background: #24204a;
  box-shadow: 0 0 22px rgba(246, 196, 83, 0.35);
}
.tone-failed .wire-box {
  background: #2a1620;
  box-shadow: 0 0 22px rgba(255, 139, 120, 0.4);
}
.tone-idle .wire-box {
  border-style: dashed;
  background: #0c1128;
}
.wire-icon {
  color: var(--c);
  display: inline-flex;
}
.tone-idle .wire-icon {
  opacity: 0.75;
}
.wire-label {
  font-size: 20px;
  line-height: 1.12;
  color: #fbf6ea;
  text-align: center;
  font-weight: 800;
}
.wire-state {
  display: inline-flex;
  align-items: center;
}
.wire-note {
  font-size: 20px;
  font-weight: 800;
  color: #ffb4a8;
  text-align: center;
  line-height: 1.15;
  min-height: 1.2em;
}
.wire-note.is-quiet {
  color: #c9cfea;
  font-weight: 600;
  font-size: 18px;
}
@media (max-width: 760px) {
  .wire-item {
    min-width: 112px;
  }
  .wire-box {
    min-height: 100px;
  }
  .wire-label {
    font-size: 18px;
  }
  .wire-note {
    font-size: 18px;
  }
}
</style>
