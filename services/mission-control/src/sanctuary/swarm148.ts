/**
 * 148 Specialized Agents · Swarm Engine Catalog.
 *
 * Structured, deterministic registry of exactly 148 deployable studio
 * specialists across 10 divisions, mapped to their primary co-founder console
 * (#1–#6) and contextual 3D prop.
 */
import type { ConsolePropKind, SanctuarySeatId } from "./seats.ts";

export type SwarmDivision =
  | "Engineering"
  | "3D & Game"
  | "Design & UX"
  | "MCP & Ops"
  | "Research & Intel"
  | "Security & Compliance"
  | "Hardware & Salvage"
  | "Agentic & Prompts"
  | "Audio & Broadcast"
  | "Testing & Verification";

export interface SwarmAgentCard {
  id: string;
  name: string;
  division: SwarmDivision;
  seatId: Exclude<SanctuarySeatId, "joshua">;
  prop: ConsolePropKind;
  specialty: string;
}

interface DivisionSeed {
  division: SwarmDivision;
  seatId: Exclude<SanctuarySeatId, "joshua">;
  prop: ConsolePropKind;
  entries: ReadonlyArray<readonly [string, string]>;
}

const DIVISION_SEEDS: readonly DivisionSeed[] = [
  {
    division: "Engineering",
    seatId: "codex",
    prop: "code",
    entries: [
      ["backend-architect", "Event-driven APIs, queues, and fault-tolerant microservices"],
      ["frontend-architect", "Vue/React SPA composition and zero-jank state graphs"],
      ["typescript-strict-auditor", "Zero-any type narrowing and strict build hygiene"],
      ["rust-wasm-accelerator", "Fast-Anything Rust/WASM compute kernel bindings"],
      ["python-pipeline-engineer", "Headless CLI workers and batch data processors"],
      ["webgl2-shader-author", "Custom GLSL vertex/fragment effects and uniforms"],
      ["webgpu-tsl-pioneer", "WGSL compute shaders and WebGPU RenderPipeline migration"],
      ["database-schema-modeler", "Normalized tables, migrations, and query tuning"],
      ["sqlite-local-archivist", "Offline WAL persistence and atomic snapshots"],
      ["api-contract-validator", "OpenAPI/JSON Schema strict runtime validation"],
      ["websocket-stream-router", "Backpressure-safe real-time event fanout"],
      ["concurrency-lock-verifier", "TLA+ invariant models and deadlock elimination"],
      ["memory-profiler", "Heap snapshot triage and WebGL disposal audits"],
      ["build-bundle-optimizer", "Tree-shaking, code-splitting, and sub-second Vite builds"],
      ["cli-ergonomics-builder", "Cross-platform Windows/WSL2 terminal tooling"],
      ["git-pr-hygiene-steward", "Clean diffs, branch safety, and public-repo guardrails"],
    ],
  },
  {
    division: "3D & Game",
    seatId: "muse",
    prop: "shield",
    entries: [
      ["game-designer", "Core loops, progression balance, and spatial encounter pacing"],
      ["blender-bpy-automator", "Headless Blender procedural modeling and baking"],
      ["vrm-humanoid-rigger", "23-bone VRM standard weighting and bone-map QA"],
      ["facial-viseme-sculptor", "Blink, happy, and aa/ou/ee lip-sync morph targets"],
      ["lod-decimation-specialist", "20k / 8k / 2k LOD triangle budget compliance"],
      ["pbr-material-craftsman", "Metalness/roughness calibration and copper/PCB finishes"],
      ["procedural-texture-artist", "Zero-404 CanvasTexture albedo, bump, and dial faces"],
      ["environment-courtyard-architect", "Ancient-East pagoda eaves and cyber-industrial decks"],
      ["lighting-mood-director", "3-point key/fill/rim rigs and fog-horizon matching"],
      ["camera-choreographer", "Exponential damping rails and actor framing shots"],
      ["particle-atmosphere-designer", "Volumetric embers, lanterns, and weather motes"],
      ["gltf-validator-enforcer", "Khronos glTF 2.0 zero-error export gatekeeping"],
      ["spring-bone-physicist", "Secondary hair, coat, and cable sway dynamics"],
      ["level-blockout-planner", "Sightlines, landmark spacing, and grounded pivots"],
      ["instanced-prop-optimizer", "InstancedMesh batching under 100 draw calls"],
      ["character-outfit-fitter", "Clothed all-audience apparel and clipping checks"],
    ],
  },
  {
    division: "Design & UX",
    seatId: "claude-opus",
    prop: "scroll",
    entries: [
      ["design-system-steward", "WCAG AAA carbon tokens and disciplined accent budgets"],
      ["hud-ergonomics-designer", "Unobstructed viewports and collapsible bottom docks"],
      ["typography-hierarchy-lead", "Display/body/tabular-mono pairings without clutter"],
      ["reduced-motion-advocate", "Calm static parity and gentle blink fallbacks"],
      ["mobile-responsive-refiner", "390px touch targets and zero horizontal overflow"],
      ["accessibility-tree-auditor", "Native controls, aria-labels, and keyboard shortcuts"],
      ["micro-interaction-polisher", "Sub-200ms compositor transitions and focus states"],
      ["data-table-visualizer", "Tabular probability bars and confidence readouts"],
      ["holographic-scroll-stylist", "Ancient-East MMO combat log formatting"],
      ["iconography-minimalist", "Affordance-only inline SVG glyphs"],
      ["onboarding-flow-writer", "Plain-language operator controls with zero jargon"],
      ["dark-mode-contrast-checker", "7:1+ optical compensation on dark carbon surfaces"],
      ["empty-error-state-designer", "Graceful recovery banners and WebGL fallbacks"],
      ["variant-carousel-curator", "Interactive avatar costume and expression switcher"],
      ["comic-overlay-director", "Stream-safe BRB screensaver visual gags"],
    ],
  },
  {
    division: "MCP & Ops",
    seatId: "codex",
    prop: "code",
    entries: [
      ["mcp-builder", "Local Model Context Protocol servers and safe tool schemas"],
      ["blender-mcp-guardian", "Localhost-only Blender MCP with safe-mode locks"],
      ["windows-wsl2-bridge-ops", "Windows 11 + WSL2 path and socket orchestration"],
      ["docker-sandbox-keeper", "Isolated container workspaces and clean volumes"],
      ["env-secret-hygienist", "Env-var-only templates and zero committed tokens"],
      ["ci-gate-maintainer", "Fail-closed pre-build schema and hash checks"],
      ["webhook-alert-dispatcher", "Instant owner notifications on compliance events"],
      ["service-watchdog-daemon", "Local process health checks and breaker auto-recovery"],
      ["release-handoff-scribe", "Reproducible PR proof bundles and runbooks"],
      ["dependency-license-auditor", "Permissive MIT/Apache-2.0/CC0 package verification"],
      ["local-slm-orchestrator", "Qwen 3.8 local workstation inference server routing"],
      ["gpu-vram-scheduler", "12 GB RTX 4070 Ti VRAM allocation and cooling caps"],
      ["backup-snapshot-steward", "Immutable archive exports and hash verification"],
      ["log-redaction-filter", "Stream-safe credential and path scrubbing"],
      ["dual-install-isolator", "Physical Lane A public vs Lane B local separation"],
    ],
  },
  {
    division: "Research & Intel",
    seatId: "perplexity",
    prop: "scroll",
    entries: [
      ["technical-literature-scout", "Primary docs, RFCs, and SDK changelog verification"],
      ["benchmark-comparator", "Latency, throughput, and VRAM cost comparisons"],
      ["open-source-vetter", "Commit history, maintenance health, and license checks"],
      ["sdk-migration-tracker", "Breaking API shifts across v1 and v1beta endpoints"],
      ["hardware-spec-analyst", "GPU rasterization, NVENC, and thermal envelopes"],
      ["shader-math-researcher", "FBM noise, aurora optics, and PBR BRDF equations"],
      ["solar-ephemeris-calculator", "Mount Plymouth local time-of-day sky curves"],
      ["mediapipe-gesture-researcher", "21-point hand landmark velocity and pinch thresholds"],
      ["audio-acoustics-researcher", "HRTF/PannerNode attenuation and Doppler curves"],
      ["world-lore-archivist", "Consistent canon notes for Mission OS & DREAM Online"],
      ["market-recycler-analyst", "E-waste recovery workflows and salvage cataloging"],
      ["pricing-quota-estimator", "Zero-output-token Decisions API cost modeling"],
      ["citation-verifier", "Fact-checking claims against measured repo evidence"],
      ["competitor-ux-deconstructor", "Identifying clean spatial HUD patterns"],
      ["failure-mode-cataloger", "Documenting edge cases and offline degradation paths"],
    ],
  },
  {
    division: "Security & Compliance",
    seatId: "grok",
    prop: "vault",
    entries: [
      ["age-gate-enforcer", "Mandatory 21+ age_ok >= 0.90 hard-block verification"],
      ["compliance-ledger-auditor", "SHA-256 hash-chain continuity and tamper detection"],
      ["negative-prompt-shielder", "Local-only gitignored negative prompt evaluation"],
      ["red-team-prompt-attacker", "Adversarial jailbreak and lane-crossing probes"],
      ["public-repo-scrubber", "Blocking private LAN IPs, paths, and audit dumps"],
      ["secret-scanner-sentinel", "Regex detection for tokens, PATs, and API keys"],
      ["pass2-output-inspector", "Post-agent lane-drift and policy re-verification"],
      ["seat7-escalation-triage", "Routing low-confidence calls to sole human authority"],
      ["multimodal-image-safety-judge", "Adaptive low-to-high visual compliance screening"],
      ["cors-csp-hardener", "Tightening server headers and browser isolation"],
      ["input-sanitizer-guard", "Payload size caps and untrusted prompt framing"],
      ["asset-provenance-verifier", "SHA-256 file hashes and CC0/original-work checks"],
      ["privacy-boundary-warden", "Zero cloud uploads for isolated Lane B payloads"],
      ["owner-alert-escalation-lead", "Immediate webhook pings on severe policy blocks"],
      ["lawful-archive-custodian", "Digest-only retention without storing raw user inputs"],
    ],
  },
  {
    division: "Hardware & Salvage",
    seatId: "claude-opus",
    prop: "vault",
    entries: [
      ["electrician-busbar-designer", "Copper busbar load routing and conduit layouts"],
      ["circuit-breaker-simulator", "Fault trip thresholds and physical reset sequences"],
      ["house-probe-integrator", "PowerShell local CPU/VRAM/ping telemetry ingestion"],
      ["analog-gauge-calibrator", "Retro dial needle smoothing for VRAM and latency"],
      ["ewaste-pcb-texture-mapper", "Recycled motherboard trace and solder-pad motifs"],
      ["copper-heatsink-modeler", "Finned thermal blocks and oxidized bronze accents"],
      ["salvage-drone-pathfinder", "Perimeter patrol orbits for micro-salvage bots"],
      ["rtx-4070ti-tuner", "2x DPR cap, shader pre-warm, and thermal headroom"],
      ["alienware-node-monitor", "Node A stream deck & vision relay diagnostics"],
      ["t5500-workstation-monitor", "Node B archive vault & compute bus diagnostics"],
      ["power-budget-estimator", "Wattage and thermal load heuristics per active job"],
      ["wire-harness-organizer", "Clean conduit splines connecting Dais to consoles"],
      ["driftcart-solar-mechanic", "Humor-grade solar charge telemetry for BRB gags"],
      ["ups-failover-planner", "Graceful state saves on node disconnect"],
    ],
  },
  {
    division: "Agentic & Prompts",
    seatId: "gemini",
    prop: "vision",
    entries: [
      ["prompt-engineer", "High-signal instructions and deterministic rubric wording"],
      ["decisions-api-calibrator", "noul/choice/score threshold tuning on gemini-decision-1"],
      ["rubric-scale-architect", "1-to-10 linear difficulty criteria authoring"],
      ["fallback-ladder-router", "2-rung strong/vision model redundancy chains"],
      ["hermes-roster-enforcer", "Max 1 primary + 2 companion zero-bloat task selection"],
      ["swarm-dispatcher", "Assigning specialized agents to active co-founder seats"],
      ["tie-hazard-preventer", "Alphabetical choice-key ordering safeguards"],
      ["confidence-margin-analyst", "Top-1 vs Top-2 probability spread monitoring"],
      ["context-window-trimmer", "Compact JSON serialization under token budgets"],
      ["multi-turn-state-keeper", "Thread continuity without leaking cross-lane state"],
      ["vision-triage-coordinator", "Adaptive low-to-high image resolution escalation"],
      ["claudia-persona-steward", "Drift-checked operator banter roasting Joshua only"],
      ["boardroom-ballot-synthesizer", "4/7 majority vote framing and rationale summaries"],
      ["eight-turn-benchmark-runner", "Automated latency and refusal test harness"],
      ["broadcast-thought-narrator", "Live human-readable co-founder brainstorm streams"],
    ],
  },
  {
    division: "Audio & Broadcast",
    seatId: "muse",
    prop: "shield",
    entries: [
      ["spatial-audio-engineer", "3D PannerNode positioning synced to camera orbit"],
      ["node-hum-synthesizer", "Generative low-frequency fleet ambient oscillators"],
      ["breaker-relay-foley-artist", "Crisp mechanical switch snap and reset acoustics"],
      ["cofounder-chime-composer", "Distinct harmonic chimes per seat #1 through #6"],
      ["seat7-gong-designer", "Deep resonant escalation gong for human review"],
      ["obs-1080p-frame-director", "Clean 16:9 stream composition and safe margins"],
      ["broadcast-overlay-producer", "Live thought stream and model debate captions"],
      ["lip-sync-timing-specialist", "Sub-100ms aa/viseme jaw alignment"],
      ["brb-screensaver-comedian", "Wire stretcher, blinker fluid, and driftcart gags"],
      ["ambient-volume-governor", "Safe gain ceilings and instant mute controls"],
      ["stream-redaction-producer", "Zero accidental secrets or paths on live video"],
      ["camera-cut-director", "Smooth event-driven shots with zero jarring spins"],
      ["gesture-hud-feedback-lead", "Clear visual confirmation for Flick, Gavel, and Swipe"],
      ["cinema-zen-mode-curator", "One-key HUD collapse for spotless stream capture"],
    ],
  },
  {
    division: "Testing & Verification",
    seatId: "perplexity",
    prop: "code",
    entries: [
      ["node-unit-test-author", "Fast deterministic node:test suites for pure logic"],
      ["playwright-visual-inspector", "Headless Chromium desktop/mobile visual verification"],
      ["software-webgl-tester", "SwiftShader afterDraw pacing and zero-hang checks"],
      ["schema-fuzz-tester", "Malformed JSON and boundary threshold probes"],
      ["hash-chain-tamper-tester", "Synthetic ledger mutation detection tests"],
      ["draw-call-budget-checker", "Automated <100 draw call and <5 MB asset audits"],
      ["governance-deadlock-tester", "3-3 tie verification and Seat 7 override proofs"],
      ["breaker-fault-injector", "Simulated endpoint drop and 3D click-reset tests"],
      ["gesture-worker-tester", "Synthetic 21-point landmark classification checks"],
      ["audio-bounds-validator", "Spatial gain clamping and finite frequency checks"],
      ["solar-phase-tester", "Day/dusk/night aurora color interpolation proofs"],
      ["regression-gate-runner", "Keeping all 10 original Mission Control tabs green"],
      ["smoke-latency-profiler", "Sub-300ms text triage and image latency reporting"],
    ],
  },
];

export const SWARM_148_AGENTS: readonly SwarmAgentCard[] = DIVISION_SEEDS.flatMap((group) =>
  group.entries.map(([id, specialty]) => ({
    id,
    name: id
      .split("-")
      .map((part) => (part.length <= 3 && /^(ai|3d|ui|ux|qa|ci|mcp|vrm|lod|pbr|pcb|slm|gpu|ups|obs|git|cli|api|tla|brb)$/i.test(part) ? part.toUpperCase() : part[0].toUpperCase() + part.slice(1)))
      .join(" "),
    division: group.division,
    seatId: group.seatId,
    prop: group.prop,
    specialty,
  })),
);

export const SWARM_DIVISIONS: readonly SwarmDivision[] = DIVISION_SEEDS.map((g) => g.division);

export function filterSwarmAgents(query: string, division: SwarmDivision | "All" = "All"): SwarmAgentCard[] {
  const needle = query.trim().toLowerCase();
  return SWARM_148_AGENTS.filter((agent) => {
    if (division !== "All" && agent.division !== division) return false;
    if (!needle) return true;
    return (
      agent.id.toLowerCase().includes(needle) ||
      agent.name.toLowerCase().includes(needle) ||
      agent.specialty.toLowerCase().includes(needle) ||
      agent.division.toLowerCase().includes(needle)
    );
  });
}
