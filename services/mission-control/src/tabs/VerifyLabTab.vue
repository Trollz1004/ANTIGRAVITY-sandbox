<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from "vue";
import { appState, redact } from "../store";

interface TraceStep {
  action: string | null;
  state: Record<string, string>;
}

const report = computed(() => appState.reports.everystate ?? {});
const runs = computed<any[]>(() => report.value.runs ?? []);
const activeRunId = ref("store");
const activeRun = computed(() => runs.value.find((run) => run.id === activeRunId.value) ?? runs.value[0]);
const step = ref(0);
let timer: number | null = null;

const trace = computed<TraceStep[]>(() => activeRun.value?.trace ?? []);

const lockedExit = computed<number | null>(() => {
  const run = runs.value.find(
    (entry: any) => /MemoryDispatchLock\.tla/.test(String(entry.command)) && !/Buggy/.test(String(entry.command)),
  );
  return run?.exitCode ?? null;
});

function selectRun(id: string) {
  stopPlay();
  activeRunId.value = id;
  step.value = 0;
}

function play() {
  stopPlay();
  step.value = 0;
  timer = window.setInterval(() => {
    if (step.value >= trace.value.length - 1) stopPlay();
    else step.value += 1;
  }, 900);
}

function stopPlay() {
  if (timer !== null) window.clearInterval(timer);
  timer = null;
}

onBeforeUnmount(stopPlay);

/* ---------- live check ---------- */
type LiveResult = {
  spec: string;
  label: string;
  command: string;
  exitCode: number | null;
  durationMs: number;
  result: any;
  stdoutTail: string;
  stderrTail: string;
  error?: string;
};

const spec = ref<"buggy" | "fixed" | "store" | "counter">("buggy");
const running = ref(false);
const live = ref<LiveResult | null>(null);
const liveError = ref<string | null>(null);

async function runCheck() {
  running.value = true;
  liveError.value = null;
  try {
    const response = await fetch("/api/tla-check", {
      method: "POST",
      headers: { "content-type": "application/json", "X-Mission-OS": "window-cards" },
      body: JSON.stringify({ spec: spec.value }),
    });
    const payload = await response.json();
    if (!response.ok) {
      liveError.value = payload.error ?? `HTTP ${response.status}`;
      live.value = null;
    } else {
      live.value = payload as LiveResult;
    }
  } catch (error) {
    liveError.value = (error as Error).message;
  } finally {
    running.value = false;
  }
}

const liveVerdict = computed(() => {
  const value = live.value;
  if (!value) return null;
  const status = value.result?.status ?? "unknown";
  if (status === "ok") return { cls: "pass", text: `ok — exit ${value.exitCode}` };
  if (status === "invariant") return { cls: "fail", text: `${value.result?.name} violated — exit ${value.exitCode}` };
  if (status === "deadlock") return { cls: "warn", text: `deadlock — exit ${value.exitCode}` };
  return { cls: "warn", text: `${status} — exit ${value.exitCode}` };
});

const specSource = `---- MODULE MemoryDispatchLock ----
EXTENDS Naturals
CONSTANT Lanes
VARIABLES rev, pc, owner

Init == rev = 0 /\\ pc = [l \\in Lanes |-> "wait"] /\\ owner = "nobody"

Acquire(l) == /\\ pc[l] = "wait"
              /\\ owner = "nobody"
              /\\ owner' = l
              /\\ pc' = [pc EXCEPT ![l] = "hold"]
              /\\ UNCHANGED rev

Commit(l) == /\\ pc[l] = "hold"
             /\\ owner = l
             /\\ rev' = rev + 1
             /\\ pc' = [pc EXCEPT ![l] = "done"]
             /\\ owner' = "nobody"

Next == \\E l \\in Lanes : Acquire(l) \\/ Commit(l)

MutualExclusion == owner /= "nobody" => pc[owner] = "hold"
NoLostUpdates == (\\A l \\in Lanes : pc[l] = "done") => rev = 2
====`;
</script>

<template>
  <section>
    <h1 class="anim-enter">Formal verification lab</h1>
    <p class="hint anim-enter">
      Every trace below came out of the real <span class="mono">everystate 0.4.2</span> CLI on 2026-11-29. The
      button at the bottom runs it again, live, from this panel.
    </p>

    <div class="pill-row anim-enter" style="margin-top: 14px">
      <button
        v-for="run in runs"
        :key="run.id"
        class="chip"
        :aria-pressed="activeRunId === run.id"
        @click="selectRun(run.id)"
      >
        {{ run.label }}
      </button>
    </div>

    <div class="grid cols-2" style="margin-top: 16px">
      <div class="card anim-enter">
        <header>
          <h3>Counterexample replay</h3>
          <span class="badge" :class="activeRun?.exitCode === 0 ? 'pass' : 'fail'">exit {{ activeRun?.exitCode }}</span>
        </header>
        <p style="margin: 0">{{ activeRun?.label }}</p>
        <dl class="kv">
          <dt>status</dt><dd class="mono">{{ activeRun?.status }}</dd>
          <dt>invariant</dt><dd class="mono">{{ activeRun?.invariant ?? "—" }}</dd>
          <dt>states</dt><dd class="mono">{{ activeRun?.generated }} generated / {{ activeRun?.distinct }} distinct</dd>
          <dt>depth</dt><dd class="mono">{{ activeRun?.depth }}</dd>
        </dl>
        <div class="pill-row">
          <button class="btn" :disabled="trace.length === 0" @click="play">▶ Replay trace</button>
          <button class="btn" :disabled="timer === null" @click="stopPlay">■ Stop</button>
        </div>
        <p class="hint" style="margin: 0">{{ activeRun?.interpretation }}</p>
      </div>

      <div class="card anim-enter anim-delay-1">
        <header>
          <h3>State {{ trace.length ? step + 1 : 0 }} / {{ trace.length }}</h3>
          <span class="badge info">{{ trace[step]?.action ?? "initial" }}</span>
        </header>
        <div v-if="trace.length === 0" class="badge pass">No trace — the invariant held in every reachable state.</div>
        <template v-else>
          <input
            type="range"
            min="0"
            :max="Math.max(trace.length - 1, 0)"
            :value="step"
            style="width: 100%; min-height: 44px"
            @input="step = Number(($event.target as HTMLInputElement).value)"
          />
          <table>
            <thead><tr><th>Variable</th><th>Value</th></tr></thead>
            <tbody>
              <tr v-for="(value, key) in trace[step]?.state" :key="key">
                <td class="mono">{{ key }}</td>
                <td class="mono">{{ value }}</td>
              </tr>
            </tbody>
          </table>
        </template>
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <div>
          <h3>Run the TLA+ check live</h3>
          <div class="meta">Shells out to the real everystate binary through the dev server — no simulation.</div>
        </div>
        <span class="badge info">/api/tla-check</span>
      </header>
      <div class="grid cols-2" style="gap: 12px; align-items: end">
        <label style="display: block">
          <span class="hint">Spec</span>
          <select v-model="spec">
            <option value="buggy">MemoryDispatchLockBuggy — expect NoLostUpdates violated</option>
            <option value="fixed">MemoryDispatchLock — expect ok</option>
            <option value="store">examples/Store.tla — expect NoLostUpdates violated</option>
            <option value="counter">examples/Counter.tla — expect NeverFour violated</option>
          </select>
        </label>
        <button class="btn primary" :disabled="running" @click="runCheck">
          {{ running ? "Verifying…" : "▶ Run TLA+ Check" }}
        </button>
      </div>

      <div v-if="running" class="loader-bar" style="margin-top: 14px" aria-hidden="true"></div>
      <div v-if="liveError" class="report-error" style="margin-top: 14px">{{ redact(liveError) }}</div>

      <div v-if="live" style="margin-top: 14px">
        <div class="pill-row" style="margin-bottom: 10px">
          <span v-if="liveVerdict" class="badge" :class="liveVerdict.cls">{{ liveVerdict.text }}</span>
          <span class="badge info">{{ live.durationMs }} ms</span>
          <span class="badge info">{{ live.result?.distinct ?? "—" }} distinct states</span>
        </div>
        <pre style="max-height: 260px">{{ redact(live.command + "\n\n" + JSON.stringify(live.result, null, 2)) }}</pre>
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <h3>specs/MemoryDispatchLock.tla</h3>
        <span class="badge" :class="lockedExit === 0 ? 'pass' : 'fail'">verified: exit {{ lockedExit ?? "—" }}</span>
      </header>
      <pre style="max-height: 330px">{{ specSource }}</pre>
      <p class="hint" style="margin: 0">
        The failing twin is <span class="mono">specs/MemoryDispatchLockBuggy.tla</span>: same lanes, but each lane
        snapshots and writes without the lock, so both write <span class="mono">rev = 1</span> and one lane's
        unpushed file revision is lost. everystate reports exit 12 with that 5-step trace.
      </p>
    </div>
  </section>
</template>
