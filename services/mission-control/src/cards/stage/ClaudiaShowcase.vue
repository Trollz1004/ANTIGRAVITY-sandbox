<script setup lang="ts">
/**
 * Proof pages for the shapes, faces, eyes, A/B job cards and every job state.
 * Reachable with ?show=mouths|faces|eyes|cards|states (plus &look= for one look).
 */
import { computed } from "vue";
import LookRow from "./LookRow.vue";
import JobCard from "./JobCard.vue";
import WireRow from "./WireRow.vue";
import SeaBackdrop from "./SeaBackdrop.vue";
import { LOOK_IDS, LOOK_LABELS, type LookId } from "./looks/params.ts";
import { practiceJobs } from "./practice.ts";

const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
const show = params.get("show") ?? "mouths";
const lookParam = params.get("look");
const look = (LOOK_IDS as readonly string[]).includes(lookParam ?? "") ? (lookParam as LookId) : null;

const titles: Record<string, string> = {
  mouths: "Mouth shapes on every look",
  faces: "Eight faces on realistic and fire",
  eyes: "Eyes open and eyes shut",
  cards: "Job card A and B, side by side",
  states: "Every job state",
};
const title = computed(() => titles[show] ?? "Showcase");

const cardJob = practiceJobs("default")[0];
const stateJobs = practiceJobs("states");
</script>

<template>
  <div class="showcase">
    <SeaBackdrop mood="blue" :motion="false" />
    <div class="showcase-inner">
      <header class="showcase-head">
        <a class="showcase-back" href="/">&larr; Back to Mission OS</a>
        <h1>{{ title }}</h1>
        <p v-if="show === 'mouths' && look" class="showcase-sub">Look: {{ LOOK_LABELS[look] }}</p>
      </header>

      <template v-if="show === 'mouths'">
        <LookRow v-if="look" :look="look" mode="mouths" />
        <template v-else>
          <LookRow v-for="id in LOOK_IDS" :key="id" :look="id" mode="mouths" />
        </template>
      </template>

      <template v-else-if="show === 'faces'">
        <LookRow v-if="look === 'realistic' || look === 'fire'" :look="look" mode="faces" />
        <template v-else>
          <LookRow look="realistic" mode="faces" />
          <LookRow look="fire" mode="faces" />
        </template>
      </template>

      <template v-else-if="show === 'eyes'">
        <LookRow look="realistic" mode="eyes" />
      </template>

      <template v-else-if="show === 'cards'">
        <div class="showcase-cards">
          <div class="showcase-cardcol">
            <h2>A — picture on top</h2>
            <JobCard :job="cardJob" variant="a" picked />
          </div>
          <div class="showcase-cardcol">
            <h2>B — picture on the side</h2>
            <JobCard :job="cardJob" variant="b" picked />
          </div>
        </div>
        <p class="showcase-note">Switch with <code>?card=a</code> or <code>?card=b</code>. Only the job card changes.</p>
      </template>

      <template v-else-if="show === 'states'">
        <div class="showcase-states">
          <div v-for="job in stateJobs" :key="job.id" class="showcase-state">
            <h2>{{ job.title }}</h2>
            <JobCard :job="job" variant="a" :picked="job.status === 'needs-ok'" />
            <WireRow :job="job" />
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.showcase {
  position: relative;
  min-height: 100vh;
  color: #fbf6ea;
  isolation: isolate;
}
.showcase-inner {
  position: relative;
  z-index: 1;
  max-width: 1560px;
  margin: 0 auto;
  padding: 22px 22px 60px;
  display: flex;
  flex-direction: column;
  gap: 22px;
}
.showcase-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.showcase-back {
  align-self: flex-start;
  min-height: 48px;
  display: inline-flex;
  align-items: center;
  padding: 8px 18px;
  border-radius: 999px;
  background: #0a0e22;
  color: #fbf6ea;
  border: 2px solid rgba(251, 246, 234, 0.3);
  font-size: 20px;
  font-weight: 700;
  text-decoration: none;
}
.showcase-back:hover {
  border-color: #f8bcc6;
}
.showcase h1 {
  margin: 0;
  font-size: clamp(28px, 3.4vw, 42px);
  color: #fbf6ea;
}
.showcase-sub,
.showcase-note {
  margin: 0;
  font-size: 20px;
  color: #d9def5;
}
.showcase-note code {
  color: #f8bcc6;
  font-weight: 700;
}
.showcase-cards {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 26px;
  align-items: start;
}
.showcase-cardcol {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 16px;
  border-radius: 22px;
  background: rgba(10, 14, 34, 0.86);
  border: 2px solid rgba(251, 246, 234, 0.2);
}
.showcase-cardcol h2,
.showcase-state h2 {
  margin: 0;
  font-size: 22px;
  color: #f8bcc6;
}
.showcase-states {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(660px, 1fr));
  gap: 22px;
}
.showcase-state {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 16px;
  border-radius: 22px;
  background: rgba(10, 14, 34, 0.88);
  border: 2px solid rgba(251, 246, 234, 0.2);
}
@media (max-width: 900px) {
  .showcase-cards {
    grid-template-columns: 1fr;
  }
  .showcase-states {
    grid-template-columns: 1fr;
  }
}
</style>
