<script setup lang="ts">
/**
 * Approve card shell. Title "Approve this prompt?", the user's exact words on
 * the left (unchanged) and the structured prompt lines on the right, plus
 * Approve, Change and Cancel. The ticket copy buttons are admin-only and come
 * from one config flag (SHOW_ADMIN_VIEWS).
 */
import { computed } from "vue";
import type { DraftEvent } from "./types.ts";
import { copyBlocked, draftLines, ticketCopy } from "./rules.ts";
import StatusMark from "./StatusMark.vue";

const props = withDefaults(
  defineProps<{
    draft: DraftEvent;
    admin?: boolean;
    copyNote?: string;
  }>(),
  { admin: false, copyNote: "" },
);

const emit = defineEmits<{
  approve: [];
  change: [];
  cancel: [];
  copy: [text: string];
}>();

const lines = computed(() => draftLines(props.draft));
const blocked = computed(() => copyBlocked(props.draft));
const leftCopy = computed(() => ticketCopy(props.draft, "left"));
const rightCopy = computed(() => ticketCopy(props.draft, "right"));

function copy(side: "left" | "right"): void {
  if (!props.admin) return;
  const text = side === "left" ? leftCopy.value : rightCopy.value;
  if (!text) return;
  emit("copy", text);
}
</script>

<template>
  <article class="approve" aria-labelledby="approve-title">
    <header class="approve-head">
      <span class="approve-kicker">
        <StatusMark shape="diamond" color="#F6C453" :size="24" />
        Needs your yes
      </span>
      <h2 id="approve-title">Approve this prompt?</h2>
      <p class="approve-lead">Check that her reading matches what you meant. Nothing starts until you pick.</p>
    </header>

    <div class="approve-grid">
      <section class="approve-col" aria-labelledby="approve-words-title">
        <h3 id="approve-words-title">Your exact words</h3>
        <blockquote class="approve-words">
          <p>{{ draft.exactWords }}</p>
        </blockquote>
        <p class="approve-note">Kept exactly as you wrote it. This side never changes.</p>
      </section>

      <section class="approve-col" aria-labelledby="approve-lines-title">
        <h3 id="approve-lines-title">What she will do</h3>
        <dl class="approve-lines">
          <div v-for="line in lines" :key="line.label" class="approve-line">
            <dt>{{ line.label }}</dt>
            <dd>{{ line.text }}</dd>
          </div>
        </dl>
      </section>
    </div>

    <p v-if="draft.question" class="approve-question">
      <StatusMark shape="diamond" color="#F6C453" :size="20" />
      <span><b>One question:</b> {{ draft.question }}</span>
    </p>

    <div v-if="blocked" class="approve-blocked" role="alert">
      <StatusMark shape="cross" color="#FF8B78" :size="22" />
      <div>
        <b>Hold on. Copy is off until these words are changed:</b>
        <span class="approve-blocked-words">{{ draft.blockedWords.join(", ") }}</span>
      </div>
    </div>

    <div v-if="admin && draft.tickets" class="approve-copy">
      <h3>Ticket copy</h3>
      <div class="approve-copy-row">
        <button type="button" class="btn-soft" :disabled="!leftCopy" @click="copy('left')">
          Copy left-hand ticket
        </button>
        <button type="button" class="btn-soft" :disabled="!rightCopy" @click="copy('right')">
          Copy right-hand ticket
        </button>
        <span class="approve-copy-note" role="status">{{ copyNote }}</span>
      </div>
      <p v-if="blocked" class="approve-note">Both buttons stay off while a flagged word is in the prompt.</p>
    </div>

    <div class="approve-actions">
      <button type="button" class="btn-pink" @click="emit('approve')">Approve</button>
      <button type="button" class="btn-soft" @click="emit('change')">Change</button>
      <button type="button" class="btn-soft" @click="emit('cancel')">Cancel</button>
    </div>
  </article>
</template>

<style scoped>
.approve {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 18px 20px 20px;
  border-radius: 24px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.26);
  box-shadow: 0 22px 50px rgba(3, 6, 20, 0.45);
  color: #fbf6ea;
}
.approve-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.approve-kicker {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: #f6c453;
  font-weight: 800;
  font-size: 20px;
}
.approve h2 {
  margin: 0;
  font-size: clamp(26px, 2.6vw, 34px);
  line-height: 1.12;
  color: #fbf6ea;
}
.approve-lead {
  margin: 0;
  font-size: 19px;
  color: #d9def5;
}
.approve-grid {
  display: grid;
  grid-template-columns: minmax(0, 0.74fr) minmax(0, 1.26fr);
  gap: 12px;
}
.approve-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  border-radius: 16px;
  background: #12173c;
  border: 2px solid rgba(251, 246, 234, 0.16);
  min-width: 0;
}
.approve-col h3,
.approve-copy h3 {
  margin: 0;
  font-size: 19px;
  font-weight: 800;
  color: #f8bcc6;
  letter-spacing: 0.01em;
}
.approve-words {
  margin: 0;
  padding: 10px 12px;
  border-radius: 12px;
  background: #0a0e22;
  border: 2px solid rgba(248, 188, 198, 0.45);
}
.approve-words p {
  margin: 0;
  color: #fbf6ea;
  font-size: 20px;
  line-height: 1.36;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.approve-note {
  margin: 0;
  font-size: 18px;
  line-height: 1.3;
  color: #c9cfea;
}
.approve-lines {
  margin: 0;
  display: flex;
  flex-direction: column;
  gap: 5px;
}
.approve-line {
  display: grid;
  grid-template-columns: 112px minmax(0, 1fr);
  gap: 8px;
  align-items: baseline;
  padding-bottom: 5px;
  border-bottom: 1px solid rgba(251, 246, 234, 0.14);
}
.approve-line:last-child {
  border-bottom: 0;
  padding-bottom: 0;
}
.approve-line dt {
  font-size: 19px;
  line-height: 1.25;
  font-weight: 800;
  color: #dcaE7e;
}
.approve-line dd {
  margin: 0;
  font-size: 19px;
  line-height: 1.3;
  color: #fbf6ea;
  overflow-wrap: anywhere;
}
.approve-question {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  padding: 8px 12px;
  border-radius: 12px;
  background: #24204a;
  border: 2px solid rgba(246, 196, 83, 0.55);
  font-size: 19px;
  color: #fbf6ea;
}
.approve-blocked {
  display: flex;
  gap: 10px;
  align-items: flex-start;
  padding: 10px 14px;
  border-radius: 14px;
  background: #2a1620;
  border: 2px solid #ff8b78;
  font-size: 19px;
  color: #ffd9d2;
}
.approve-blocked-words {
  display: block;
  margin-top: 4px;
  font-weight: 800;
  color: #ffb4a8;
}
.approve-copy {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
}
.approve-copy-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.approve-copy .btn-soft {
  min-height: 48px;
  padding: 6px 16px;
  font-size: 19px;
}
.approve-copy-note {
  font-size: 19px;
  color: #63cdc4;
  font-weight: 700;
}
.approve-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
}
.btn-pink,
.btn-soft {
  min-height: 50px;
  padding: 8px 22px;
  border-radius: 999px;
  font-size: 21px;
  font-weight: 800;
  cursor: pointer;
}
.btn-pink {
  background: #f8bcc6;
  color: #171a55;
  border: 2px solid #f8bcc6;
}
.btn-pink:hover {
  background: #ffd3da;
}
.btn-soft {
  background: #1a1e5c;
  color: #fbf6ea;
  border: 2px solid rgba(251, 246, 234, 0.32);
}
.btn-soft:hover:not(:disabled) {
  border-color: #fbf6ea;
}
.btn-soft:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.btn-pink:focus-visible,
.btn-soft:focus-visible {
  outline: 3px solid #fbf6ea;
  outline-offset: 3px;
}
@media (max-width: 980px) {
  .approve-grid {
    grid-template-columns: 1fr;
  }
  .approve-line {
    grid-template-columns: 1fr;
    gap: 2px;
  }
}
@media (max-width: 760px) {
  .approve {
    padding: 14px;
    gap: 10px;
  }
  .approve-words p {
    font-size: 20px;
  }
  .approve-lead,
  .approve-note {
    font-size: 18px;
  }
  .approve-line dt,
  .approve-line dd {
    font-size: 19px;
  }
}
</style>
