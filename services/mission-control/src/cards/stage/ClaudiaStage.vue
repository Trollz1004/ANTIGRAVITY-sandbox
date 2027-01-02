<script setup lang="ts">
/**
 * Mission OS Piece 1 stage. Left-hand ticket deliverable:
 * inputs jobs, speech, draft; emits run, stop, keep, change, select, approve,
 * edit, cancel, copy. While src/cards/work/WorkPanel.vue is missing, clearly
 * labeled Practice jobs and Practice speech stand in and disappear once the
 * work panel exists.
 *
 * Also serves ?view=stream (only Claudia, the scene and a large caption;
 * &back=clear for OBS) and passes ?card=a|b to the job card only.
 */
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch, type Component } from "vue";
import { appState } from "../../store.ts";
import type { DraftEvent, JobEvent, SpeechEvent, SpeechMood } from "./types.ts";
import {
  cardVariant,
  clampProgress,
  counterFor,
  queueFor,
  signText,
  statusView,
  type CardVariant,
} from "./rules.ts";
import { listsFor } from "./people.ts";
import { SHOW_ADMIN_VIEWS } from "./config.ts";
import { quality } from "./quality.ts";
import StatusMark from "./StatusMark.vue";
import SeaBackdrop, { type SeaMood } from "./SeaBackdrop.vue";
import FloatingClaudia, { type RectBox } from "./FloatingClaudia.vue";
import WorldStage from "../world/WorldStage.vue";
import JobCard from "./JobCard.vue";
import WireRow from "./WireRow.vue";
import ApproveCard from "./ApproveCard.vue";
import { LOOK_IDS, LOOK_LABELS, LOOK_SIGNS, MOODS, MOOD_LABELS, type LookId } from "./looks/params.ts";
import { fixtureName, practiceDraft, practiceJobs, practiceSpeech, type FixtureName } from "./practice.ts";

const props = withDefaults(
  defineProps<{
    jobs?: JobEvent[];
    speech?: SpeechEvent | null;
    draft?: DraftEvent | null;
  }>(),
  { jobs: () => [], speech: null, draft: null },
);

const emit = defineEmits<{
  run: [];
  stop: [];
  keep: [id: string];
  change: [id: string];
  select: [id: string];
  approve: [];
  edit: [];
  cancel: [];
  copy: [text: string];
}>();

// ---------- environment ----------
const params = new URLSearchParams(typeof window !== "undefined" ? window.location.search : "");
const streamMode = params.get("view") === "stream";
const backClear = streamMode && params.get("back") === "clear";
const fixture: FixtureName = fixtureName(typeof window !== "undefined" ? window.location.search : "");
const card: CardVariant = cardVariant(typeof window !== "undefined" ? window.location.search : "");

// Load WorkPanel.vue when it exists (right hand's merge). No static import, so
// this branch builds cleanly before the work panel lands.
const workPanels = import.meta.glob("../work/WorkPanel.vue") as Record<string, () => Promise<{ default: Component }>>;
const workPanelLoader = Object.values(workPanels)[0] ?? null;
const hasWorkPanel = Boolean(workPanelLoader);
const WorkPanel = workPanelLoader ? defineAsyncComponent(workPanelLoader) : null;
const practice = !hasWorkPanel;

const showAdmin = SHOW_ADMIN_VIEWS;
const people = listsFor(showAdmin);

// ---------- fixtures or props ----------
const fixtureJobs = practiceJobs(fixture);
const fixtureSpeech = computed<SpeechEvent>(() => practiceSpeech(talkMood.value));
const fixtureDraft = practiceDraft();

const jobsFinal = computed<JobEvent[]>(() => (practice ? fixtureJobs : props.jobs ?? []));
const draftFinal = computed<DraftEvent | null>(() => (practice ? fixtureDraft : props.draft));

const talkMood = ref<SpeechMood>("work");
watch(
  () => props.speech?.mood,
  (mood) => {
    if (!practice && mood) talkMood.value = mood;
  },
  { immediate: true },
);

const speechFinal = computed<SpeechEvent | null>(() => {
  if (practice) return fixtureSpeech.value;
  return props.speech;
});
const streamSpeech = computed<SpeechEvent | null>(() => (practice ? practiceSpeech("stream") : props.speech ?? practiceSpeech("stream")));
const activeSpeech = computed<SpeechEvent | null>(() => (streamMode ? streamSpeech.value : speechFinal.value));

const streamCaption = computed(() => {
  const s = streamSpeech.value;
  if (!s || !s.caption) return "";
  return s.state === "speaking" || s.state === "thinking" ? s.caption : "";
});
const streamMood = computed<SpeechMood>(() => streamSpeech.value?.mood ?? "stream");
const streamSign = computed(() => signText(streamSpeech.value, []));

// ---------- motion ----------
const motionPaused = ref(false);
const systemReduced = ref(false);
let reducedQuery: MediaQueryList | null = null;
const onReducedChange = () => {
  systemReduced.value = reducedQuery?.matches ?? false;
};
const effectiveMotion = computed(() => appState.motion && !motionPaused.value && !systemReduced.value);

// ---------- navigation ----------
type Page = "home" | "jobs" | "friends" | "queue" | "approve" | "pictures";
const PAGES: Page[] = ["home", "jobs", "friends", "queue", "approve", "pictures"];
const initialPage = params.get("page");
const page = ref<Page>((PAGES as string[]).includes(initialPage ?? "") ? (initialPage as Page) : "home");
const friendsFocus = ref<"ai" | "hands" | "all">("all");

const rootEl = ref<HTMLElement | null>(null);
const claudiaRef = ref<InstanceType<typeof FloatingClaudia> | null>(null);
const approveBoxEl = ref<HTMLElement | null>(null);
const approveRect = ref<RectBox | null>(null);
const selectedJobId = ref<string>(params.get("job") ?? "");
const announcement = ref("");
const irisOn = ref(false);
const copyNote = ref("");
let irisTimer = 0;
let announceTimer = 0;

const look = ref<LookId>((LOOK_IDS as readonly string[]).includes(params.get("look") ?? "") ? (params.get("look") as LookId) : "realistic");
const seaMood = ref<SeaMood>("blue");
const muted = ref(false);
const claudiaHidden = ref(false);

const SEA_MOODS: Array<{ id: SeaMood; name: string }> = [
  { id: "blue", name: "Blue night" },
  { id: "pink", name: "Pink dawn" },
  { id: "teal", name: "Deep teal" },
];

const vw = ref(typeof window !== "undefined" ? window.innerWidth : 1440);
const narrow = computed(() => vw.value < 1280);
const isPhone = computed(() => vw.value <= 760);

// On screens narrower than 1280 the floating figure is not drawn over the
// Approve card; wide screens keep her in the clear right strip.
const claudiaVisible = computed(() => {
  if (claudiaHidden.value) return false;
  if (!streamMode && page.value === "approve" && narrow.value) return false;
  return true;
});

// On narrow screens Claudia sits in the page flow, so her line is plain text.
const claudiaLine = computed(() => {
  if (muted.value) return "Muted.";
  const s = activeSpeech.value;
  if (s && (s.state === "speaking" || s.state === "thinking") && s.caption) return s.caption;
  return "Resting.";
});

function announce(text: string): void {
  window.clearTimeout(announceTimer);
  announcement.value = "";
  announceTimer = window.setTimeout(() => {
    announcement.value = text;
  }, 30);
}

function triggerIris(): void {
  if (!effectiveMotion.value) return;
  irisOn.value = true;
  window.clearTimeout(irisTimer);
  irisTimer = window.setTimeout(() => {
    irisOn.value = false;
  }, 720);
}

function go(next: Page): void {
  if (page.value === next) {
    window.scrollTo({ top: 0, behavior: effectiveMotion.value ? "smooth" : "auto" });
    return;
  }
  page.value = next;
  if (next === "home") triggerIris();
  announce(`Opened ${next === "friends" ? "Friends" : next === "approve" ? "Approve card" : next === "pictures" ? "Pictures" : next}`);
  window.scrollTo({ top: 0, behavior: effectiveMotion.value ? "smooth" : "auto" });
  void nextTick(() => {
    refreshApproveRect();
    updateGaze();
  });
}

function goFriends(section: "ai" | "hands"): void {
  friendsFocus.value = section;
  if (page.value !== "friends") {
    page.value = "friends";
    announce(section === "hands" ? "Opened Hands" : "Opened AI friends");
    window.scrollTo({ top: 0, behavior: effectiveMotion.value ? "smooth" : "auto" });
  }
  void nextTick(() => {
    const el = rootEl.value?.querySelector<HTMLElement>(section === "hands" ? "#hands-list" : "#ai-list");
    el?.scrollIntoView({ block: "start", behavior: effectiveMotion.value ? "smooth" : "auto" });
    el?.focus({ preventScroll: true });
    refreshApproveRect();
    updateGaze();
  });
}

// ---------- jobs, counter, queue ----------
const counter = computed(() => counterFor(jobsFinal.value));
const queue = computed(() => queueFor(jobsFinal.value));
const needsJobs = computed(() => jobsFinal.value.filter((job) => job.status === "needs-ok"));
const selectedJob = computed<JobEvent | null>(() => jobsFinal.value.find((job) => job.id === selectedJobId.value) ?? null);

function defaultJobId(): string {
  const list = jobsFinal.value;
  const pick = list.find((job) => job.status === "needs-ok") ?? list.find((job) => job.status === "working") ?? list[0];
  return pick?.id ?? "";
}

watch(
  jobsFinal,
  (list) => {
    if (!list.some((job) => job.id === selectedJobId.value)) selectedJobId.value = defaultJobId();
  },
  { immediate: true },
);

function selectJob(id: string, quiet = false): void {
  selectedJobId.value = id;
  emit("select", id);
  const job = jobsFinal.value.find((item) => item.id === id);
  if (job && !quiet) announce(`${job.title}: ${statusView(job.status).word}`);
  updateGaze();
}

function onKeep(id: string): void {
  const job = jobsFinal.value.find((item) => item.id === id);
  emit("keep", id);
  announce(job ? `Keep it for ${job.title}.` : "Keep it.");
}

function onChange(id: string): void {
  const job = jobsFinal.value.find((item) => item.id === id);
  emit("change", id);
  announce(job ? `Change it for ${job.title}.` : "Change it.");
}

function onApprove(): void {
  emit("approve");
  announce("Prompt approved.");
}

function onEdit(): void {
  emit("edit");
  announce("Change requested for the prompt.");
}

function onCancel(): void {
  emit("cancel");
  announce("Approve card cancelled.");
}

async function onCopy(text: string): Promise<void> {
  emit("copy", text);
  copyNote.value = "";
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      copyNote.value = "Copied.";
      announce("Copied the ticket.");
      return;
    }
  } catch {
    // fall through to the note below
  }
  copyNote.value = "Copy was blocked by this browser. Select the words by hand.";
  announce(copyNote.value);
}

// forward WorkPanel events when it exists
function forwardRun(): void {
  emit("run");
}
function forwardStop(): void {
  emit("stop");
}

// ---------- look, mute, hide, mood ----------
function setLook(next: LookId, quiet = false): void {
  look.value = next;
  if (next === "redhair") quality.offerLighter = false;
  if (!quiet) announce(`Claudia's look: ${LOOK_LABELS[next]}`);
}

function changeLook(): void {
  const index = LOOK_IDS.indexOf(look.value);
  setLook(LOOK_IDS[(index + 1) % LOOK_IDS.length]);
}

function useLighterLook(): void {
  setLook("redhair");
}

function toggleMute(): void {
  muted.value = !muted.value;
  announce(muted.value ? "Claudia is muted." : "Claudia is not muted.");
}

function toggleHide(): void {
  if (!claudiaVisible.value && !claudiaHidden.value) return;
  claudiaHidden.value = !claudiaHidden.value;
  announce(claudiaHidden.value ? "Claudia is hidden." : "Claudia is shown.");
  void nextTick(updateGaze);
}

function setSeaMood(next: SeaMood): void {
  seaMood.value = next;
  const name = SEA_MOODS.find((item) => item.id === next)?.name ?? next;
  announce(`Sea mood: ${name}.`);
}

function setTalkMood(next: SpeechMood): void {
  talkMood.value = next;
  announce(`Talk mood: ${MOOD_LABELS[next]}.`);
}

function togglePause(): void {
  motionPaused.value = !motionPaused.value;
  announce(motionPaused.value ? "Motion paused." : "Motion resumed.");
}

// ---------- fps text ----------
const worldFps = ref<number | null>(null);
const claudiaFps = ref<number | null>(null);

// ---------- gaze and Approve card protection ----------
const lookAt = ref<{ x: number; y: number } | null>(null);
let gazeRaf = 0;
function updateGaze(): void {
  if (streamMode) return;
  if (gazeRaf) return;
  gazeRaf = requestAnimationFrame(() => {
    gazeRaf = 0;
    const claudia = claudiaRef.value;
    let target: Element | null = null;
    if (page.value === "approve") target = approveBoxEl.value;
    else if (page.value === "home") target = rootEl.value?.querySelector(".world") ?? null;
    else if (page.value === "jobs") target = rootEl.value?.querySelector(".jobs-wire") ?? null;
    else if (page.value === "queue") target = rootEl.value?.querySelector(".queue-active") ?? null;
    else if (page.value === "friends") target = rootEl.value?.querySelector("#ai-list") ?? null;
    if (!claudia || !target || claudiaHidden.value) {
      lookAt.value = null;
      return;
    }
    const box = target.getBoundingClientRect();
    const center = claudia.getCenter();
    const w = window.innerWidth || 1;
    const h = window.innerHeight || 1;
    const tx = box.left + box.width * 0.45;
    const ty = box.top + Math.min(box.height * 0.35, 260);
    lookAt.value = {
      x: Math.max(-1, Math.min(1, Number(((tx - center.x) / (w * 0.5)).toFixed(2)))),
      y: Math.max(-1, Math.min(1, Number(((ty - center.y) / (h * 0.5)).toFixed(2)))),
    };
  });
}

function refreshApproveRect(): void {
  if (streamMode || page.value !== "approve" || !approveBoxEl.value) {
    approveRect.value = null;
    return;
  }
  const r = approveBoxEl.value.getBoundingClientRect();
  approveRect.value = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
}

function onResize(): void {
  vw.value = window.innerWidth;
  refreshApproveRect();
  updateGaze();
}

function onScroll(): void {
  if (page.value === "approve") refreshApproveRect();
}

// ---------- lifecycle ----------
let resizeObserver: ResizeObserver | null = null;

onMounted(() => {
  reducedQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  onReducedChange();
  reducedQuery.addEventListener("change", onReducedChange);
  window.addEventListener("resize", onResize);
  window.addEventListener("scroll", onScroll, { passive: true });
  if (streamMode && backClear) {
    document.documentElement.classList.add("clear-back");
    document.body.classList.add("clear-back");
  }
  selectedJobId.value = selectedJobId.value && jobsFinal.value.some((job) => job.id === selectedJobId.value) ? selectedJobId.value : defaultJobId();
  if (rootEl.value && typeof ResizeObserver !== "undefined" && page.value === "approve") {
    resizeObserver = new ResizeObserver(() => {
      refreshApproveRect();
      updateGaze();
    });
    if (approveBoxEl.value) resizeObserver.observe(approveBoxEl.value);
  }
  if (!streamMode) {
    triggerIris();
    void nextTick(() => {
      refreshApproveRect();
      updateGaze();
    });
  }
});

onBeforeUnmount(() => {
  window.clearTimeout(irisTimer);
  window.clearTimeout(announceTimer);
  if (gazeRaf) cancelAnimationFrame(gazeRaf);
  reducedQuery?.removeEventListener("change", onReducedChange);
  window.removeEventListener("resize", onResize);
  window.removeEventListener("scroll", onScroll);
  resizeObserver?.disconnect();
  document.documentElement.classList.remove("clear-back");
  document.body.classList.remove("clear-back");
});

watch(
  () => page.value,
  async () => {
    await nextTick();
    refreshApproveRect();
    updateGaze();
  },
);

watch(
  () => [selectedJobId.value, look.value, talkMood.value, claudiaHidden.value] as const,
  async () => {
    await nextTick();
    updateGaze();
  },
);

const pictureCards = [
  { id: "pictures", name: "Pictures", img: "/world/cards/pictures.jpg", works: true },
  { id: "jobs", name: "Jobs", img: "/world/cards/jobs.jpg", works: false },
  { id: "friends", name: "Friends", img: "/world/cards/friends.jpg", works: false },
  { id: "queue", name: "Queue", img: "/world/cards/queue.jpg", works: false },
  { id: "approve", name: "Approve", img: "/world/cards/approve.jpg", works: false },
  { id: "stream", name: "Stream", img: "/world/cards/stream.jpg", works: false },
];

const places = [
  { id: "control", name: "Control room", img: "/world/places/control.jpg" },
  { id: "deck", name: "Night deck", img: "/world/places/deck.jpg" },
  { id: "ruins", name: "Desert ruins", img: "/world/places/ruins.jpg" },
  { id: "forest", name: "Forest", img: "/world/places/forest.jpg" },
];

</script>

<template>
  <div
    ref="rootEl"
    class="stage"
    :class="{ 'is-stream': streamMode, 'is-bare': backClear, 'is-phone': isPhone, 'has-claudia': claudiaVisible && !streamMode }"
    :data-page="streamMode ? 'stream' : page"
    :data-look="look"
    :data-practice="practice ? 'true' : 'false'"
    :data-motion="effectiveMotion ? 'on' : 'off'"
    :data-world-fps="worldFps ?? ''"
    :data-claudia-fps="claudiaFps ?? ''"
  >
    <SeaBackdrop v-if="!backClear" class="stage-sea" :mood="seaMood" :motion="effectiveMotion" />

    <!-- ================= STREAM VIEW: only Claudia, the scene and a large caption ================= -->
    <div v-if="streamMode" class="stream-wrap">
      <FloatingClaudia
        stream
        :bare="backClear"
        :look="look"
        :speech="activeSpeech"
        :mood="streamMood"
        :sign-text="streamSign"
        :motion="effectiveMotion"
        :interactive="false"
      />
      <p v-if="streamCaption" class="stream-caption" aria-live="polite">{{ streamCaption }}</p>
    </div>

    <!-- ================= NORMAL VIEW ================= -->
    <template v-else>
      <div class="iris-layer" aria-hidden="true">
        <div v-if="irisOn" :key="'iris-' + page" class="iris-wipe"></div>
      </div>

      <div class="stage-frame" :class="{ 'with-strip': claudiaVisible }">
        <header class="stage-top">
          <div class="stage-brand">
            <span class="brand-orb" aria-hidden="true"></span>
            <strong>Mission OS</strong>
            <span class="brand-sub">Piece 1</span>
          </div>
          <div class="stage-counter" role="status" aria-live="polite" aria-label="Live counter">
            <span class="count-chip is-working">
              <StatusMark shape="arc" color="#4470F2" :size="20" />
              <span>Working</span> <b>{{ counter.working }}</b>
            </span>
            <span class="count-chip is-needs">
              <StatusMark shape="diamond" color="#F6C453" :size="20" />
              <span>Needs you</span> <b>{{ counter.needs }}</b>
            </span>
            <span class="count-chip is-next">
              <StatusMark shape="dot" color="#C9CFEA" :size="20" />
              <span>Next</span> <b>{{ counter.next }}</b>
            </span>
          </div>
          <div class="stage-top-right">
            <span v-if="practice" class="practice-pill">Practice</span>
            <button type="button" class="chip-btn pause-btn" :aria-pressed="motionPaused" @click="togglePause">
              {{ motionPaused ? "Resume motion" : "Pause motion" }}
            </button>
          </div>
          <span class="sr-only">{{ practice ? "Practice jobs and Practice speech are shown." : "" }}</span>
        </header>

        <nav class="side-menu" aria-label="Main menu">
          <div class="side-group">
            <button type="button" class="nav-btn" :class="{ on: page === 'home' }" :aria-current="page === 'home' ? 'page' : undefined" @click="go('home')">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 11 12 4l8 7v8a1 1 0 0 1-1 1h-5v-6H10v6H5a1 1 0 0 1-1-1z" /></svg>
              Home
            </button>
            <button type="button" class="nav-btn" :class="{ on: page === 'jobs' }" :aria-current="page === 'jobs' ? 'page' : undefined" @click="go('jobs')">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
              Jobs
              <span v-if="needsJobs.length" class="nav-badge">{{ needsJobs.length }}</span>
            </button>
            <button type="button" class="nav-btn" :class="{ on: page === 'friends' }" :aria-current="page === 'friends' ? 'page' : undefined" @click="goFriends('ai')">
              <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="9" cy="8" r="3.2" /><path d="M3.5 19c.6-3 2.8-4.6 5.5-4.6s4.9 1.6 5.5 4.6" /><circle cx="17" cy="9" r="2.4" /><path d="M16 14.6c2.2.1 3.8 1.4 4.5 3.8" /></svg>
              Friends
            </button>
          </div>
          <div class="side-group">
            <span class="side-label">People</span>
            <button type="button" class="nav-btn sub" :class="{ on: page === 'friends' && friendsFocus === 'ai' }" @click="goFriends('ai')">
              <span class="nav-dot" aria-hidden="true">AI</span> AI friends
            </button>
            <button v-if="showAdmin" type="button" class="nav-btn sub" :class="{ on: page === 'friends' && friendsFocus === 'hands' }" @click="goFriends('hands')">
              <span class="nav-dot" aria-hidden="true">H</span> Hands
            </button>
            <button type="button" class="nav-btn sub" :class="{ on: page === 'queue' }" :aria-current="page === 'queue' ? 'page' : undefined" @click="go('queue')">
              <span class="nav-dot" aria-hidden="true">Q</span> Queue
              <span v-if="queue.waiting.length" class="nav-count">{{ queue.waiting.length }}</span>
            </button>
          </div>
        </nav>

        <main class="stage-main" id="stage-main">
          <!-- ---------- HOME ---------- -->
          <template v-if="page === 'home'">
            <p v-if="practice" class="practice-note">
              <b>Practice jobs</b> and <b>Practice speech</b> are samples. They are shown only because the work panel is not installed yet, and they disappear once it is.
            </p>

            <WorldStage
              :jobs="jobsFinal"
              :motion="effectiveMotion"
              :practice="practice"
              @keep="onKeep"
              @change="onChange"
              @pick="selectJob"
              @fps="(value) => (worldFps = value)"
            />

            <!-- Below 1280 px Claudia sits in the page flow, never over the World or cards. -->
            <section v-if="narrow && claudiaVisible" class="claudia-card" aria-label="Claudia">
              <div class="claudia-card-text">
                <h2>Claudia</h2>
                <p class="claudia-card-line">{{ claudiaLine }}</p>
                <p class="claudia-card-hint">She stays in the page here so she never covers your buttons. Use the dock for her look, mute and motion.</p>
              </div>
              <div class="claudia-card-figure">
                <FloatingClaudia
                  ref="claudiaRef"
                  docked
                  :interactive="false"
                  :look="look"
                  :speech="activeSpeech"
                  :mood="talkMood"
                  :sign-text="signText(activeSpeech, jobsFinal)"
                  :motion="effectiveMotion"
                  :muted="muted"
                  :hidden="!claudiaVisible"
                  :look-at="lookAt"
                  @fps="(value) => (claudiaFps = value)"
                />
              </div>
            </section>

            <div class="mood-row" role="group" aria-label="Sea mood">
              <span class="row-label">Sea mood</span>
              <button
                v-for="m in SEA_MOODS"
                :key="m.id"
                type="button"
                class="mood-btn"
                :class="[`swatch-${m.id}`, { on: seaMood === m.id }]"
                :aria-pressed="seaMood === m.id"
                @click="setSeaMood(m.id)"
              >
                <span class="mood-swatch" aria-hidden="true"></span>
                {{ m.name }}
              </button>
            </div>

            <div class="phone-look-row" role="group" aria-label="Change her look">
              <span class="row-label">Change her look</span>
              <button
                v-for="id in LOOK_IDS"
                :key="id"
                type="button"
                class="mood-btn look-btn"
                :class="{ on: look === id }"
                :aria-pressed="look === id"
                @click="setLook(id)"
              >
                {{ LOOK_LABELS[id] }}
              </button>
            </div>

            <section class="home-cards" aria-labelledby="home-cards-title">
              <h2 id="home-cards-title" class="visually-plain">What is inside</h2>
              <div class="card-grid">
                <template v-for="item in pictureCards" :key="item.id">
                  <button
                    v-if="item.works"
                    type="button"
                    class="picture-card is-works"
                    :data-card="item.id"
                    @click="go('pictures')"
                  >
                    <span class="picture-card-img">
                      <img :src="item.img" :alt="`${item.name}: night sea with moon and glowing frames`" draggable="false" />
                    </span>
                    <span class="picture-card-foot">
                      <strong class="picture-card-name">{{ item.name }}</strong>
                      <span class="picture-card-tag is-open">Open</span>
                    </span>
                  </button>
                  <button v-else type="button" class="picture-card is-later" disabled aria-disabled="true" :data-card="item.id">
                    <span class="picture-card-img">
                      <img :src="item.img" alt="" draggable="false" />
                    </span>
                    <span class="picture-card-foot">
                      <strong class="picture-card-name">{{ item.name }}</strong>
                      <span class="picture-card-tag">Coming later</span>
                    </span>
                  </button>
                </template>
              </div>
            </section>
          </template>

          <!-- ---------- JOBS ---------- -->
          <template v-else-if="page === 'jobs'">
            <header class="page-head">
              <h1>Jobs</h1>
              <p v-if="practice" class="practice-inline">Practice jobs</p>
            </header>

            <template v-if="jobsFinal.length">
              <section class="jobs-wire" aria-labelledby="jobs-wire-title">
                <div class="section-head">
                  <h2 id="jobs-wire-title">The wire</h2>
                  <p v-if="selectedJob" class="section-sub">
                    <StatusMark :shape="statusView(selectedJob.status).shape" :color="statusView(selectedJob.status).color" :size="20" />
                    {{ selectedJob.title }} · <b :style="{ color: statusView(selectedJob.status).color }">{{ statusView(selectedJob.status).word }}</b>
                  </p>
                </div>
                <WireRow :job="selectedJob" />
                <p class="wire-legend">
                  <span><i class="sw teal"></i> Finished</span>
                  <span><i class="sw yellow"></i> Working here now</span>
                  <span><i class="sw red"></i> Stopped here</span>
                </p>
              </section>

              <section class="jobs-pick" aria-labelledby="jobs-pick-title">
                <h2 id="jobs-pick-title">Pick a job to see its wire</h2>
                <div class="job-chips">
                  <button
                    v-for="job in jobsFinal"
                    :key="job.id"
                    type="button"
                    class="job-chip"
                    :class="{ on: job.id === selectedJobId }"
                    :aria-pressed="job.id === selectedJobId"
                    :style="{ '--c': statusView(job.status).color }"
                    @click="selectJob(job.id)"
                  >
                    <StatusMark :shape="statusView(job.status).shape" :color="statusView(job.status).color" :size="20" />
                    <span class="job-chip-title">{{ job.title }}</span>
                    <span class="job-chip-state">{{ statusView(job.status).word }}</span>
                  </button>
                </div>
              </section>

              <section class="jobs-needs" aria-labelledby="jobs-needs-title">
                <div class="section-head">
                  <h2 id="jobs-needs-title">Needs your yes</h2>
                  <button type="button" class="btn-soft" @click="go('approve')">Open the Approve card</button>
                </div>
                <p v-if="!needsJobs.length" class="empty-line">Nothing needs your yes right now.</p>
                <div v-else class="jobs-cards">
                  <JobCard
                    v-for="job in needsJobs"
                    :key="job.id"
                    :job="job"
                    :variant="card"
                    :picked="job.id === selectedJobId"
                    @select="selectJob"
                    @keep="onKeep"
                    @change="onChange"
                  />
                </div>
              </section>

              <section v-if="WorkPanel" class="jobs-workpanel" aria-label="Work panel">
                <component
                  :is="WorkPanel"
                  @run="forwardRun"
                  @stop="forwardStop"
                  @keep="onKeep"
                  @change="onChange"
                  @select="selectJob"
                  @approve="onApprove"
                  @edit="onEdit"
                  @cancel="onCancel"
                  @copy="onCopy"
                />
              </section>
            </template>
            <p v-else class="empty-line">No jobs yet. Your jobs will stand in the World on Home.</p>
          </template>

          <!-- ---------- FRIENDS ---------- -->
          <template v-else-if="page === 'friends'">
            <header class="page-head">
              <h1>Friends</h1>
              <p class="page-lead">Only truthful states: a friend is either not connected yet, or opens its own app. Nothing here pretends to be online.</p>
            </header>

            <section id="ai-list" class="people-list" tabindex="-1" aria-labelledby="ai-title">
              <h2 id="ai-title">AI friends</h2>
              <ul class="people-rows">
                <li v-for="(person, index) in people.aiFriends" :key="person.id" class="person-row">
                  <span class="person-badge" :class="`badge-${index % 5}`" aria-hidden="true">{{ person.badge }}</span>
                  <span class="person-text">
                    <strong class="person-name">{{ person.name }}</strong>
                    <span class="person-job">{{ person.job }}</span>
                  </span>
                  <span class="person-state" :style="{ color: person.state === 'Opens its own app' ? '#63CDC4' : '#C9CFEA' }">
                    <StatusMark
                      :shape="person.state === 'Opens its own app' ? 'arrow' : 'hollow'"
                      :color="person.state === 'Opens its own app' ? '#63CDC4' : '#C9CFEA'"
                      :size="22"
                    />
                    {{ person.state }}
                  </span>
                </li>
              </ul>
            </section>

            <section v-if="showAdmin && people.hands.length" id="hands-list" class="people-list" tabindex="-1" aria-labelledby="hands-title">
              <h2 id="hands-title">Hands</h2>
              <ul class="people-rows">
                <li v-for="(person, index) in people.hands" :key="person.id" class="person-row">
                  <span class="person-badge" :class="`badge-${(index + 2) % 5}`" aria-hidden="true">{{ person.badge }}</span>
                  <span class="person-text">
                    <strong class="person-name">{{ person.name }}</strong>
                    <span class="person-job">{{ person.job }}</span>
                  </span>
                  <span class="person-state" style="color: #63cdc4">
                    <StatusMark shape="arrow" color="#63CDC4" :size="22" />
                    {{ person.state }}
                  </span>
                </li>
              </ul>
            </section>
          </template>

          <!-- ---------- QUEUE ---------- -->
          <template v-else-if="page === 'queue'">
            <header class="page-head">
              <h1>Queue</h1>
              <p v-if="practice" class="practice-inline">Practice jobs</p>
            </header>

            <section class="queue-active" aria-labelledby="queue-active-title">
              <h2 id="queue-active-title">Now</h2>
              <template v-if="queue.active">
                <article class="queue-card" :style="{ '--c': statusView(queue.active.status).color }">
                  <header class="queue-head">
                    <h3>{{ queue.active.title }}</h3>
                    <span class="queue-state">
                      <StatusMark :shape="statusView(queue.active.status).shape" :color="statusView(queue.active.status).color" :size="24" />
                      {{ statusView(queue.active.status).word }}
                    </span>
                  </header>
                  <p v-if="queue.active.message" class="queue-msg">{{ queue.active.message }}</p>
                  <div class="queue-progress">
                    <div
                      class="queue-bar"
                      role="progressbar"
                      :aria-label="`${queue.active.title} progress`"
                      aria-valuemin="0"
                      aria-valuemax="100"
                      :aria-valuenow="Math.round(clampProgress(queue.active.progress) * 100)"
                    >
                      <span :style="{ width: `${clampProgress(queue.active.progress) * 100}%` }"></span>
                    </div>
                    <b>{{ Math.round(clampProgress(queue.active.progress) * 100) }}%</b>
                  </div>
                  <div v-if="queue.active.status === 'needs-ok'" class="queue-actions">
                    <button type="button" class="btn-soft" @click="go('approve')">Open the Approve card</button>
                  </div>
                </article>
              </template>
              <p v-else class="empty-line">Nothing is running right now.</p>
            </section>

            <section class="queue-waiting" aria-labelledby="queue-waiting-title">
              <h2 id="queue-waiting-title">Waiting</h2>
              <p v-if="!queue.waiting.length" class="empty-line">No jobs are waiting.</p>
              <ul v-else class="waiting-list">
                <li v-for="job in queue.waiting" :key="job.id" class="waiting-row">
                  <span class="waiting-next">
                    <StatusMark shape="dot" color="#C9CFEA" :size="20" />
                    Next
                  </span>
                  <strong>{{ job.title }}</strong>
                  <span v-if="job.message" class="waiting-msg">{{ job.message }}</span>
                </li>
              </ul>
            </section>
          </template>

          <!-- ---------- APPROVE ---------- -->
          <template v-else-if="page === 'approve'">
            <header class="page-head">
              <h1>Approve</h1>
              <p v-if="practice" class="practice-inline">Practice speech · sample prompt</p>
            </header>
            <div v-if="draftFinal" ref="approveBoxEl" class="approve-box">
              <ApproveCard
                :draft="draftFinal"
                :admin="showAdmin"
                :copy-note="copyNote"
                @approve="onApprove"
                @edit="onEdit"
                @cancel="onCancel"
                @copy="onCopy"
              />
            </div>
            <p v-else class="empty-line">No prompt is waiting for your yes.</p>
            <p v-if="!claudiaVisible && narrow" class="claudia-wait-note">Claudia waits out of the way while the Approve card is open.</p>
          </template>

          <!-- ---------- PICTURES ---------- -->
          <template v-else-if="page === 'pictures'">
            <header class="page-head">
              <h1>Pictures</h1>
              <p class="page-lead">Three looks of Claudia and four places in the live 3D World. All art here is original to Mission OS.</p>
            </header>

            <section aria-labelledby="pictures-looks-title">
              <h2 id="pictures-looks-title">Claudia's three looks</h2>
              <div class="look-gallery">
                <article v-for="id in LOOK_IDS" :key="id" class="look-card" :class="{ on: look === id }">
                  <img :src="`/claudia/looks/${id}.jpg`" :alt="`Claudia, ${LOOK_LABELS[id]} look`" draggable="false" />
                  <div class="look-card-body">
                    <h3>{{ LOOK_LABELS[id] }}</h3>
                    <p>{{ LOOK_SIGNS[id] }}</p>
                    <button type="button" class="btn-soft" :aria-pressed="look === id" @click="setLook(id)">
                      {{ look === id ? "Showing now" : "Show this look" }}
                    </button>
                  </div>
                </article>
              </div>
            </section>

            <section aria-labelledby="pictures-places-title">
              <h2 id="pictures-places-title">Four places</h2>
              <div class="place-gallery">
                <figure v-for="place in places" :key="place.id" class="place-card">
                  <img :src="place.img" :alt="place.name" draggable="false" />
                  <figcaption>{{ place.name }}</figcaption>
                </figure>
              </div>
            </section>
          </template>

          <section v-if="narrow && claudiaVisible && page !== 'home' && page !== 'approve'" class="claudia-card" aria-label="Claudia">
            <div class="claudia-card-text">
              <h2>Claudia</h2>
              <p class="claudia-card-line">{{ claudiaLine }}</p>
              <p class="claudia-card-hint">She stays in the page here so she never covers your buttons. Use the dock for her look, mute and motion.</p>
            </div>
            <div class="claudia-card-figure">
              <FloatingClaudia
                ref="claudiaRef"
                docked
                :interactive="false"
                :look="look"
                :speech="activeSpeech"
                :mood="talkMood"
                :sign-text="signText(activeSpeech, jobsFinal)"
                :motion="effectiveMotion"
                :muted="muted"
                :hidden="!claudiaVisible"
                :look-at="lookAt"
                @fps="(value) => (claudiaFps = value)"
              />
            </div>
          </section>
        </main>
      </div>

      <!-- Always in reach: Claudia controls -->
      <aside class="dock" aria-label="Claudia controls">
        <div class="dock-row">
          <button type="button" class="dock-btn" aria-label="Change her look" @click="changeLook">
            <span class="dock-long">Change her look</span><span class="dock-short">Look</span>
            <b>{{ LOOK_LABELS[look] }}</b>
          </button>
          <button type="button" class="dock-btn" :aria-pressed="muted" @click="toggleMute">
            {{ muted ? "Unmute" : "Mute" }}
          </button>
        </div>
        <div class="dock-row">
          <button
            type="button"
            class="dock-btn"
            :aria-pressed="claudiaHidden"
            :aria-label="claudiaHidden ? 'Show Claudia' : 'Hide Claudia'"
            :disabled="!claudiaVisible && !claudiaHidden"
            @click="toggleHide"
          >
            {{ claudiaHidden ? "Show Claudia" : "Hide" }}
          </button>
          <span class="dock-label">Talk mood</span>
          <button
            v-for="m in MOODS"
            :key="m"
            type="button"
            class="dock-btn mood-toggle"
            :aria-pressed="talkMood === m"
            @click="setTalkMood(m)"
          >
            {{ MOOD_LABELS[m] }}
          </button>
        </div>
        <button v-if="quality.offerLighter && look !== 'redhair'" type="button" class="dock-btn dock-lighter" @click="useLighterLook">
          Try the red-haired look. It is lighter on this PC.
        </button>
        <p v-if="!claudiaVisible && !claudiaHidden && page === 'approve' && narrow" class="dock-note">Claudia waits while the Approve card is open.</p>
      </aside>

      <FloatingClaudia
        v-if="!narrow"
        ref="claudiaRef"
        :look="look"
        :speech="activeSpeech"
        :mood="talkMood"
        :sign-text="signText(activeSpeech, jobsFinal)"
        :motion="effectiveMotion"
        :muted="muted"
        :hidden="!claudiaVisible"
        :look-at="lookAt"
        :avoid-rect="approveRect"
        @fps="(value) => (claudiaFps = value)"
      />

      <div class="sr-only" role="status" aria-live="polite">{{ announcement }}</div>
    </template>
  </div>
</template>

<style scoped>
.stage {
  position: relative;
  min-height: 100vh;
  color: #fbf6ea;
  isolation: isolate;
  font-family: var(--font-round, "Nunito", "Quicksand", ui-rounded, "Segoe UI", system-ui, sans-serif);
  font-size: 20px;
}
.stage-sea {
  position: fixed;
  inset: 0;
  z-index: 0;
}
.stage-frame {
  position: relative;
  z-index: 1;
  max-width: 1560px;
  margin: 0 auto;
  padding: 14px 22px 70px;
  display: grid;
  grid-template-columns: 216px minmax(0, 1fr);
  grid-template-areas:
    "top top"
    "nav main";
  column-gap: 20px;
  row-gap: 16px;
}
.stage-frame.with-strip {
  padding-right: 384px;
}
.stage-top {
  grid-area: top;
  position: sticky;
  top: 0;
  z-index: 30;
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  padding: 8px 12px;
  border-radius: 18px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
  box-shadow: 0 10px 26px rgba(3, 6, 20, 0.4);
}
.stage-brand {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  white-space: nowrap;
}
.brand-orb {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  background: radial-gradient(circle at 35% 32%, #fbf6ea, #f8bcc6 45%, #4470f2 100%);
  box-shadow: 0 0 12px rgba(248, 188, 198, 0.5);
}
.stage-brand strong {
  font-size: 22px;
  letter-spacing: 0.01em;
}
.brand-sub {
  font-size: 16px;
  color: #c9cfea;
  padding: 2px 10px;
  border-radius: 999px;
  background: #1a1e5c;
}
.stage-counter {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  flex: 1 1 auto;
}
.count-chip {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 10px;
  border-radius: 999px;
  background: #12173c;
  border: 2px solid rgba(251, 246, 234, 0.16);
  font-size: 17px;
  color: #e3e7f7;
  white-space: nowrap;
}
.count-chip b {
  font-size: 20px;
  color: #fbf6ea;
}
.count-chip.is-working {
  border-color: rgba(68, 112, 242, 0.7);
}
.count-chip.is-needs {
  border-color: rgba(246, 196, 83, 0.7);
}
.stage-top-right {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}
.practice-pill {
  padding: 4px 12px;
  border-radius: 999px;
  background: #1a1e5c;
  color: #f6c453;
  border: 1px solid rgba(246, 196, 83, 0.55);
  font-size: 16px;
  font-weight: 700;
  white-space: nowrap;
}
.chip-btn {
  min-height: 48px;
  padding: 8px 16px;
  border-radius: 999px;
  border: 2px solid rgba(251, 246, 234, 0.3);
  background: #1a1e5c;
  color: #fbf6ea;
  font: inherit;
  font-size: 18px;
  font-weight: 700;
  cursor: pointer;
}
.chip-btn[aria-pressed="true"] {
  background: #f8bcc6;
  color: #171a55;
  border-color: #f8bcc6;
}
.chip-btn:hover {
  border-color: #fbf6ea;
}

/* ---------- side menu ---------- */
.side-menu {
  grid-area: nav;
  display: flex;
  flex-direction: column;
  gap: 14px;
  align-self: start;
  position: sticky;
  top: 90px;
}
.side-group {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px;
  border-radius: 18px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.2);
}
.side-label {
  font-size: 16px;
  font-weight: 800;
  color: #f8bcc6;
  padding: 2px 8px;
  letter-spacing: 0.02em;
}
.nav-btn {
  display: flex;
  align-items: center;
  gap: 10px;
  min-height: 48px;
  padding: 8px 12px;
  border-radius: 14px;
  border: 2px solid transparent;
  background: transparent;
  color: #e3e7f7;
  font: inherit;
  font-size: 20px;
  font-weight: 700;
  cursor: pointer;
  text-align: left;
  white-space: nowrap;
}
.nav-btn:hover {
  border-color: rgba(251, 246, 234, 0.32);
  color: #fbf6ea;
}
.nav-btn.on {
  background: #1a1e5c;
  border-color: #f8bcc6;
  color: #fbf6ea;
}
.nav-btn.sub {
  font-weight: 600;
  font-size: 19px;
}
.nav-dot {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  border-radius: 50%;
  background: #12173c;
  border: 2px solid rgba(251, 246, 234, 0.28);
  font-size: 13px;
  font-weight: 800;
  color: #c9cfea;
  flex: none;
}
.nav-badge,
.nav-count {
  margin-left: auto;
  min-width: 28px;
  height: 28px;
  padding: 0 8px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 999px;
  background: #f6c453;
  color: #171a55;
  font-size: 16px;
  font-weight: 800;
}
.nav-count {
  background: #1a1e5c;
  color: #fbf6ea;
  border: 1px solid rgba(251, 246, 234, 0.3);
}

/* ---------- main ---------- */
.stage-main {
  grid-area: main;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 18px;
  padding-bottom: 40px;
}
.page-head {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 10px 14px;
}
.page-head h1 {
  margin: 0;
  font-size: clamp(30px, 3.4vw, 42px);
  color: #fbf6ea;
}
.page-lead {
  margin: 0;
  font-size: 20px;
  color: #d9def5;
  flex-basis: 100%;
}
.practice-note {
  margin: 0;
  padding: 10px 14px;
  border-radius: 14px;
  background: #0a0e22;
  border: 2px solid rgba(246, 196, 83, 0.55);
  color: #fbf6ea;
  font-size: 19px;
  line-height: 1.35;
}
.practice-note b {
  color: #f6c453;
}
.practice-inline {
  margin: 0;
  padding: 3px 12px;
  border-radius: 999px;
  background: #1a1e5c;
  border: 1px solid rgba(246, 196, 83, 0.55);
  color: #f6c453;
  font-size: 18px;
  font-weight: 700;
}
.stage-main h2 {
  margin: 0;
  font-size: 26px;
  color: #fbf6ea;
}
.section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}
.section-sub {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 20px;
  color: #e3e7f7;
}
.empty-line {
  margin: 0;
  padding: 16px 18px;
  border-radius: 16px;
  background: #0a0e22;
  border: 2px dashed rgba(251, 246, 234, 0.26);
  font-size: 20px;
  color: #d9def5;
}

/* ---------- home ---------- */
.mood-row,
.phone-look-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  padding: 10px 12px;
  border-radius: 16px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.2);
}
.row-label {
  font-size: 18px;
  font-weight: 800;
  color: #f8bcc6;
  margin-right: 4px;
}
.mood-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  padding: 6px 16px;
  border-radius: 999px;
  border: 2px solid rgba(251, 246, 234, 0.26);
  background: #141a4a;
  color: #fbf6ea;
  font: inherit;
  font-size: 20px;
  font-weight: 700;
  cursor: pointer;
}
.mood-btn:hover {
  border-color: #fbf6ea;
}
.mood-btn.on {
  border-color: #f8bcc6;
  background: #1a1e5c;
  box-shadow: 0 0 0 2px rgba(248, 188, 198, 0.3);
}
.mood-swatch {
  width: 22px;
  height: 22px;
  border-radius: 50%;
  border: 2px solid rgba(251, 246, 234, 0.6);
  flex: none;
}
.swatch-blue .mood-swatch {
  background: linear-gradient(180deg, #1c2f9e 0 55%, #4470f2 56% 100%);
}
.swatch-pink .mood-swatch {
  background: linear-gradient(180deg, #6a356e 0 55%, #f8bcc6 56% 100%);
}
.swatch-teal .mood-swatch {
  background: linear-gradient(180deg, #0b3b4a 0 55%, #63cdc4 56% 100%);
}
.phone-look-row {
  display: none;
}
.home-cards h2 {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
}
.card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
}
.picture-card {
  display: flex;
  flex-direction: column;
  padding: 0;
  border-radius: 22px;
  overflow: hidden;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.26);
  color: #fbf6ea;
  font: inherit;
  text-align: left;
  cursor: pointer;
}
.picture-card-img {
  display: block;
  aspect-ratio: 16 / 9;
  overflow: hidden;
  background: #12173c;
}
.picture-card-img img {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}
.picture-card-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  padding: 12px 16px 14px;
}
.picture-card-name {
  font-size: 28px;
  font-weight: 800;
  line-height: 1.1;
  color: #fbf6ea;
}
.picture-card-tag {
  padding: 4px 12px;
  border-radius: 999px;
  background: #1a1e5c;
  border: 1px solid rgba(251, 246, 234, 0.26);
  color: #c9cfea;
  font-size: 18px;
  font-weight: 700;
  white-space: nowrap;
}
.picture-card-tag.is-open {
  background: #f8bcc6;
  color: #171a55;
  border-color: #f8bcc6;
}
.picture-card.is-works {
  border-color: #f8bcc6;
}
.picture-card.is-works:hover {
  box-shadow: 0 0 0 3px rgba(248, 188, 198, 0.35);
}
.picture-card.is-later {
  cursor: not-allowed;
}
.picture-card.is-later .picture-card-img img {
  filter: grayscale(0.55) brightness(0.55) saturate(0.7);
}
.picture-card.is-later .picture-card-name {
  color: #c9cfea;
}

/* ---------- jobs ---------- */
.jobs-wire {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 16px;
  border-radius: 22px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
}
.wire-legend {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 18px;
  margin: 0;
  font-size: 18px;
  color: #c9cfea;
}
.wire-legend .sw {
  display: inline-block;
  width: 14px;
  height: 14px;
  border-radius: 50%;
  margin-right: 6px;
}
.sw.teal {
  background: #63cdc4;
}
.sw.yellow {
  background: #f6c453;
}
.sw.red {
  background: #ff8b78;
}
.jobs-pick,
.jobs-needs {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.job-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.job-chip {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  min-height: 48px;
  max-width: 100%;
  padding: 6px 14px;
  border-radius: 999px;
  border: 2px solid rgba(251, 246, 234, 0.24);
  background: #0f143a;
  color: #fbf6ea;
  font: inherit;
  font-size: 19px;
  cursor: pointer;
}
.job-chip :deep(.status-mark) {
  color: var(--c) !important;
}
.job-chip.on {
  border-color: var(--c);
  background: #1a1e5c;
  box-shadow: 0 0 0 2px color-mix(in srgb, var(--c) 40%, transparent);
}
.job-chip-title {
  font-weight: 700;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  max-width: 260px;
}
.job-chip-state {
  font-size: 17px;
  color: var(--c);
  font-weight: 700;
  white-space: nowrap;
}
.jobs-cards {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
  gap: 16px;
  align-items: start;
}
.btn-soft {
  min-height: 48px;
  padding: 8px 18px;
  border-radius: 999px;
  border: 2px solid rgba(251, 246, 234, 0.32);
  background: #1a1e5c;
  color: #fbf6ea;
  font: inherit;
  font-size: 20px;
  font-weight: 800;
  cursor: pointer;
}
.btn-soft:hover {
  border-color: #fbf6ea;
}

/* ---------- friends ---------- */
.people-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
  outline: none;
}
.people-rows {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.person-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px 16px;
  padding: 14px 16px;
  border-radius: 20px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
}
.person-badge {
  flex: none;
  width: 56px;
  height: 56px;
  border-radius: 50%;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 28px;
  font-weight: 800;
  color: #171a55;
  background: #63cdc4;
  border: 3px solid #fbf6ea;
}
.badge-0 {
  background: #63cdc4;
}
.badge-1 {
  background: #f6c453;
}
.badge-2 {
  background: #f8bcc6;
}
.badge-3 {
  background: #dcae7e;
}
.badge-4 {
  background: #c9cfea;
}
.person-text {
  display: flex;
  flex-direction: column;
  gap: 2px;
  flex: 1 1 220px;
  min-width: 0;
}
.person-name {
  font-size: 24px;
  color: #fbf6ea;
}
.person-job {
  font-size: 20px;
  color: #d9def5;
  line-height: 1.3;
}
.person-state {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  font-size: 20px;
  font-weight: 800;
  white-space: nowrap;
}

/* ---------- queue ---------- */
.queue-active,
.queue-waiting {
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.queue-card {
  display: flex;
  flex-direction: column;
  gap: 10px;
  padding: 18px;
  border-radius: 22px;
  background: #0a0e22;
  border: 3px solid var(--c);
}
.queue-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}
.queue-head h3 {
  margin: 0;
  font-size: 26px;
  color: #fbf6ea;
}
.queue-state {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  color: var(--c);
  font-weight: 800;
  font-size: 20px;
}
.queue-msg {
  margin: 0;
  font-size: 20px;
  color: #e3e7f7;
}
.queue-progress {
  display: flex;
  align-items: center;
  gap: 12px;
}
.queue-bar {
  flex: 1 1 auto;
  height: 20px;
  border-radius: 999px;
  background: #1a1e5c;
  border: 2px solid rgba(251, 246, 234, 0.22);
  overflow: hidden;
}
.queue-bar span {
  display: block;
  height: 100%;
  background: var(--c);
  border-radius: 999px;
}
.queue-progress b {
  font-size: 22px;
  min-width: 64px;
  text-align: right;
}
.queue-actions {
  display: flex;
  gap: 10px;
}
.waiting-list {
  margin: 0;
  padding: 0;
  list-style: none;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.waiting-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 14px;
  padding: 14px 16px;
  border-radius: 18px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
}
.waiting-next {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 12px;
  border-radius: 999px;
  background: #1a1e5c;
  color: #fbf6ea;
  font-size: 18px;
  font-weight: 800;
}
.waiting-row strong {
  font-size: 22px;
}
.waiting-msg {
  font-size: 19px;
  color: #c9cfea;
}

/* ---------- approve ---------- */
.approve-box {
  min-width: 0;
}
.claudia-wait-note {
  margin: 0;
  font-size: 19px;
  color: #c9cfea;
}

/* ---------- pictures ---------- */
.look-gallery {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.look-card {
  display: flex;
  flex-direction: column;
  border-radius: 22px;
  overflow: hidden;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
}
.look-card.on {
  border-color: #f8bcc6;
}
.look-card img {
  width: 100%;
  aspect-ratio: 4 / 5;
  object-fit: cover;
  background: #12173c;
  display: block;
}
.look-card-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px 16px 16px;
}
.look-card-body h3 {
  margin: 0;
  font-size: 24px;
}
.look-card-body p {
  margin: 0;
  font-size: 19px;
  color: #d9def5;
  line-height: 1.35;
  flex: 1 1 auto;
}
.place-gallery {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(210px, 1fr));
  gap: 14px;
  margin-top: 10px;
}
.place-card {
  margin: 0;
  border-radius: 20px;
  overflow: hidden;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
}
.place-card img {
  width: 100%;
  aspect-ratio: 16 / 10;
  object-fit: cover;
  display: block;
}
.place-card figcaption {
  padding: 10px 14px 12px;
  font-size: 22px;
  font-weight: 800;
  color: #fbf6ea;
}

/* ---------- iris wipe ---------- */
.iris-layer {
  position: fixed;
  inset: 0;
  z-index: 200;
  pointer-events: none;
}
.iris-wipe {
  position: absolute;
  inset: 0;
  background: radial-gradient(circle at 50% 50%, #1c2f9e 0%, #171a55 46%, #0a0e22 100%);
  animation: iris-open 700ms cubic-bezier(0.5, 0, 0.2, 1) forwards;
}
@keyframes iris-open {
  from {
    clip-path: circle(150% at 50% 50%);
  }
  to {
    clip-path: circle(0% at 50% 50%);
  }
}

/* ---------- dock: always in reach ---------- */
.dock {
  position: fixed;
  right: 16px;
  bottom: 20px;
  z-index: 45;
  width: 380px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 12px;
  border-radius: 20px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.24);
  box-shadow: 0 14px 34px rgba(3, 6, 20, 0.5);
}
.dock-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.dock-label {
  font-size: 16px;
  font-weight: 800;
  color: #f8bcc6;
  margin-right: 2px;
}
.dock-btn {
  min-height: 48px;
  padding: 6px 12px;
  border-radius: 999px;
  border: 2px solid rgba(251, 246, 234, 0.28);
  background: #141a4a;
  color: #fbf6ea;
  font: inherit;
  font-size: 17px;
  font-weight: 700;
  cursor: pointer;
  white-space: nowrap;
}
.dock-btn b {
  color: #f8bcc6;
  margin-left: 6px;
}
.dock-btn:hover {
  border-color: #fbf6ea;
}
.dock-btn[aria-pressed="true"] {
  background: #f8bcc6;
  color: #171a55;
  border-color: #f8bcc6;
}
.dock-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}
.dock-short {
  display: none;
}
.dock-lighter {
  white-space: normal;
  border-color: #63cdc4;
  color: #bff4ee;
  text-align: left;
}
.dock-note {
  margin: 0;
  font-size: 16px;
  color: #c9cfea;
  line-height: 1.3;
}

/* ---------- stream view ---------- */
.stream-wrap {
  position: fixed;
  inset: 0;
  z-index: 5;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 14px;
  padding: 20px 24px 30px;
}
.stream-caption {
  margin: 0;
  max-width: min(1180px, 92vw);
  padding: 14px 26px 16px;
  border-radius: 22px;
  background: rgba(10, 14, 34, 0.94);
  border: 3px solid #fbf6ea;
  color: #fbf6ea;
  font-size: clamp(28px, 3vw, 44px);
  font-weight: 700;
  line-height: 1.28;
  text-align: center;
  box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
}
.stage.is-stream {
  background: transparent;
}
.stage.is-bare :deep(.stream-caption) {
  background: rgba(10, 14, 34, 0.9);
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
  border: 0;
}

@media (prefers-reduced-motion: reduce) {
  .iris-wipe {
    display: none;
  }
}
:global(html[data-motion="off"]) .iris-wipe {
  display: none;
}

/* ---------- narrow screens: Claudia sits in the page, never over it ---------- */
.claudia-card {
  display: flex;
  align-items: center;
  gap: 16px;
  padding: 14px 16px;
  border-radius: 22px;
  background: #0a0e22;
  border: 2px solid rgba(251, 246, 234, 0.22);
  min-width: 0;
}
.claudia-card-text {
  flex: 1 1 160px;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.claudia-card-text h2 {
  margin: 0;
  font-size: 24px;
  color: #f8bcc6;
}
.claudia-card-line {
  margin: 0;
  font-size: 19px;
  line-height: 1.32;
  color: #fbf6ea;
  overflow-wrap: anywhere;
}
.claudia-card-hint {
  margin: 0;
  font-size: 16px;
  line-height: 1.3;
  color: #c9cfea;
}
.claudia-card-figure {
  flex: 0 0 auto;
  width: 210px;
  height: 264px;
}

/* ---------- tablet ---------- */
@media (max-width: 1279px) {
  .stage-frame,
  .stage-frame.with-strip {
    grid-template-columns: 196px minmax(0, 1fr);
    padding: 12px 16px 210px;
    padding-right: 16px;
    column-gap: 14px;
  }
  .look-gallery {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }
  .stage-main {
    padding-bottom: 0;
  }
}

/* ---------- phone: menu to the bottom ---------- */
@media (max-width: 760px) {
  .stage-frame,
  .stage-frame.with-strip {
    display: block;
    padding: 10px 10px 260px;
  }
  .stage-top {
    position: sticky;
    top: 4px;
    gap: 8px;
    padding: 8px 10px;
    border-radius: 16px;
  }
  .stage-brand strong {
    font-size: 20px;
  }
  .brand-sub {
    display: none;
  }
  .count-chip {
    font-size: 16px;
    padding: 4px 9px;
  }
  .count-chip b {
    font-size: 18px;
  }
  .practice-pill {
    display: none;
  }
  .chip-btn {
    min-height: 44px;
    font-size: 16px;
    padding: 6px 12px;
  }
  .side-menu {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    z-index: 60;
    flex-direction: row;
    align-items: stretch;
    gap: 6px;
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
    background: #0a0e22;
    border-top: 2px solid rgba(251, 246, 234, 0.24);
    overflow-x: auto;
    box-shadow: 0 -10px 24px rgba(3, 6, 20, 0.5);
  }
  .side-group {
    flex-direction: row;
    flex: none;
    padding: 0;
    border: 0;
    background: transparent;
    gap: 4px;
  }
  .side-label {
    display: none;
  }
  .nav-btn {
    min-height: 52px;
    padding: 6px 10px;
    font-size: 17px;
    gap: 6px;
  }
  .nav-btn.sub {
    font-size: 16px;
  }
  .nav-btn svg {
    width: 20px;
    height: 20px;
  }
  .nav-dot {
    width: 26px;
    height: 26px;
    font-size: 12px;
  }
  .nav-badge,
  .nav-count {
    min-width: 24px;
    height: 24px;
    font-size: 14px;
    padding: 0 6px;
  }
  .stage-main {
    padding-bottom: 0;
  }
  .claudia-card {
    padding: 10px 12px;
    gap: 10px;
  }
  .claudia-card-text h2 {
    font-size: 20px;
  }
  .claudia-card-line {
    font-size: 17px;
  }
  .claudia-card-hint {
    display: none;
  }
  .claudia-card-figure {
    width: 132px;
    height: 172px;
  }
  .card-grid {
    grid-template-columns: 1fr;
  }
  .phone-look-row {
    display: flex;
  }
  .look-gallery {
    grid-template-columns: 1fr;
  }
  .place-gallery {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .jobs-cards {
    grid-template-columns: 1fr;
  }
  .job-chip-title {
    max-width: 150px;
  }
  .dock {
    left: 58px;
    right: 6px;
    bottom: calc(68px + env(safe-area-inset-bottom, 0px));
    width: auto;
    padding: 6px;
    gap: 5px;
    border-radius: 16px;
  }
  .stage-brand {
    order: 1;
  }
  .stage-top-right {
    order: 2;
    margin-left: auto;
  }
  .stage-counter {
    order: 3;
    flex-basis: 100%;
  }
  .count-chip {
    font-size: 15px;
    padding: 3px 8px;
    gap: 4px;
  }
  .count-chip b {
    font-size: 17px;
  }
  .count-chip :deep(.status-mark) {
    width: 16px;
    height: 16px;
  }
  .dock-row {
    gap: 5px;
  }
  .dock-btn {
    min-height: 44px;
    padding: 4px 10px;
    font-size: 16px;
  }
  .dock-long {
    display: none;
  }
  .dock-short {
    display: inline;
  }
  .dock-label {
    font-size: 14px;
  }
  .stream-caption {
    font-size: 26px;
    padding: 12px 16px 14px;
    border-width: 2px;
  }
  .stream-wrap {
    padding: 12px 12px 22px;
  }
  .picture-card-name {
    font-size: 24px;
  }
}
</style>
