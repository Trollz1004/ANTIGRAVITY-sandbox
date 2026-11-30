<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { appState, redact } from "../store";
import {
  BOARDROOM_SEATS,
  DEMO_PROPOSALS,
  decide,
  humanTieBreakBallot,
  seatAdapter,
  tally,
} from "../../../hermes-router/src/boardroom";
import type { SeatBallot, SeatId } from "../../../hermes-router/src/boardroom";

const aiSeats = BOARDROOM_SEATS.filter((seat) => seat.kind === "ai");
const humanSeat = BOARDROOM_SEATS.find((seat) => seat.kind === "human")!;

const proposalId = ref(DEMO_PROPOSALS[0].id);
const ballots = ref<SeatBallot[]>([]);
const humanVote = ref<"green" | "red" | null>(null);
const running = ref(false);

const proposal = computed(() => DEMO_PROPOSALS.find((entry) => entry.id === proposalId.value)!);
const counted = computed(() => tally(ballots.value));
const decision = computed(() =>
  decide(
    counted.value,
    humanVote.value ? { seatId: "joshua-human", vote: humanVote.value, operatorConfirmed: true } : undefined,
  ),
);

const humanBallot = computed(() => (humanVote.value ? humanTieBreakBallot(humanVote.value, true) : null));

const decisionBadge = computed(() => {
  switch (decision.value.status) {
    case "green":
      return "pass";
    case "red":
      return "fail";
    case "awaiting-human":
      return "warn";
    default:
      return "info";
  }
});

async function runDemo() {
  running.value = true;
  humanVote.value = null;
  const results = await Promise.all(
    aiSeats.map((seat) =>
      seatAdapter(seat.id, "demo", proposalId.value).vote({ proposal: proposal.value, motion: appState.motion }),
    ),
  );
  ballots.value = results;
  running.value = false;
}

function ballotFor(seatId: SeatId): SeatBallot | null {
  return ballots.value.find((ballot) => ballot.seatId === seatId) ?? null;
}

function lightClass(vote: string | undefined) {
  return vote ?? "none";
}

onMounted(runDemo);
watch(proposalId, runDemo);
</script>

<template>
  <section>
    <h1 class="anim-enter">ClawX boardroom — 7 seats, one human tie-breaker</h1>
    <p class="hint anim-enter">
      Six AI seats vote through their own official lane; seat 7 is the sole human authority and the only
      tie-breaker. The deck below is a <strong>simulation</strong>: no provider is called, no key is read and no
      ballot leaves this page.
    </p>

    <div class="report-error anim-enter" style="margin-top: 14px; border-color: rgba(255, 196, 77, 0.55); background: rgba(255, 196, 77, 0.08); color: var(--warn)">
      <strong>DEMO VOTE SIMULATION MODE</strong>
      <div style="color: var(--text-soft); margin-top: 6px">
        Deterministic scripted ballots. Every adapter below reports <span class="mono">transport: "demo"</span>;
        asking the same seat for a live adapter throws <span class="mono">AdapterNotWiredError</span> instead of
        quietly falling back to a demo or to another seat's lane.
      </div>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <div>
          <h3>Proposal on the table</h3>
          <div class="meta">Demo scripts are fixed per proposal so the tally is reproducible.</div>
        </div>
        <span class="badge info">{{ counted.cast }}/6 AI ballots</span>
      </header>
      <select v-model="proposalId" aria-label="Demo proposal">
        <option v-for="entry in DEMO_PROPOSALS" :key="entry.id" :value="entry.id">{{ entry.title }}</option>
      </select>
      <p style="margin: 0"><strong>{{ proposal.question }}</strong></p>
      <p class="hint" style="margin: 0">{{ redact(proposal.context) }}</p>
      <div class="pill-row">
        <button class="btn primary" :disabled="running" @click="runDemo">
          {{ running ? "Running demo vote…" : "Run demo vote" }}
        </button>
        <button class="btn" :disabled="decision.status !== 'awaiting-human'" @click="humanVote = null">
          Clear seat 7
        </button>
      </div>
    </div>

    <div class="grid cols-3" style="margin-top: 18px">
      <article v-for="seat in aiSeats" :key="seat.id" class="seat anim-enter">
        <div class="seat-head">
          <div>
            <div class="seat-no">SEAT {{ seat.seat }}</div>
            <h3>{{ seat.modelLabel }}</h3>
          </div>
          <span class="vote-light" :class="lightClass(ballotFor(seat.id)?.vote)">
            {{ ballotFor(seat.id)?.vote ?? "no ballot" }}
          </span>
        </div>
        <div class="meta mono">{{ seat.lane.id }} · {{ seat.lane.model }}</div>
        <p style="margin: 0; font-size: 0.9rem">
          {{ ballotFor(seat.id) ? redact(ballotFor(seat.id)!.rationale) : "Waiting for a ballot." }}
        </p>
        <div class="pill-row">
          <span class="badge warn">demo</span>
          <span class="badge fail">live: not wired</span>
        </div>
      </article>

      <article class="seat anim-enter" style="border-color: rgba(127, 212, 255, 0.5)">
        <div class="seat-head">
          <div>
            <div class="seat-no">SEAT 7 · SOLE HUMAN AUTHORITY</div>
            <h3>{{ humanSeat.name }}</h3>
          </div>
          <span class="vote-light" :class="humanVote ?? 'none'">{{ humanVote ?? "reserved" }}</span>
        </div>
        <div class="meta mono">{{ humanSeat.lane.id }} · no credential · tie-breaker only</div>
        <p style="margin: 0; font-size: 0.9rem">
          {{ humanBallot ? redact(humanBallot.rationale) : "Seat 7 cannot be automated: no demo adapter exists for it." }}
        </p>
        <div class="pill-row">
          <button class="btn" :disabled="decision.status !== 'awaiting-human'" @click="humanVote = 'green'">
            Cast tie-break: GREEN (demo)
          </button>
          <button class="btn danger" :disabled="decision.status !== 'awaiting-human'" @click="humanVote = 'red'">
            Cast tie-break: RED (demo)
          </button>
        </div>
        <p class="hint" style="margin: 0">
          Buttons stay disabled unless the six AI seats tie. A confirmed tie-break is recorded with
          <span class="mono">humanConfirmed: true</span>; a clear majority cannot be overridden.
        </p>
      </article>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <div>
          <h3>Red / green light tally</h3>
          <div class="meta">Only the six AI ballots count; abstentions are kept visible.</div>
        </div>
        <span class="badge" :class="decisionBadge">{{ decision.status }}</span>
      </header>
      <div class="grid cols-3" style="gap: 12px">
        <div class="stat pass"><b>{{ counted.green }}</b><span>green lights</span></div>
        <div class="stat fail"><b>{{ counted.red }}</b><span>red lights</span></div>
        <div class="stat warn"><b>{{ counted.abstain }}</b><span>abstentions</span></div>
      </div>
      <p style="margin: 0"><strong>{{ redact(decision.reason) }}</strong></p>
      <dl class="kv">
        <dt>Human tie-break needed</dt>
        <dd>{{ decision.humanTieBreakRequired ? "yes — seat 7" : "no" }}</dd>
        <dt>Tie-break used</dt>
        <dd>{{ decision.tieBreakUsed ? "yes" : "no" }}</dd>
        <dt>Live transport</dt>
        <dd class="mono">not wired for any seat</dd>
      </dl>
    </div>

    <div class="card anim-enter" style="margin-top: 18px">
      <header>
        <h3>Adapter contracts — one official lane per seat</h3>
        <span class="badge info">{{ BOARDROOM_SEATS.length }} lanes</span>
      </header>
      <div class="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Seat</th>
              <th>Lane</th>
              <th>Provider</th>
              <th>API</th>
              <th>Model</th>
              <th>Credential name</th>
              <th>Transport</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="seat in BOARDROOM_SEATS" :key="seat.id">
              <td class="mono">{{ seat.seat }} · {{ seat.name }}</td>
              <td class="mono">{{ seat.lane.id }}</td>
              <td>{{ seat.lane.product }}</td>
              <td class="mono">{{ seat.lane.api }}</td>
              <td class="mono">{{ seat.lane.model }}</td>
              <td class="mono">{{ seat.lane.envVar ?? "none (human)" }}</td>
              <td>
                <span class="badge" :class="seat.kind === 'human' ? 'info' : 'fail'">
                  {{ seat.kind === "human" ? "human console" : "not wired" }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint" style="margin: 0">
        Contracts live in <span class="mono">services/hermes-router/src/boardroom.ts</span> and are covered by
        <span class="mono">node --test services/hermes-router/src/boardroom.test.ts</span>. Credential columns are
        environment-variable <em>names</em>; no value is read, stored or displayed.
      </p>
    </div>
  </section>
</template>
