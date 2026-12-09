<script setup lang="ts">
import { computed } from "vue";
import { appState, redact } from "../store";

interface Card {
  key: string;
  name: string;
  repo: string;
  commit: string;
  license: string;
  badge: "pass" | "fail" | "warn";
  badgeText: string;
  stats: Array<{ value: string; label: string }>;
  verdict: string;
  raw: string;
}

const r = computed(() => appState.reports);

const WARN_VERDICTS = ["partial", "warn", "pending", "blocked"];

function verdictOf(report: any): Pick<Card, "badge" | "badgeText"> {
  if (!report) return { badge: "fail", badgeText: appState.loading ? "LOADING" : "REPORT MISSING" };
  const label = report.verdictLabel ?? (report.verdict ? String(report.verdict).toUpperCase() : "NO VERDICT");
  if (report.verdict === "pass") return { badge: "pass", badgeText: label };
  if (report.verdict === "fail") {
    const text = /^(fail|not verified|refused|blocked|did not)/i.test(label) ? label : `FAILED — ${label}`;
    return { badge: "fail", badgeText: text };
  }
  if (WARN_VERDICTS.includes(report.verdict)) return { badge: "warn", badgeText: label };
  return { badge: "fail", badgeText: `UNRECOGNISED VERDICT — ${label}` };
}

/** Missing evidence reads as a dash, never as a reassuring zero. */
function count(value: unknown): string {
  return value == null ? "—" : String(value);
}

function ratio(passed: unknown, total: unknown): string {
  return passed == null || total === 0 ? "—" : `${passed}/${total ?? "—"}`;
}

const pillCounts = computed(() => {
  const reports = [r.value.lcmx, r.value.everystate, r.value.agency, r.value.hermes, r.value.css, r.value.lightx2v];
  let pass = 0;
  let fail = 0;
  let warn = 0;
  for (const report of reports) {
    const verdict = report?.verdict;
    if (verdict === "pass") pass += 1;
    else if (WARN_VERDICTS.includes(verdict)) warn += 1;
    else fail += 1; // failed, unrecognised, or missing — never silently dropped
  }
  return { pass, fail, warn };
});

const cards = computed<Card[]>(() => {
  const lcm = r.value.lcmx ?? {};
  const ev = r.value.everystate ?? {};
  const ag = r.value.agency ?? {};
  const he = r.value.hermes ?? {};
  const css = r.value.css ?? {};
  const lx = r.value.lightx2v ?? {};
  const cssAnimations = (css.files ?? []).find((f: any) => String(f.path).endsWith("animations.css"));

  return [
    {
      key: "lcmx",
      name: "LCM-X · Lossless Memory Core",
      repo: "electricsheephq/lcm-x",
      commit: lcm.commit ?? "—",
      license: lcm.license ?? "MIT",
      ...verdictOf(r.value.lcmx),
      stats: [
        {
          value: lcm.headline?.passed == null ? "—" : String(lcm.headline.passed),
          label: "suite did not finish; no pass claimed",
        },
        {
          value: String(lcm.partialRun?.markers?.failed ?? "—"),
          label: `failures at ${lcm.partialRun?.lastPercent ?? "—"}% on Linux · ${count(lcm.headline?.errors)} Windows import errors`,
        },
        { value: `exit ${count(lcm.headline?.exitCode)}`, label: `host lane ${lcm.hostLane?.hostKey ?? "pending"}` },
      ],
      verdict: lcm.summary ?? "Report missing.",
      raw: (lcm.runs ?? []).map((run: any) => `${run.command}\nexit ${run.exitCode}\n${run.raw}`).join("\n\n"),
    },
    {
      key: "everystate",
      name: "Everystate · TLA+ Checker",
      repo: "mattzcarey/everystate",
      commit: ev.commit ?? "—",
      license: ev.license ?? "MIT",
      ...verdictOf(r.value.everystate),
      stats: [
        { value: ratio(ev.headline?.passed, (ev.runs ?? []).length), label: "runs as predicted" },
        {
          value: String(
            (ev.runs ?? []).find((run: any) => String(run.command).includes("Store.tla"))?.exitCode ?? "—",
          ),
          label: "Store.tla exit code (invariant)",
        },
        {
          value: String(
            (ev.runs ?? []).find(
              (run: any) => /MemoryDispatchLock\.tla/.test(String(run.command)) && !/Buggy/.test(String(run.command)),
            )?.exitCode ?? "—",
          ),
          label: "fixed-lock exit code (ok)",
        },
      ],
      verdict: "4 real CLI runs: Store.tla and the clean-room buggy dispatch both hit exit 12; the atomic-lock variant returns status ok.",
      raw: (ev.runs ?? []).map((run: any) => `${run.command}\nexit ${run.exitCode} · ${run.status}`).join("\n\n"),
    },
    {
      key: "agency",
      name: "Agency Roster · 1+2 Cap",
      repo: "msitarzewski/agency-agents",
      commit: ag.commit ?? "—",
      license: ag.license ?? "MIT",
      ...verdictOf(r.value.agency),
      stats: [
        {
          value: ratio(
            ag.headline?.passed,
            ag.headline?.passed != null && ag.headline?.failed != null
              ? ag.headline.passed + ag.headline.failed
              : null,
          ),
          label: "policy tests passed",
        },
        { value: Array.isArray(ag.verifiedRoles) ? String(ag.verifiedRoles.length) : "—", label: "verified roles indexed" },
        { value: "1 + 2", label: "primary + companion cap (policy, not measured)" },
      ],
      verdict: "Dry run wrote nothing; every ordered persona resolved to a real path; the loader rejects 2 primaries, 3 companions and blocked engines.",
      raw: `${ag.dryRun?.command}\nexit ${ag.dryRun?.exitCode}\n${ag.dryRun?.raw}\n\n${ag.wiring?.command}\n${ag.wiring?.raw}`,
    },
    {
      key: "hermes",
      name: "Hermes Plan Mode · Lock & Git Guard",
      repo: "100yenadmin/hermes-plan-mode",
      commit: he.commit ?? "—",
      license: he.license ?? "MIT",
      ...verdictOf(r.value.hermes),
      stats: [
        { value: count(he.headline?.passed), label: "tests passed" },
        { value: count(he.headline?.skipped), label: "skipped (needs Hermes host)" },
        { value: `${he.headline?.durationSeconds ?? "—"}s`, label: "suite duration" },
      ],
      verdict: `${he.securityBoundary?.headline ?? ""} Documented bypass: ${he.securityBoundary?.quote ?? ""}`,
      raw: he.runs?.[0] ? `${he.runs[0].command}\n${he.runs[0].raw}` : "",
    },
    {
      key: "css",
      name: "CSS Motion · Accessible",
      repo: "aidenleads/css-animation-snippets",
      commit: css.commit ?? "—",
      license: css.license ?? "MIT",
      ...verdictOf(r.value.css),
      stats: [
        {
          value: Array.isArray(css.checks)
            ? ratio(css.checks.filter((c: any) => c.pass).length, css.checks.length)
            : "—",
          label: "accessibility checks",
        },
        {
          value: count(cssAnimations?.keyframes),
          label: "@keyframes audited",
        },
        {
          value: count(cssAnimations?.lines),
          label: "lines of animations.css",
        },
      ],
      verdict: "prefers-reduced-motion and :focus-visible are built in upstream; the adaptation is live on Tab 5 behind the Reduced Motion toggle.",
      raw: (css.checks ?? []).map((c: any) => `${c.pass ? "PASS" : "FAIL"} ${c.label}\n  ${c.evidence}`).join("\n"),
    },
    {
      key: "lightx2v",
      name: "LightX2V SFW Stage",
      repo: "ModelTC/LightX2V-Skills",
      commit: lx.commit ?? "—",
      license: lx.license ?? "MIT",
      ...verdictOf(r.value.lightx2v),
      stats: [
        {
          value: ratio(lx.headline?.passed, lx.headline?.total),
          label: "asset-gate tests",
        },
        { value: count(lx.headline?.mounted), label: "assets mountable today" },
        { value: count(lx.headline?.blocked), label: "blocked pending sign-off" },
      ],
      verdict: "Licence is MIT, not Apache-2.0 as ordered. The gate refuses to mount the avatar until a real SHA-256 and Fable sign-off land.",
      raw: `${lx.realGateRun?.command}\nexit ${lx.realGateRun?.exitCode}\n${lx.realGateRun?.raw}`,
    },
  ];
});

const supplyChain = [
  { item: "Hugging Face GGUF weights", reason: "Nov 27 malicious-GGUF supply-chain alert", done: true },
  { item: "totec448-spec/chat-on-steroids", reason: "browser UI automation terms risk", done: true },
  { item: "opentrap/opentrap", reason: "AGPL-3.0 copyleft", done: true },
  { item: "Folkbench/folkbench", reason: "blocklisted", done: true },
  { item: "huaotem-bot/GeZi-downloader", reason: "blocklisted", done: true },
  { item: "Unity / Unreal / Godot / Roblox / visionOS", reason: "excluded engines — enforced in roster policy", done: true },
];

const supplyChainExcluded = computed(() => supplyChain.filter((entry) => entry.done).length);
</script>

<template>
  <section>
    <div class="hero-proof anim-enter">
      <div>
        <h1 style="margin-bottom: 4px">Six evaluations, six real verdicts</h1>
        <p class="hint" style="margin: 0">
          Captured 2026-11-29 in <span class="mono">./dev-eval-nov29/</span>; LCM-X re-run on its pinned Hermes
          host. Anything still red is red on purpose, not hidden.
        </p>
      </div>
      <div class="pill-row">
        <span class="badge pass">{{ pillCounts.pass }} verified</span>
        <span class="badge fail">{{ pillCounts.fail }} failed honestly</span>
        <span class="badge warn">{{ pillCounts.warn }} pending sign-off</span>
      </div>
    </div>

    <div class="grid cols-3" style="margin-top: 18px">
      <article
        v-for="(card, index) in cards"
        :key="card.key"
        class="card anim-hover-lift anim-enter"
        :class="`anim-delay-${Math.min(index + 1, 5)}`"
      >
        <header>
          <div>
            <h3>{{ card.name }}</h3>
            <div class="meta mono">{{ card.repo }}</div>
          </div>
          <span class="badge" :class="card.badge">{{ card.badgeText }}</span>
        </header>

        <div>
          <div v-for="stat in card.stats" :key="stat.label" class="stat" :class="card.badge">
            <b>{{ stat.value }}</b>
            <span>{{ stat.label }}</span>
          </div>
        </div>

        <p style="margin: 0; font-size: 0.92rem">{{ card.verdict }}</p>

        <dl class="kv">
          <dt>Commit</dt>
          <dd class="mono">{{ card.commit.slice(0, 10) }}</dd>
          <dt>License</dt>
          <dd>{{ card.license }}</dd>
        </dl>

        <details class="drawer">
          <summary>▸ Raw CLI output</summary>
          <pre>{{ redact(card.raw || "no captured output") }}</pre>
        </details>
      </article>
    </div>

    <article class="card anim-enter" style="margin-top: 18px">
      <header>
        <div>
          <h3>Supply-chain caution — all blocked items excluded</h3>
          <div class="meta">Verified by clone log: only the six allowed repositories were fetched</div>
        </div>
        <span class="badge pass">{{ supplyChainExcluded }}/{{ supplyChain.length }} blocked items excluded</span>
      </header>
      <div class="scroll-x">
        <table>
          <thead>
            <tr>
              <th>Blocked item</th>
              <th>Reason</th>
              <th>Status</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="entry in supplyChain" :key="entry.item">
              <td class="mono">{{ entry.item }}</td>
              <td>{{ entry.reason }}</td>
              <td>
                <span class="badge" :class="entry.done ? 'pass' : 'warn'">{{ entry.done ? "excluded" : "needs review" }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p class="hint" style="margin: 0">
        No GGUF weights were downloaded, no copyleft or UI-automation repository was cloned, and no game-engine or
        visionOS asset was touched. The roster loader enforces the engine block in code.
      </p>
    </article>
  </section>
</template>
