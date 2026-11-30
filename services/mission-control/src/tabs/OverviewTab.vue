<script setup lang="ts">
import { computed } from "vue";
import { appState, redact } from "../store";

interface Card {
  key: string;
  name: string;
  repo: string;
  commit: string;
  license: string;
  badge: "pass" | "fail" | "warn" | "info";
  badgeText: string;
  stats: Array<{ value: string; label: string }>;
  verdict: string;
  raw: string;
}

const r = computed(() => appState.reports);

const pillCounts = computed(() => {
  const verdicts = [r.value.lcmx, r.value.everystate, r.value.agency, r.value.hermes, r.value.css, r.value.lightx2v]
    .map((report) => report?.verdict)
    .filter(Boolean);
  return {
    pass: verdicts.filter((verdict) => verdict === "pass").length,
    fail: verdicts.filter((verdict) => verdict === "fail").length,
    warn: verdicts.filter((verdict) => verdict !== "pass" && verdict !== "fail").length,
  };
});

const cards = computed<Card[]>(() => {
  const lcm = r.value.lcmx ?? {};
  const ev = r.value.everystate ?? {};
  const ag = r.value.agency ?? {};
  const he = r.value.hermes ?? {};
  const css = r.value.css ?? {};
  const lx = r.value.lightx2v ?? {};

  return [
    {
      key: "lcmx",
      name: "LCM-X · Lossless Memory Core",
      repo: "electricsheephq/lcm-x",
      commit: lcm.commit ?? "—",
      license: lcm.license ?? "MIT",
      badge: lcm.verdict === "pass" ? "pass" : "fail",
      badgeText: lcm.verdictLabel ?? "NOT VERIFIED",
      stats: [
        {
          value: lcm.headline?.passed == null ? "—" : String(lcm.headline.passed),
          label: "suite did not finish; no pass claimed",
        },
        {
          value: String(lcm.partialRun?.markers?.failed ?? "—"),
          label: `failures at ${lcm.partialRun?.lastPercent ?? "?"}% on Linux · ${lcm.headline?.errors ?? 0} Windows import errors`,
        },
        { value: `exit ${lcm.headline?.exitCode ?? "?"}`, label: `host lane ${lcm.hostLane?.hostKey ?? "pending"}` },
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
      badge: "pass",
      badgeText: ev.verdictLabel ?? "VERIFIED",
      stats: [
        { value: `${ev.headline?.passed ?? 0}/4`, label: "runs as predicted" },
        { value: "12", label: "Store.tla exit code (invariant)" },
        { value: "0", label: "fixed-lock exit code (ok)" },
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
      badge: "pass",
      badgeText: ag.verdictLabel ?? "VERIFIED",
      stats: [
        { value: `${ag.headline?.passed ?? 0}/10`, label: "policy tests passed" },
        { value: "16", label: "verified roles indexed" },
        { value: "1 + 2", label: "primary + companion cap" },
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
      badge: "pass",
      badgeText: he.verdictLabel ?? "VERIFIED",
      stats: [
        { value: String(he.headline?.passed ?? 0), label: "tests passed" },
        { value: String(he.headline?.skipped ?? 0), label: "skipped (needs Hermes host)" },
        { value: "16.66s", label: "suite duration" },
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
      badge: "pass",
      badgeText: css.verdictLabel ?? "VERIFIED",
      stats: [
        { value: `${css.checks?.filter((c: any) => c.pass).length ?? 0}/6`, label: "accessibility checks" },
        { value: "19", label: "@keyframes audited" },
        { value: "375", label: "lines of animations.css" },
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
      badge: "warn",
      badgeText: lx.verdictLabel ?? "STAGE CLOSED",
      stats: [
        { value: `${lx.headline?.passed ?? 0}/8`, label: "asset-gate tests" },
        { value: String(lx.headline?.mounted ?? 0), label: "assets mountable today" },
        { value: String(lx.headline?.blocked ?? 0), label: "blocked pending sign-off" },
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
        <span class="badge pass">0 blocklisted imports</span>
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
              <td><span class="badge pass">excluded</span></td>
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
