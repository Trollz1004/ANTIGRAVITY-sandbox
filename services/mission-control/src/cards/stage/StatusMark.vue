<script setup lang="ts">
import type { StatusShape } from "./rules.ts";

withDefaults(
  defineProps<{
    shape: StatusShape | "hollow" | "arrow";
    color?: string;
    size?: number;
  }>(),
  { color: "#FBF6EA", size: 22 },
);
</script>

<template>
  <svg
    class="status-mark"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    aria-hidden="true"
    focusable="false"
    :style="{ color }"
  >
    <template v-if="shape === 'dot'">
      <circle cx="12" cy="12" r="5.5" fill="currentColor" />
    </template>
    <template v-else-if="shape === 'arc'">
      <circle cx="12" cy="12" r="8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-dasharray="34 18" />
      <circle cx="12" cy="12" r="2.4" fill="currentColor" />
    </template>
    <template v-else-if="shape === 'diamond'">
      <path d="M12 2.6 21.4 12 12 21.4 2.6 12Z" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" />
      <path d="M12 8.4 15.6 12 12 15.6 8.4 12Z" fill="currentColor" />
    </template>
    <template v-else-if="shape === 'check'">
      <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.6" />
      <path d="m7.8 12.4 2.9 2.9 5.6-6.2" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
    </template>
    <template v-else-if="shape === 'cross'">
      <circle cx="12" cy="12" r="8.6" fill="none" stroke="currentColor" stroke-width="2.6" />
      <path d="m8.6 8.6 6.8 6.8m0-6.8-6.8 6.8" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" />
    </template>
    <template v-else-if="shape === 'hollow'">
      <circle cx="12" cy="12" r="7.4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-dasharray="2.4 3.2" stroke-linecap="round" />
    </template>
    <template v-else>
      <rect x="4" y="4" width="16" height="16" rx="4.5" fill="none" stroke="currentColor" stroke-width="2.4" />
      <path d="M9.4 14.6 14.6 9.4m-4 0h4v4" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" />
    </template>
  </svg>
</template>

<style scoped>
.status-mark {
  display: inline-block;
  flex: none;
  vertical-align: middle;
}
</style>
