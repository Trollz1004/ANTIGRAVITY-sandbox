<script setup lang="ts">
/**
 * The job card, built two ways for the A/B test. ?card=a (default) stacks the
 * picture above the words; ?card=b puts the picture on the left and the words
 * on the right. Nothing else on the page changes with the variant.
 */
import { computed } from "vue";
import type { JobEvent } from "./types.ts";
import { clampProgress, statusView, type CardVariant } from "./rules.ts";
import StatusMark from "./StatusMark.vue";

const props = withDefaults(
  defineProps<{
    job: JobEvent;
    variant?: CardVariant;
    picked?: boolean;
    showActions?: boolean;
    headingLevel?: 2 | 3;
  }>(),
  { variant: "a", picked: false, showActions: true, headingLevel: 3 },
);

const emit = defineEmits<{
  select: [id: string];
  keep: [id: string];
  change: [id: string];
}>();

const view = computed(() => statusView(props.job.status));
const progress = computed(() => clampProgress(props.job.progress));
const isFinished = computed(() => props.job.status === "needs-ok" || props.job.status === "kept");
const hasPicture = computed(() => isFinished.value && Boolean(props.job.result) && /^(\/|https?:|data:image)/.test(props.job.result ?? ""));
const showProgress = computed(
  () => props.job.status === "working" || props.job.status === "needs-ok" || props.job.status === "kept" || props.job.status === "failed" || props.job.status === "stopped",
);
const pictureAlt = computed(() => `Finished picture for ${props.job.title}`);
</script>

<template>
  <article
    class="jobcard"
    :class="[`variant-${variant}`, `tone-${view.tone}`, { 'is-picked': picked }]"
    :style="{ '--c': view.color }"
    :data-variant="variant"
    :data-job="job.id"
    @click="emit('select', job.id)"
  >
    <div v-if="showActions && isFinished" class="jobcard-picture" :class="{ 'is-empty': !hasPicture }">
      <img v-if="hasPicture" :src="job.result ?? ''" :alt="pictureAlt" draggable="false" />
      <div v-else class="jobcard-nopicture">
        <StatusMark :shape="view.shape" :color="view.color" :size="30" />
        <span>{{ view.word }}</span>
      </div>
      <span class="jobcard-flag">
        <StatusMark :shape="view.shape" :color="view.color" :size="18" />
        {{ view.word }}
      </span>
    </div>

    <div v-if="!showActions" class="jobcard-mark" :class="{ 'is-picture': hasPicture }">
      <img v-if="hasPicture" :src="job.result ?? ''" :alt="pictureAlt" draggable="false" />
      <span class="jobcard-flag is-static">
        <StatusMark :shape="view.shape" :color="view.color" :size="18" />
        {{ view.word }}
      </span>
    </div>

    <div class="jobcard-body">
      <component :is="`h${headingLevel}`" class="jobcard-title">
        <button type="button" class="jobcard-pick" :aria-pressed="picked" @click.stop="emit('select', job.id)">
          {{ job.title }}
        </button>
      </component>
      <p class="jobcard-state">
        <StatusMark :shape="view.shape" :color="view.color" :size="20" />
        <strong>{{ view.word }}</strong>
        <span v-if="picked" class="jobcard-onwire">On the wire</span>
      </p>
      <p v-if="job.message" class="jobcard-msg">{{ job.message }}</p>
      <p v-if="job.proof" class="jobcard-proof"><b>Checked:</b> {{ job.proof }}</p>
      <p v-if="job.error" class="jobcard-err"><b>Error:</b> {{ job.error }}</p>
      <div v-if="showProgress" class="jobcard-progress">
        <div
          class="jobcard-bar"
          role="progressbar"
          :aria-label="`${job.title} progress`"
          aria-valuemin="0"
          aria-valuemax="100"
          :aria-valuenow="Math.round(progress * 100)"
        >
          <span :style="{ width: `${progress * 100}%` }"></span>
        </div>
        <span class="jobcard-pct">{{ Math.round(progress * 100) }}%</span>
      </div>
      <div v-if="showActions && job.status === 'needs-ok'" class="jobcard-actions">
        <button type="button" class="btn-teal" @click.stop="emit('keep', job.id)">Keep it</button>
        <button type="button" class="btn-soft" @click.stop="emit('change', job.id)">Change it</button>
      </div>
    </div>
  </article>
</template>

<style scoped>
.jobcard {
  position: relative;
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.24);
  overflow: hidden;
  cursor: pointer;
  color: #fbf6ea;
  transition: border-color 160ms ease, box-shadow 160ms ease;
  min-width: 0;
}
.jobcard:hover {
  border-color: var(--c);
}
.jobcard.is-picked {
  border-color: #fbf6ea;
  box-shadow: 0 0 0 3px rgba(251, 246, 234, 0.22), 0 0 26px color-mix(in srgb, var(--c) 42%, transparent);
}
.jobcard-picture {
  position: relative;
  aspect-ratio: 16 / 10;
  background: #141a4a;
  overflow: hidden;
}
.jobcard-picture img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.jobcard-nopicture {
  position: absolute;
  inset: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  color: var(--c);
  font-weight: 800;
  font-size: 20px;
}
.jobcard-flag {
  position: absolute;
  left: 12px;
  top: 12px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: rgba(10, 14, 34, 0.92);
  border: 2px solid var(--c);
  color: var(--c);
  font-size: 18px;
  font-weight: 800;
  line-height: 1.2;
}
.jobcard-flag.is-static {
  position: static;
}
.jobcard-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px 16px;
  min-width: 0;
  flex: 1 1 auto;
}
.jobcard-title {
  margin: 0;
  font-size: 24px;
  line-height: 1.2;
  color: #fbf6ea;
}
.jobcard-pick {
  display: inline;
  padding: 0;
  margin: 0;
  border: 0;
  background: none;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
  text-decoration: underline;
  text-decoration-color: rgba(251, 246, 234, 0.35);
  text-underline-offset: 4px;
  min-height: 32px;
}
.jobcard-pick:hover {
  text-decoration-color: #f8bcc6;
}
.jobcard-pick:focus-visible {
  outline: 3px solid #f8bcc6;
  outline-offset: 3px;
  border-radius: 6px;
}
.jobcard-state {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 0;
  color: var(--c);
  font-size: 20px;
}
.jobcard-onwire {
  padding: 2px 10px;
  border-radius: 999px;
  background: #fbf6ea;
  color: #171a55;
  font-size: 16px;
  font-weight: 800;
  letter-spacing: 0.01em;
}
.jobcard-msg,
.jobcard-proof,
.jobcard-err {
  margin: 0;
  font-size: 20px;
  line-height: 1.35;
  color: #e3e7f7;
}
.jobcard-proof b,
.jobcard-err b {
  color: #fbf6ea;
}
.jobcard-err {
  color: #ffb4a8;
}
.jobcard-progress {
  display: flex;
  align-items: center;
  gap: 10px;
}
.jobcard-bar {
  flex: 1 1 auto;
  height: 16px;
  border-radius: 999px;
  background: #1a1e5c;
  border: 1px solid rgba(251, 246, 234, 0.24);
  overflow: hidden;
}
.jobcard-bar span {
  display: block;
  height: 100%;
  border-radius: 999px;
  background: var(--c);
}
.jobcard-pct {
  font-size: 20px;
  font-weight: 800;
  color: #fbf6ea;
  min-width: 58px;
  text-align: right;
}
.jobcard-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 4px;
}
.btn-teal,
.btn-soft {
  min-height: 48px;
  padding: 8px 20px;
  border-radius: 999px;
  font-size: 20px;
  font-weight: 800;
  cursor: pointer;
}
.btn-teal {
  background: #63cdc4;
  color: #171a55;
  border: 2px solid #63cdc4;
}
.btn-teal:hover {
  background: #8bded6;
}
.btn-soft {
  background: #1a1e5c;
  color: #fbf6ea;
  border: 2px solid rgba(251, 246, 234, 0.32);
}
.btn-soft:hover {
  border-color: #fbf6ea;
}

/* ----- variant A: picture on top, words underneath ----- */
.variant-a .jobcard-progress {
  margin-top: 2px;
}

/* ----- variant B: picture on the left, words on the right ----- */
.variant-b {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 36%;
  border-radius: 16px;
  background: linear-gradient(180deg, #10163a, #0a0e22);
  border-left: 8px solid var(--c);
}
.variant-b .jobcard-picture {
  position: relative;
  aspect-ratio: auto;
  min-height: 280px;
  border-left: 2px solid rgba(251, 246, 234, 0.16);
  order: 2;
}
.variant-b .jobcard-picture img {
  position: absolute;
  inset: 0;
  height: 100%;
}
.variant-b .jobcard-body {
  order: 1;
  padding: 16px 18px;
  justify-content: center;
}
.variant-b .jobcard-flag {
  left: auto;
  right: 10px;
  top: 10px;
  font-size: 16px;
  padding: 2px 10px;
}
.variant-b .jobcard-title {
  font-size: 26px;
}
.variant-b .jobcard-actions {
  margin-top: 6px;
}
.variant-b .jobcard-actions .btn-teal {
  order: 2;
}
.variant-b .jobcard-actions .btn-soft {
  order: 1;
}
@media (max-width: 760px) {
  .jobcard-title {
    font-size: 22px;
  }
  .variant-b {
    display: flex;
    flex-direction: column;
    border-left-width: 2px;
    border-top: 8px solid var(--c);
  }
  .variant-b .jobcard-picture {
    flex: none;
    min-height: 0;
    width: 100%;
    aspect-ratio: 16 / 9;
    order: 1;
    border-left: 0;
    border-bottom: 2px solid rgba(251, 246, 234, 0.16);
  }
  .variant-b .jobcard-picture img {
    position: static;
    height: 100%;
  }
  .variant-b .jobcard-body {
    order: 2;
  }
}
@media (prefers-reduced-motion: reduce) {
  .jobcard {
    transition: none;
  }
}
</style>
