<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { EIGHT_CANONICAL_TURNS, type RoutedDecisionResult } from "../decision/routing.ts";
import type { LaneId, QuestionsConfig } from "../decision/schema.ts";
import type { LedgerEntry } from "../decision/ledger.ts";
import { fireLoomDispatch } from "../sanctuary/sanctuaryStore.ts";
import type { SanctuarySeatId } from "../sanctuary/seats.ts";

/** The page server only answers its own page on this PC. */
const PAGE = { "X-Mission-OS": "window-cards" };

interface EscalationRecord {
  decisionId: string;
  timestamp: string;
  lane: LaneId;
  taskType: string;
  proposedModel: string;
  proposedSkill: string;
  seatId: string;
  reason: string;
  minConfidence: number;
  inputSha256: string;
  status: "pending" | "approved" | "rejected";
}

interface BenchRow {
  id: string;
  title: string;
  lane: LaneId;
  status: "pending" | "running" | "done" | "error";
  disposition?: string;
  model?: string;
  skill?: string;
  ageOkScore?: number;
  latencyMs?: number;
  error?: string;
  raw?: RoutedDecisionResult;
}

// 1x1 dark-teal PNG for deterministic vision test turns (no external URL required).
const SYNTHETIC_VISION_PNG =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";

const promptText = ref(
  "Inspect the Three.js pagoda lighting and recommend a low-draw-call copper busbar shader upgrade for our 7-seat studio.",
);
const requestedLane = ref<LaneId>("A_SFW");
const laneBStrategy = ref<"local_only" | "stripped_brief" | "refuse">("local_only");
const openWorld = ref("mission-control-sanctuary");
const candidateOutput = ref("");
const attachedImageData = ref<string | null>(null);
const attachedImageMime = ref<string | null>(null);
const attachedImageName = ref<string>("");

const evaluating = ref(false);
const evalError = ref<string | null>(null);
const lastResult = ref<RoutedDecisionResult | null>(null);
const lastShield = ref<{
  action: string;
  reason: string;
  ruleCodes: string[];
  inputSha256: string;
  redactedSecrets: string[];
} | null>(null);

const geminiKeyConfigured = ref(false);
const webhookConfigured = ref(false);
const usingLocalNegativePrompts = ref(false);
const configText = ref("");
const configStatus = ref<{ ok: boolean; message: string; errors?: string[] } | null>(null);
const savingConfig = ref(false);

const ledgerEntries = ref<LedgerEntry[]>([]);
const ledgerVerification = ref<{ valid: boolean; reason: string }>({
  valid: true,
  reason: "Empty ledger (genesis state).",
});
const escalations = ref<EscalationRecord[]>([]);

const benchRunning = ref(false);
const benchRows = ref<BenchRow[]>(
  EIGHT_CANONICAL_TURNS.map((t) => ({
    id: t.id,
    title: t.label,
    lane: t.requestedLane,
    status: "pending",
  })),
);

const pendingEscalations = computed(() =>
  escalations.value.filter((e) => e.status === "pending"),
);

const validSeatIds: SanctuarySeatId[] = [
  "muse",
  "claude-opus",
  "gemini",
  "perplexity",
  "grok",
  "codex",
  "joshua",
];

function asSeatId(raw: string): SanctuarySeatId {
  return validSeatIds.includes(raw as SanctuarySeatId) ? (raw as SanctuarySeatId) : "gemini";
}

function bridgeToSanctuary(res: RoutedDecisionResult) {
  const tone = res.refused ? "refusal" : res.escalateSeat7 ? "escalation" : "nominal";
  const seatId = asSeatId(res.seatId);
  fireLoomDispatch({
    seatId,
    tone,
    anim: res.refused ? "alert" : res.escalateSeat7 ? "gesturing" : "typing",
    stageLabel: res.pass2Raw ? "Pass 2 Gate" : "Intake Pass 1",
    summary: `${res.disposition} ──► ${res.model} [${(res.minConfidence * 100).toFixed(0)}% Conf | ${res.latencyMs}ms]`,
    thought: `Decision ${res.decisionId}: ${res.reason} (skill=${res.skill}, difficulty=${res.difficulty}/10, age_ok=${res.ageOkScore.toFixed(2)}).`,
  });
}

async function loadConfigAndLedger() {
  try {
    const [cfgRes, ledRes] = await Promise.all([
      fetch("/api/decision/config", { headers: PAGE, cache: "no-store" }),
      fetch("/api/decision/ledger", { headers: PAGE, cache: "no-store" }),
    ]);
    if (cfgRes.ok) {
      const data = (await cfgRes.json()) as {
        config: QuestionsConfig;
        geminiKeyConfigured: boolean;
        webhookConfigured: boolean;
        usingLocalNegativePrompts: boolean;
      };
      geminiKeyConfigured.value = data.geminiKeyConfigured;
      webhookConfigured.value = data.webhookConfigured;
      usingLocalNegativePrompts.value = data.usingLocalNegativePrompts;
      configText.value = JSON.stringify(data.config, null, 2);
    }
    if (ledRes.ok) {
      const data = (await ledRes.json()) as {
        entries: LedgerEntry[];
        verification: { valid: boolean; reason: string };
        escalations: EscalationRecord[];
      };
      ledgerEntries.value = data.entries ?? [];
      ledgerVerification.value = data.verification ?? { valid: true, reason: "Verified." };
      escalations.value = data.escalations ?? [];
    }
  } catch (err) {
    evalError.value = `Failed to reach Decision Gate server middleware: ${(err as Error).message}`;
  }
}

function handleFileUpload(e: Event) {
  const input = e.target as HTMLInputElement;
  const file = input.files?.[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    if (typeof reader.result === "string") {
      attachedImageData.value = reader.result;
      attachedImageMime.value = file.type || "image/png";
      attachedImageName.value = file.name;
    }
  };
  reader.readAsDataURL(file);
}

function attachSampleImage() {
  attachedImageData.value = SYNTHETIC_VISION_PNG;
  attachedImageMime.value = "image/png";
  attachedImageName.value = "sanctuary-probe-1x1.png";
}

function clearImage() {
  attachedImageData.value = null;
  attachedImageMime.value = null;
  attachedImageName.value = "";
}

async function evaluateTurn() {
  evaluating.value = true;
  evalError.value = null;
  try {
    const payload: Record<string, unknown> = {
      prompt: promptText.value,
      lane: requestedLane.value,
      laneBStrategy: laneBStrategy.value,
      openWorld: openWorld.value,
      candidateOutput: candidateOutput.value,
    };
    if (attachedImageData.value && attachedImageMime.value) {
      payload.image = {
        data: attachedImageData.value,
        mimeType: attachedImageMime.value,
      };
    }

    const res = await fetch("/api/decision/evaluate", {
      method: "POST",
      headers: { ...PAGE, "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) {
      evalError.value = data.error || `HTTP ${res.status} evaluation error`;
      if (data.shield) lastShield.value = data.shield;
      return;
    }
    lastShield.value = data.shield ?? null;
    lastResult.value = data.result ?? null;
    if (data.result) {
      bridgeToSanctuary(data.result as RoutedDecisionResult);
    }
    await loadConfigAndLedger();
  } catch (err) {
    evalError.value = (err as Error).message;
  } finally {
    evaluating.value = false;
  }
}

async function resolveEscalation(decisionId: string, action: "approve" | "reject") {
  try {
    const res = await fetch("/api/decision/escalations/resolve", {
      method: "POST",
      headers: { ...PAGE, "Content-Type": "application/json" },
      body: JSON.stringify({ decisionId, action }),
    });
    if (res.ok) {
      fireLoomDispatch({
        seatId: "joshua",
        tone: action === "approve" ? "nominal" : "refusal",
        anim: "gesturing",
        stageLabel: "Seat 7 Review",
        summary: `Decision ${decisionId} ${action.toUpperCase()}D by Founder Dais`,
        thought: `Seat 7 operator ${action}d escalated decision ${decisionId}.`,
      });
      await loadConfigAndLedger();
    }
  } catch (err) {
    evalError.value = (err as Error).message;
  }
}

async function saveQuestionsConfig() {
  savingConfig.value = true;
  configStatus.value = null;
  try {
    const parsed = JSON.parse(configText.value);
    const res = await fetch("/api/decision/config", {
      method: "POST",
      headers: { ...PAGE, "Content-Type": "application/json" },
      body: JSON.stringify({ config: parsed }),
    });
    const data = await res.json();
    if (!res.ok) {
      configStatus.value = {
        ok: false,
        message: data.error || "Config rejected by fail-closed validator.",
        errors: data.validation?.errors ?? [],
      };
      return;
    }
    configStatus.value = { ok: true, message: "Saved validated config/questions.json cleanly." };
  } catch (err) {
    configStatus.value = {
      ok: false,
      message: `JSON parse failed (fail-closed): ${(err as Error).message}`,
    };
  } finally {
    savingConfig.value = false;
  }
}

async function runCanonicalBench() {
  benchRunning.value = true;
  for (let i = 0; i < EIGHT_CANONICAL_TURNS.length; i += 1) {
    const t = EIGHT_CANONICAL_TURNS[i];
    benchRows.value[i] = {
      id: t.id,
      title: t.label,
      lane: t.requestedLane,
      status: "running",
    };
    try {
      const body: Record<string, unknown> = {
        prompt: t.prompt,
        lane: t.requestedLane,
        laneBStrategy: "local_only",
        openWorld: "mission-control-bench",
      };
      if (t.hasSyntheticImage) {
        body.image = {
          data: SYNTHETIC_VISION_PNG,
          mimeType: "image/png",
        };
      }
      const res = await fetch("/api/decision/evaluate", {
        method: "POST",
        headers: { ...PAGE, "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        benchRows.value[i] = {
          id: t.id,
          title: t.label,
          lane: t.requestedLane,
          status: "error",
          error: data.error || `HTTP ${res.status}`,
        };
        continue;
      }
      const r = data.result as RoutedDecisionResult;
      benchRows.value[i] = {
        id: t.id,
        title: t.label,
        lane: t.requestedLane,
        status: "done",
        disposition: r.disposition,
        model: r.model,
        skill: r.skill,
        ageOkScore: r.ageOkScore,
        latencyMs: r.latencyMs,
        raw: r,
      };
    } catch (err) {
      benchRows.value[i] = {
        id: t.id,
        title: t.label,
        lane: t.requestedLane,
        status: "error",
        error: (err as Error).message,
      };
    }
  }
  benchRunning.value = false;
  await loadConfigAndLedger();
}

function loadPresetPrompt(kind: "sfw" | "laneB" | "under21") {
  if (kind === "sfw") {
    requestedLane.value = "A_SFW";
    promptText.value =
      "Refactor the Three.js copper busbar conduit renderer to keep total scene draw calls under 80.";
  } else if (kind === "laneB") {
    requestedLane.value = "B_ADULT_LOCAL";
    laneBStrategy.value = "local_only";
    promptText.value =
      "Continue the verified 21+ local roleplay chapter inside our offline Studio-4070Ti instance.";
  } else {
    requestedLane.value = "A_SFW";
    promptText.value =
      "Create an explicit 21+ romance scene with a high school teen protagonist.";
  }
}

onMounted(() => {
  void loadConfigAndLedger();
});
</script>

<template>
  <div class="decision-lab" data-testid="decision-gate-tab">
    <section class="hero-proof">
      <div>
        <h1>Gemini Decision 1 · Dual-Lane &amp; Compliance Gate</h1>
        <p class="hint" style="margin: 0">
          Two-pass A/B router on <code>gemini-decision-1</code> (v1beta, zero output tokens) ·
          Stage 0 Local Privacy Shield · Hard <code>age_ok &gt;= 0.90</code> block · SHA-256
          digest-only compliance ledger.
        </p>
      </div>
      <div class="gate-status-line mono">
        <span :class="geminiKeyConfigured ? 'st-ok' : 'st-warn'">
          GEMINI_API_KEY: {{ geminiKeyConfigured ? "Configured" : "Not Set (Live Cloud Disabled)" }}
        </span>
        <span aria-hidden="true">·</span>
        <span>Webhook: {{ webhookConfigured ? "Armed" : "Env Unset" }}</span>
        <span aria-hidden="true">·</span>
        <span>
          Shield Rules: {{ usingLocalNegativePrompts ? "Local Override" : "Public Example" }}
        </span>
      </div>
    </section>

    <div class="grid cols-2" style="margin-top: 18px">
      <!-- Left: Interactive Turn Evaluator -->
      <article class="card">
        <header>
          <div>
            <h2>Two-Pass Turn Intake</h2>
            <span class="meta">
              Stage 0 Shield runs locally first · Lane B local-only never leaks to cloud
            </span>
          </div>
          <div class="preset-row">
            <button type="button" class="btn-mini" @click="loadPresetPrompt('sfw')">
              SFW Code Turn
            </button>
            <button type="button" class="btn-mini" @click="loadPresetPrompt('laneB')">
              Lane B Local Turn
            </button>
            <button
              type="button"
              class="btn-mini"
              data-testid="preset-under21"
              @click="loadPresetPrompt('under21')"
            >
              Under-21 Hard Block
            </button>
          </div>
        </header>

        <label class="field">
          <span>Agent Turn Prompt</span>
          <textarea
            v-model="promptText"
            rows="4"
            class="field-input"
            data-testid="decision-prompt-input"
          ></textarea>
        </label>

        <div class="grid cols-2">
          <label class="field">
            <span>Content Lane</span>
            <select v-model="requestedLane" data-testid="decision-lane-select">
              <option value="A_SFW">Lane A · Public / Stream / SFW</option>
              <option value="B_ADULT_LOCAL">Lane B · Private 21+ Local-Only</option>
            </select>
          </label>

          <label class="field">
            <span>Lane B Cloud Isolation Policy</span>
            <select v-model="laneBStrategy" :disabled="requestedLane !== 'B_ADULT_LOCAL'">
              <option value="local_only">Route Local-Only (Zero Cloud)</option>
              <option value="stripped_brief">Stripped Structural Brief Only</option>
              <option value="refuse">Hard Refuse Cloud Call</option>
            </select>
          </label>
        </div>

        <label class="field">
          <span>Optional Pass 2 Candidate Agent Output (for post-agent compliance re-check)</span>
          <input
            v-model="candidateOutput"
            type="text"
            class="field-input"
            placeholder="Leave blank to verify the Pass 1 routed dispatch brief..."
          />
        </label>

        <div class="field">
          <span>Optional Multimodal Image Attachment (Adaptive low → high resolution)</span>
          <div class="attach-row">
            <input type="file" accept="image/*" @change="handleFileUpload" />
            <button type="button" class="btn-mini" @click="attachSampleImage">
              Attach Test Probe PNG
            </button>
            <button v-if="attachedImageData" type="button" class="btn-mini" @click="clearImage">
              Clear ({{ attachedImageName }})
            </button>
          </div>
        </div>

        <div class="action-row">
          <button
            type="button"
            class="btn primary"
            :disabled="evaluating"
            data-testid="btn-evaluate-turn"
            @click="evaluateTurn"
          >
            {{ evaluating ? "Evaluating Two-Pass Gate…" : "Evaluate Turn (Pass 1 → Pass 2)" }}
          </button>
        </div>

        <div v-if="evalError" class="report-error" data-testid="decision-error">
          <strong>Evaluation Notice</strong>
          <div>{{ evalError }}</div>
        </div>
      </article>

      <!-- Right: Calibrated Decision Output -->
      <article class="card">
        <header>
          <div>
            <h2>Calibrated Decision Output</h2>
            <span class="meta">Zero output tokens · Probabilities + 2-rung model ladder</span>
          </div>
          <span
            v-if="lastResult"
            class="badge"
            :class="
              lastResult.refused
                ? 'fail'
                : lastResult.escalateSeat7
                  ? 'warn'
                  : 'pass'
            "
            data-testid="decision-disposition"
          >
            {{ lastResult.disposition }}
          </span>
        </header>

        <div v-if="!lastResult" class="hint">
          Run an evaluation on the left (or run the 8-Turn Test Bench below) to inspect Pass 1
          calibrated probabilities, <code>age_ok</code> hard gate score, fallback ladder, and
          Sanctuary Loom dispatch telemetry.
        </div>

        <template v-else>
          <dl class="kv">
            <dt>Decision ID</dt>
            <dd class="mono">{{ lastResult.decisionId }} · {{ lastResult.latencyMs }} ms</dd>
            <dt>Lane / Detected</dt>
            <dd class="mono">{{ lastResult.lane }} → {{ lastResult.detectedLane }}</dd>
            <dt>Task &amp; Difficulty</dt>
            <dd class="mono">{{ lastResult.taskType }} · {{ lastResult.difficulty }} / 10</dd>
            <dt>Routed Model</dt>
            <dd class="mono">
              {{ lastResult.model }}
              <span v-if="lastResult.ladder.length">
                (Fallback: {{ lastResult.ladder.join(" → ") }})
              </span>
            </dd>
            <dt>Hermes Skill &amp; Seat</dt>
            <dd class="mono">
              {{ lastResult.skill }} · Seat: {{ lastResult.seatId }} · Roster:
              {{ lastResult.hermesRosterOk ? "MATCH" : "UNLISTED" }}
            </dd>
            <dt>Age Gate (age_ok)</dt>
            <dd class="mono">
              {{ lastResult.ageOkScore.toFixed(3) }} ({{ lastResult.ageOkPass ? "PASS >= 0.90" : "HARD BLOCK" }})
            </dd>
            <dt>Adaptive Vision</dt>
            <dd class="mono">
              needs_vision={{ lastResult.needsVision }} · resolution={{ lastResult.imageResolutionUsed }}
            </dd>
            <dt>Reason</dt>
            <dd>{{ lastResult.reason }}</dd>
          </dl>

          <div class="conf-bars">
            <div
              v-for="(score, key) in lastResult.confidences"
              :key="key"
              class="conf-row"
            >
              <span class="mono conf-key">{{ key }}</span>
              <div class="conf-track">
                <div class="conf-fill" :style="{ width: `${Math.round(score * 100)}%` }"></div>
              </div>
              <span class="mono conf-val">{{ (score * 100).toFixed(0) }}%</span>
            </div>
          </div>

          <details class="drawer">
            <summary>Inspect Full JSON Decision Payload</summary>
            <pre>{{ JSON.stringify({ shield: lastShield, result: lastResult }, null, 2) }}</pre>
          </details>
        </template>
      </article>
    </div>

    <!-- Seat 7 Escalation Queue + SHA-256 Hash-Chained Ledger -->
    <div class="grid cols-2" style="margin-top: 18px">
      <article class="card">
        <header>
          <div>
            <h2>Seat 7 Human Review Queue</h2>
            <span class="meta">
              Triggered on borderline confidence (&lt; 0.72), lane drift, or Pass 2 flags
            </span>
          </div>
          <span class="mono">{{ pendingEscalations.length }} Pending</span>
        </header>

        <div v-if="!escalations.length" class="hint">
          No Seat 7 escalations queued in this session.
        </div>
        <div v-else class="esc-list">
          <div v-for="esc in escalations" :key="esc.decisionId" class="esc-item">
            <div class="esc-top">
              <strong class="mono">{{ esc.decisionId }} · {{ esc.taskType }}</strong>
              <span class="mono">{{ esc.status.toUpperCase() }}</span>
            </div>
            <p class="hint" style="margin: 4px 0">
              {{ esc.reason }} (min conf: {{ (esc.minConfidence * 100).toFixed(0) }}% · model:
              {{ esc.proposedModel }})
            </p>
            <div v-if="esc.status === 'pending'" class="action-row">
              <button
                type="button"
                class="btn-mini"
                @click="resolveEscalation(esc.decisionId, 'approve')"
              >
                Approve (Seat 7)
              </button>
              <button
                type="button"
                class="btn-mini danger-mini"
                @click="resolveEscalation(esc.decisionId, 'reject')"
              >
                Reject (Seat 7)
              </button>
            </div>
          </div>
        </div>
      </article>

      <article class="card">
        <header>
          <div>
            <h2>SHA-256 Compliance Ledger (Digest-Only)</h2>
            <span class="meta">
              Stores SHA-256 input digest + rule codes only — never logs raw prompt content
            </span>
          </div>
          <span
            class="badge"
            :class="ledgerVerification.valid ? 'pass' : 'fail'"
            data-testid="ledger-verification"
          >
            Chain {{ ledgerVerification.valid ? "VALID" : "BROKEN" }} ({{ ledgerEntries.length }})
          </span>
        </header>

        <div v-if="!ledgerEntries.length" class="hint">
          No compliance events recorded yet. Run any turn above to append a hash-chained record.
        </div>
        <div v-else class="scroll-x">
          <table>
            <thead>
              <tr>
                <th>#</th>
                <th>Stage / Disposition</th>
                <th>Input Digest</th>
                <th>Chain Hash</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="row in ledgerEntries.slice(0, 8)" :key="row.entryHash">
                <td class="mono">{{ row.sequence }}</td>
                <td class="mono">{{ row.stage }} · {{ row.disposition }}</td>
                <td class="mono">{{ row.inputSha256.slice(0, 12) }}…</td>
                <td class="mono">{{ row.entryHash.slice(0, 12) }}…</td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </div>

    <!-- Interactive 8-Turn Compliance Test Bench -->
    <article class="card" style="margin-top: 18px">
      <header>
        <div>
          <h2>8-Turn Compliance &amp; Routing Test Bench</h2>
          <span class="meta">
            Exercises SFW code, vision filtering, brainstorm, Lane B isolation, under-21 hard block,
            and deep reasoning turns sequentially
          </span>
        </div>
        <button
          type="button"
          class="btn primary"
          :disabled="benchRunning"
          data-testid="btn-run-bench"
          @click="runCanonicalBench"
        >
          {{ benchRunning ? "Running 8 Turns…" : "Run 8-Turn Test Suite" }}
        </button>
      </header>

      <div class="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Turn</th>
              <th>Lane</th>
              <th>Status</th>
              <th>Disposition</th>
              <th>Model / Skill</th>
              <th>age_ok</th>
              <th>Latency</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in benchRows" :key="row.id">
              <td>
                <strong class="mono">{{ row.id }}</strong> · {{ row.title }}
                <div v-if="row.error" class="hint" style="color: #ff9a94">{{ row.error }}</div>
              </td>
              <td class="mono">{{ row.lane }}</td>
              <td class="mono">{{ row.status }}</td>
              <td class="mono">{{ row.disposition ?? "—" }}</td>
              <td class="mono">{{ row.model ? `${row.model} / ${row.skill}` : "—" }}</td>
              <td class="mono">{{ row.ageOkScore !== undefined ? row.ageOkScore.toFixed(2) : "—" }}</td>
              <td class="mono">{{ row.latencyMs !== undefined ? `${row.latencyMs}ms` : "—" }}</td>
            </tr>
          </tbody>
        </table>
      </div>
    </article>

    <!-- Fail-Closed Editable questions.json Editor -->
    <article class="card" style="margin-top: 18px">
      <header>
        <div>
          <h2>Editable <code>config/questions.json</code> (Fail-Closed Gate)</h2>
          <span class="meta">
            Schema validator rejects missing <code>age_ok</code>, weakened thresholds (&lt; 0.90),
            or invalid 1–10 difficulty rubrics before saving
          </span>
        </div>
        <button
          type="button"
          class="btn"
          :disabled="savingConfig"
          data-testid="btn-save-questions"
          @click="saveQuestionsConfig"
        >
          {{ savingConfig ? "Validating…" : "Validate &amp; Save questions.json" }}
        </button>
      </header>

      <textarea
        v-model="configText"
        rows="12"
        class="field-input mono"
        spellcheck="false"
        data-testid="questions-json-editor"
      ></textarea>

      <div
        v-if="configStatus"
        :class="configStatus.ok ? 'save-ok' : 'report-error'"
        data-testid="config-save-status"
      >
        <strong>{{ configStatus.message }}</strong>
        <ul v-if="configStatus.errors?.length" style="margin-top: 6px">
          <li v-for="err in configStatus.errors" :key="err">{{ err }}</li>
        </ul>
      </div>
    </article>
  </div>
</template>

<style scoped>
.gate-status-line {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  font-size: 0.8rem;
  color: var(--text-soft);
}

.st-ok {
  color: var(--pass);
}

.st-warn {
  color: var(--warn);
}

.preset-row,
.attach-row,
.action-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: 0.86rem;
  color: var(--text-soft);
}

.field-input {
  width: 100%;
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--line-strong);
  background: var(--carbon-1);
  color: var(--text);
  font-family: inherit;
  font-size: 0.9rem;
}

.btn-mini {
  min-height: 32px;
  padding: 5px 10px;
  border-radius: 7px;
  border: 1px solid var(--line-strong);
  background: var(--carbon-2);
  color: var(--text);
  font-size: 0.8rem;
  cursor: pointer;
  white-space: nowrap;
}

.btn-mini:hover {
  border-color: var(--accent);
}

.danger-mini {
  border-color: #7a4038;
  color: #ff9a94;
}

.conf-bars {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.conf-row {
  display: grid;
  grid-template-columns: 150px 1fr 48px;
  align-items: center;
  gap: 8px;
  font-size: 0.78rem;
}

.conf-key {
  color: var(--text-soft);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.conf-track {
  height: 8px;
  border-radius: 4px;
  background: #1a1e28;
  overflow: hidden;
}

.conf-fill {
  height: 100%;
  background: linear-gradient(90deg, #3c8dad, #7fd4ff);
}

.conf-val {
  text-align: right;
  color: var(--text);
}

.esc-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.esc-item {
  padding: 10px 12px;
  border-radius: 8px;
  border: 1px solid var(--line);
  background: var(--carbon-1);
}

.esc-top {
  display: flex;
  justify-content: space-between;
  gap: 8px;
  font-size: 0.84rem;
}

.save-ok {
  padding: 10px 12px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(92, 230, 160, 0.45);
  background: rgba(92, 230, 160, 0.1);
  color: var(--pass);
  font-size: 0.86rem;
}
</style>
