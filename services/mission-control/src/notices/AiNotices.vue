<script setup lang="ts">
/**
 * The lit sign that says the AI team needs the owner, and the list behind it.
 * Nothing here can post. Approve copies the words and opens the right page;
 * the owner pastes and posts, then says so. "Posted" is never claimed for him.
 */
import { computed, nextTick, onMounted, ref, watch } from "vue";
import { appState } from "../store";
import { settleGate } from "../tabs/settle.mjs";
import { decide, needsYou, notices, startNotices, type Notice } from "./notices";

const view = ref<"notices" | "sites">("notices");
const said = ref<{ ok: boolean; text: string } | null>(null);
const noting = ref(false);
const noteText = ref("");
const busy = ref(false);
const at = ref(0);
const panel = ref<HTMLElement | null>(null);
const noteBox = ref<HTMLTextAreaElement | null>(null);
const signButton = ref<HTMLButtonElement | null>(null);
const settle = settleGate();

/** What waits on the owner first, news last. */
const queue = computed(() => [...notices.list].sort((a, b) => Number(a.kind === "posted") - Number(b.kind === "posted")));
const item = computed<Notice | null>(() => queue.value[Math.min(at.value, queue.value.length - 1)] ?? null);
const site = computed(() => notices.sites.find((entry) => entry.id === item.value?.site) ?? null);
const place = computed(() => site.value?.name ?? "");
const linkHost = computed(() => (item.value?.link ? new URL(item.value.link).hostname.replace(/^www\./, "") : ""));

const sign = computed(() => {
  if (appState.redact) return { look: "paused", word: "NOTICES PAUSED", hint: "Stream-Safe is on" };
  if (notices.trouble) return { look: "check", word: "CHECK NOTICES", hint: notices.trouble };
  if (!notices.loaded) return { look: "quiet", word: "ONE MOMENT", hint: "Reading notices" };
  const count = needsYou.value;
  if (count) return { look: "lit", word: count === 1 ? "1 NEEDS YOU" : `${count} NEED YOU`, hint: "From your AI team. Press to see" };
  return { look: "quiet", word: "ALL CLEAR", hint: "Nothing needs you" };
});

const HEAD = computed(() => {
  if (!item.value) return "";
  if (item.value.kind === "needs-you") return "Needs you";
  if (item.value.kind === "posted") return `Posted on ${place.value}`;
  if (item.value.status === "approved") return `Now post it on ${place.value}`;
  return `Post for ${place.value}`;
});

const siteGroups = computed(() => [
  { title: "The AI posts by itself", items: notices.sites.filter((entry) => entry.mode === "free") },
  { title: "You approve, then paste", items: notices.sites.filter((entry) => entry.mode === "paste") },
  { title: "You write it yourself", items: notices.sites.filter((entry) => entry.mode === "write") },
]);

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}
const openPage = (link: string | null) => link && window.open(link, "_blank", "noopener,noreferrer");

async function copyAndOpen(target: Notice, copies: boolean) {
  // The copy must be asked for first: once the new page opens, this one is no longer in front.
  const copied = copies ? await copy(target.text) : false;
  openPage(target.link);
  return copied;
}

async function act(action: string, note = "") {
  const target = item.value;
  if (!target || busy.value || !settle.ready(target.ref + target.rev)) return;
  busy.value = true;
  try {
    const copies = site.value?.mode !== "write";
    const name = place.value;
    const result = await decide(target, action, note);
    said.value = { ok: result.ok, text: result.message };
    if (!result.ok || appState.redact) return;
    noting.value = false;
    noteText.value = "";
    // Only after the approval is saved, so nothing is copied that was not approved.
    if (action === "approve") {
      const copied = await copyAndOpen(target, copies);
      said.value = !copies
        ? { ok: true, text: `Write it in your own words on ${name}.` }
        : copied
          ? { ok: true, text: `Copied. Paste it on ${name}.` }
          : { ok: false, text: "The copy did not work. Press Copy again." };
    }
  } finally {
    busy.value = false;
    // The pressed button is gone. Keep the keyboard, and Escape, inside the list.
    await nextTick();
    if (!panel.value?.contains(document.activeElement)) panel.value?.focus();
  }
}

async function copyAgain() {
  if (!item.value) return;
  const done = await copy(item.value.text);
  said.value = done ? { ok: true, text: "Copied." } : { ok: false, text: "The copy did not work. Select the words and copy them." };
}

function toggle() {
  if (appState.redact) return;
  notices.open = !notices.open;
}
function close() {
  notices.open = false;
  signButton.value?.focus();
}
function step(by: number) {
  at.value = (Math.min(at.value, queue.value.length - 1) + by + queue.value.length) % queue.value.length;
}

// The person keeps looking at the same notice when a new one arrives or the order changes.
watch(queue, (now, before) => {
  const seen = before?.[Math.min(at.value, before.length - 1)]?.ref;
  const index = now.findIndex((entry) => entry.ref === seen);
  at.value = index >= 0 ? index : Math.max(0, Math.min(at.value, now.length - 1));
});
// A new card in the same spot ignores presses for a moment, so a double press never
// answers two, and a press meant for the old words never approves new ones.
watch(
  () => [item.value?.ref, item.value?.rev, item.value?.status] as const,
  ([ref, rev, status], [oldRef, , oldStatus]) => {
    settle.shown(ref && rev ? ref + rev : null);
    if (ref && ref === oldRef && status === "waiting") {
      // Same card, new words. A note being typed is kept.
      said.value = { ok: false, text: oldStatus === status ? "The words changed. Read them again." : "Read it again before you approve." };
      return;
    }
    if (oldRef && ref !== oldRef) said.value = null;
    noting.value = false;
    noteText.value = "";
  },
  { flush: "sync" },
);
watch(noting, async (on) => {
  await nextTick();
  if (on) noteBox.value?.focus();
  else if (notices.open && !panel.value?.contains(document.activeElement)) panel.value?.focus();
});
watch(() => appState.redact, () => {
  said.value = null;
  noteText.value = "";
  noting.value = false;
}, { flush: "sync" });
watch(() => notices.open, async (open) => {
  if (!open) return;
  view.value = "notices";
  said.value = null;
  await nextTick();
  panel.value?.focus();
});
onMounted(startNotices);
</script>

<template>
  <button
    ref="signButton"
    class="an-sign"
    :class="`is-${sign.look}`"
    :aria-expanded="notices.open"
    :disabled="appState.redact"
    @click="toggle"
  >
    <span class="an-lamp" aria-hidden="true"></span>
    <span>
      <strong>{{ sign.word }}</strong>
      <small>{{ sign.hint }}</small>
    </span>
  </button>
  <span class="an-quiet" role="status">{{ sign.look === "lit" ? sign.word : "" }}</span>

  <Teleport to="body">
    <aside v-if="notices.open && !appState.redact" ref="panel" class="an-panel" aria-label="Notices from your AI team" tabindex="-1" @keydown.esc="close">
      <header class="an-top">
        <div class="an-views">
          <button :aria-pressed="view === 'notices'" @click="view = 'notices'">Notices</button>
          <button :aria-pressed="view === 'sites'" @click="view = 'sites'">Sites</button>
        </div>
        <!-- This list covers the switch at the top of the page, so it carries its own. -->
        <button class="an-hide" @click="appState.redact = true">Hide for stream</button>
        <button class="an-x" @click="close"><span aria-hidden="true">✕</span> Close</button>
      </header>
      <p v-if="notices.demo" class="an-demo">Practice notices. Nothing here is real.</p>
      <p v-if="said" class="an-said" :class="{ 'is-bad': !said.ok }" role="status">{{ said.text }}</p>

      <template v-if="view === 'notices'">
        <p v-if="notices.trouble" class="an-empty">{{ notices.trouble }}</p>
        <p v-else-if="!item" class="an-empty">All clear. Nothing needs you.</p>
        <article v-else class="an-card">
          <h2>{{ HEAD }}</h2>
          <p class="an-from">From <strong>{{ item.from }}</strong><template v-if="item.where"> · {{ item.where }}</template></p>
          <p class="an-title">{{ item.title }}</p>
          <p v-if="item.text" class="an-text" tabindex="0">{{ item.text }}</p>
          <p v-if="item.again" class="an-rule">You may have approved this before. Check that it is not already posted.</p>
          <p v-if="site?.rule && item.kind === 'post' && (item.status === 'waiting' || site.mode === 'write')" class="an-rule">{{ site.rule }}</p>

          <form v-if="noting" class="an-note" @submit.prevent="act('note', noteText)">
            <label for="an-note">Your note to {{ item.from }}</label>
            <textarea id="an-note" ref="noteBox" v-model="noteText" rows="3" maxlength="1000"></textarea>
            <div class="an-row">
              <button class="an-main" :disabled="busy || !noteText.trim()">Send note</button>
              <button type="button" @click="noting = false">Back</button>
            </div>
          </form>

          <template v-else-if="item.kind === 'post' && item.status === 'waiting'">
            <button class="an-main" :disabled="busy" @click="act('approve')">
              Approve
              <small>{{ site?.mode === "write" ? `Opens ${place}. You write it.` : `Copies it and opens ${place}. You paste it.` }}</small>
            </button>
            <div class="an-row">
              <button :disabled="busy" @click="noting = true">Note</button>
              <button class="is-no" :disabled="busy" @click="act('reject')">Reject</button>
            </div>
          </template>

          <template v-else-if="item.kind === 'post'">
            <button class="an-main" :disabled="busy" @click="act('posted')">I posted it</button>
            <div class="an-row">
              <button v-if="site?.mode !== 'write'" @click="copyAgain">Copy again</button>
              <button @click="openPage(item.link)">Open {{ place }}</button>
            </div>
            <button class="is-no" :disabled="busy" @click="act('dropped')">I did not post it</button>
          </template>

          <template v-else-if="item.kind === 'needs-you'">
            <button v-if="item.link" @click="openPage(item.link)">Open {{ linkHost }}</button>
            <button class="an-main" :disabled="busy" @click="act('done')">Done</button>
            <button :disabled="busy" @click="noting = true">Note</button>
          </template>

          <template v-else>
            <button v-if="item.link" @click="openPage(item.link)">See it on {{ place }}</button>
            <button class="an-main" :disabled="busy" @click="act('seen')">OK</button>
          </template>
        </article>
        <nav v-if="queue.length > 1" class="an-steps" aria-label="More notices">
          <button aria-label="Previous notice" @click="step(-1)">‹</button>
          <span>{{ Math.min(at, queue.length - 1) + 1 }} of {{ queue.length }}</span>
          <button aria-label="Next notice" @click="step(1)">›</button>
        </nav>
      </template>

      <template v-else>
        <section v-for="group in siteGroups" :key="group.title" class="an-sites">
          <h2>{{ group.title }}</h2>
          <ul>
            <li v-for="entry in group.items" :key="entry.id">
              <strong>{{ entry.name }}</strong>
              <span v-if="entry.rule">{{ entry.rule }}</span>
            </li>
          </ul>
        </section>
      </template>
    </aside>
  </Teleport>
</template>

<style scoped>
.an-sign,
.an-panel button {
  font: inherit;
  color: var(--text);
  cursor: pointer;
}

.an-sign {
  display: flex;
  align-items: center;
  gap: 14px;
  min-height: 64px;
  padding: 8px 20px;
  border-radius: 14px;
  border: 3px solid #6b707a;
  background: #17181c;
  text-align: left;
}
.an-sign:disabled {
  cursor: default;
}
.an-sign strong {
  display: block;
  font-size: 26px;
  font-weight: 800;
  letter-spacing: 2px;
  line-height: 1.1;
  white-space: nowrap;
}
.an-sign small {
  display: block;
  font-size: 16px;
  line-height: 1.3;
}
.an-lamp {
  flex: 0 0 18px;
  height: 18px;
  border-radius: 50%;
  border: 3px solid currentColor;
}
.an-sign.is-check {
  border-color: var(--warn);
  color: var(--warn);
}
.an-sign.is-lit {
  border-color: #fff;
  background: var(--warn);
  color: #0b0c0e;
  box-shadow: 0 0 34px 6px rgba(255, 196, 77, 0.6);
}
.is-lit .an-lamp {
  background: currentColor;
  animation: an-live 1.4s ease-in-out infinite;
}
@keyframes an-live {
  50% {
    opacity: 0.25;
  }
}
:global(html[data-motion="off"]) .an-lamp {
  animation: none !important;
}
.an-quiet {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
}

.an-panel {
  position: fixed;
  inset: 0 0 0 auto;
  z-index: 40;
  width: min(630px, 100vw);
  overflow-y: auto;
  padding: 18px;
  border-left: 3px solid var(--warn);
  background: var(--carbon-1);
  color: var(--text);
  box-shadow: -20px 0 60px rgba(0, 0, 0, 0.7);
}
.an-panel:focus {
  outline: none;
}
.an-sign:focus-visible,
.an-panel button:focus-visible,
.an-panel textarea:focus-visible,
.an-text:focus-visible {
  outline: 4px solid #fff;
  outline-offset: 3px;
}
.an-panel button {
  min-height: 60px;
  padding: 8px 16px;
  white-space: nowrap;
  border-radius: 14px;
  border: 2px solid var(--line-strong);
  background: var(--carbon-0);
  font-size: 21px;
  font-weight: 700;
}
.an-panel button:hover:not(:disabled) {
  border-color: #fff;
}
.an-panel button:disabled {
  opacity: 0.6;
  cursor: progress;
}
.an-top,
.an-views,
.an-row,
.an-steps {
  display: flex;
  gap: 10px;
}
.an-top {
  flex-wrap: wrap;
  justify-content: space-between;
  margin-bottom: 14px;
}
.an-views button[aria-pressed="true"] {
  border-color: var(--warn);
  color: var(--warn);
}
.an-demo,
.an-said {
  margin: 0 0 14px;
  padding: 10px 16px;
  border-radius: 12px;
  border: 2px solid var(--line-strong);
  font-size: 18px;
}
.an-said {
  border-color: var(--pass);
  font-size: 22px;
  font-weight: 700;
  color: var(--text);
}
.an-said.is-bad {
  border-color: var(--warn);
  color: var(--warn);
}
.an-empty {
  padding: 60px 0;
  text-align: center;
  font-size: 26px;
}
.an-card {
  display: grid;
  gap: 12px;
}
.an-panel h2 {
  margin: 0;
  font-size: 34px;
}
.an-panel .an-from {
  margin: 0;
  font-size: 20px;
  color: var(--text);
}
.an-title {
  margin: 0;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--text);
  overflow-wrap: anywhere;
}
.an-text {
  margin: 0;
  max-height: 38vh;
  overflow-y: auto;
  padding: 16px 18px;
  border-radius: 14px;
  background: #000;
  border: 1px solid var(--line-strong);
  color: #fff;
  font-size: 21px;
  line-height: 1.5;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
.an-rule {
  margin: 0;
  font-size: 19px;
  font-weight: 600;
  color: var(--warn);
}
.an-panel .an-main {
  min-height: 84px;
  white-space: normal;
  border-color: var(--warn);
  background: var(--warn);
  color: #0b0c0e;
  font-size: 30px;
  font-weight: 800;
}
.an-main small {
  display: block;
  font-size: 18px;
  font-weight: 600;
  line-height: 1.3;
}
.an-row > * {
  flex: 1;
}
.an-panel .is-no:hover:not(:disabled) {
  border-color: var(--fail);
  color: var(--fail);
}
.an-note {
  display: grid;
  gap: 10px;
  font-size: 20px;
  font-weight: 700;
}
.an-note textarea {
  padding: 12px 16px;
  border-radius: 12px;
  border: 2px solid var(--line-strong);
  background: #000;
  color: #fff;
  font: inherit;
  font-weight: 400;
}
.an-steps {
  align-items: center;
  justify-content: center;
  margin-top: 16px;
  font-size: 22px;
  font-weight: 700;
}
.an-steps button {
  width: 76px;
  font-size: 34px;
  line-height: 1;
}
.an-sites {
  margin-bottom: 24px;
}
.an-sites h2 {
  font-size: 26px;
  color: var(--warn);
}
.an-sites ul {
  margin: 8px 0 0;
  padding: 0;
  list-style: none;
}
.an-sites li {
  padding: 10px 2px;
  border-bottom: 1px solid var(--line-strong);
}
.an-sites li strong {
  color: var(--text);
  font-size: 22px;
}
.an-sites li span {
  display: block;
  font-size: 18px;
  line-height: 1.4;
  color: var(--text);
}
</style>
