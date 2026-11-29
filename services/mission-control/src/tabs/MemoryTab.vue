<script setup lang="ts">
import { computed, ref } from "vue";
import { appState, redact } from "../store";
import MemmyCore from "../components/MemmyCore.vue";
import type { MemoryNode } from "../types";

const nodes: MemoryNode[] = [
  { id: "mcp-contract", label: "Read-only MCP reader", state: "partial" },
  { id: "fts5", label: "FTS5 search", state: "verified" },
  { id: "externalised", label: "Externalised tool outputs", state: "verified" },
  { id: "fastembed", label: "FastEmbed (optional, local)", state: "verified" },
  { id: "suite", label: "Standalone suite", state: "blocked" },
  { id: "dag", label: "Summary DAG", state: "unverified" },
  { id: "compute", label: "lcm_compute", state: "partial" },
  { id: "readonly", label: "Store never written by MCP", state: "verified" },
];

const selected = ref<string | null>("mcp-contract");
const report = computed(() => appState.reports.lcmx ?? {});
const activeNode = computed(() => nodes.find((n) => n.id === selected.value) ?? nodes[0]);

const detail = computed(() => {
  switch (selected.value) {
    case "mcp-contract":
      return {
        artifact: "tests/test_issue_1192_mcp_reader.py",
        state: "PARTIAL — 56 passed, 1 failed, 1 error in the host-stub layout",
        body: report.value.runs?.[1]?.raw ?? "",
        caveat: "The failure is a stub artefact, not a product defect — but it is still not a green run.",
      };
    case "fts5":
      return {
        artifact: "tools.py · search_query.py",
        state: "VERIFIED by source inspection",
        body: "grep -rl 'fts5' lcm-x --include=*.py\nlcm-x/tools.py\nlcm-x/search_query.py\nlcm-x/benchmarking/longmemeval.py",
        caveat: "Source-level evidence only; no retrieval benchmark was executed here.",
      };
    case "externalised":
      return {
        artifact: "benchmarking/stress.py:1049",
        state: "VERIFIED by source inspection",
        body: 'run.call_tool(engine, "lcm_expand", {"externalized_ref": path.name, "max_tokens": 20_000})',
        caveat: "Proves giant tool output is externalised and rehydrated on demand rather than compacted.",
      };
    case "fastembed":
      return {
        artifact: "requirements-semantic.txt",
        state: "VERIFIED by file inspection",
        body: "fastembed>=0.8.0,<1.0\n# opt-in companion; semantic retrieval remains OPT-IN in this slice",
        caveat: "Local embeddings only — no cloud embedding call is made by this workbench.",
      };
    case "suite":
      return {
        artifact: "pytest tests/ -q",
        state: "BLOCKED — exit 2, 180 collection errors",
        body: report.value.runs?.[0]?.raw ?? "",
        caveat: report.value.runs?.[0]?.diagnosis ?? "",
      };
    case "dag":
      return {
        artifact: "not read in this pass",
        state: "UNVERIFIED",
        body: "No summary-DAG module was inspected, so the DAG claim is not asserted anywhere in this workbench.",
        caveat: "Marked unverified on purpose.",
      };
    case "compute":
      return {
        artifact: "tool_registry.py · tools.py:588",
        state: "REGISTERED — runtime behaviour not exercised",
        body: 'ToolSpec("lcm_compute", schemas.LCM_COMPUTE, "lcm_compute", "🧮", None)\n\ndef lcm_compute(args, **kwargs) -> str:\n    return _evidence_tools.lcm_compute(args, **kwargs)',
        caveat: "Registered in the tool registry; no call was made against a real store.",
      };
    default:
      return {
        artifact: "scripts/lcm_x_mcp.py",
        state: "VERIFIED by docstring + entrypoint",
        body: '"""lcm-x mcp: a read-only stdio MCP server over one Hermes LCM-X store.\n\nIt never writes the store."""',
        caveat: "Read-only by construction: the shim only imports hermes_lcm.mcp_reader.main.",
      };
  }
});

const tools = computed<Array<{ name: string; emoji: string; role: string }>>(() => report.value.mcp?.tools ?? []);
const pipeline = [
  { step: "1", title: "Raw turns land in one local SQLite store", body: "lcm.db per instance; the MCP reader opens it read-only." },
  { step: "2", title: "Oversized tool output is externalised", body: "The turn keeps a reference; the bytes live outside the context window." },
  { step: "3", title: "Search happens instead of compaction", body: "lcm_grep / lcm_recall answer from FTS5, with FastEmbed as the optional local semantic layer." },
  { step: "4", title: "Detail is pulled on demand", body: "lcm_expand rehydrates exactly the referenced chunk; nothing is force-compacted away." },
];
</script>

<template>
  <section>
    <h1 class="anim-enter">LCM-X lossless memory &amp; the 3D Memmy Core</h1>
    <p class="hint anim-enter">
      The orb is the Memmy Core. Each satellite node is a claim from the LCM-X audit; click one to see the captured
      artifact behind it and its real verification state.
    </p>

    <div class="grid cols-2" style="margin-top: 16px">
      <div class="card anim-enter">
        <header>
          <h3>Memmy Core — click a node</h3>
          <span class="badge" :class="activeNode.state === 'blocked' ? 'fail' : activeNode.state === 'verified' ? 'pass' : 'warn'">
            {{ activeNode.state }}
          </span>
        </header>
        <MemmyCore :nodes="nodes" :motion="appState.motion" :selected="selected" @select="selected = $event" />
        <div class="pill-row">
          <span class="badge pass">verified</span>
          <span class="badge warn">partial</span>
          <span class="badge fail">blocked</span>
          <span class="badge info">unverified</span>
        </div>
      </div>

      <div class="card anim-enter anim-delay-1">
        <header>
          <h3>{{ activeNode.label }}</h3>
          <span class="badge info">{{ detail.artifact }}</span>
        </header>
        <p style="margin: 0"><strong>{{ detail.state }}</strong></p>
        <pre style="max-height: 240px">{{ redact(detail.body) }}</pre>
        <p class="hint" style="margin: 0">{{ detail.caveat }}</p>
      </div>
    </div>

    <div class="card anim-reveal" style="margin-top: 18px">
      <h3>How forced compaction is avoided</h3>
      <div class="grid cols-2" style="gap: 12px">
        <div v-for="item in pipeline" :key="item.step" class="card" style="background: var(--carbon-2); padding: 14px">
          <div class="meta mono">step {{ item.step }}</div>
          <strong>{{ item.title }}</strong>
          <p style="margin: 4px 0 0; font-size: 0.9rem">{{ item.body }}</p>
        </div>
      </div>
    </div>

    <div class="card anim-reveal" style="margin-top: 18px">
      <header>
        <h3>MCP surface — {{ tools.length }} tools from tool_registry.py</h3>
        <span class="badge info">read-only stdio</span>
      </header>
      <div class="scroll-x">
        <table>
          <thead>
            <tr><th>Tool</th><th>Role</th></tr>
          </thead>
          <tbody>
            <tr v-for="tool in tools" :key="tool.name">
              <td class="mono">{{ tool.emoji }} {{ tool.name }}</td>
              <td>{{ tool.role }}</td>
            </tr>
          </tbody>
        </table>
      </div>
      <details class="drawer">
        <summary>▸ Startup flags and registration</summary>
        <pre>{{ redact((report.mcp?.startupFlags ?? []).join("\n") + "\n\n" + (report.mcp?.registration ?? "")) }}</pre>
      </details>
    </div>
  </section>
</template>
