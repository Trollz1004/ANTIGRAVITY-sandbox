# Local RTX 4070 Ti Workstation Launch Guide

This guide covers running the **3D Command Sanctuary**, **Gemini Decision 1 (`gemini-decision-1`) Dual-Lane Compliance Gate**, **Electrician Mode Telemetry Probe**, and **Headless Blender MCP** on a local Windows 11 / WSL2 RTX 4070 Ti workstation while preserving all public-repo hygiene rules.

---

## 1. Quick Start (Mission Control + 3D Command Sanctuary)

The 3D Command Sanctuary runs 100% locally with **zero external API keys required**.

```bash
npm install
npm run dev
```

Open `http://localhost:3000`. Mission Control opens directly to the **3D Command Sanctuary**:

- **Hotkeys**:
  - `E` — Toggle **Electrician Mode** (copper busbar conduits, clickable 3D circuit breakers, retro-analog VRAM/CPU/ping dials)
  - `B` — Toggle **Broadcast Mode** (live co-founder brainstorm stream)
  - `S` — Toggle **Trollz BRB / Screen Saver** comic overlay
  - `H` — Collapse / expand the bottom Control Dock
- **All 10 original evaluation proof tabs** remain intact alongside the new **3D Command Sanctuary** and **Decision Gate (v1beta)** tabs.

---

## 2. Enabling Live `gemini-decision-1` Cloud Routing (Lane A)

Copy `.env.example` to `.env` (gitignored) and set your server-side variables:

```bash
cp .env.example .env
```

Set:

- `GEMINI_API_KEY` — Enables real server-side calls to `gemini-decision-1` on `v1beta` (`ai.decisions.create`, zero output tokens). Never committed to git and never exposed to the browser.
- `COMPLIANCE_ALERT_WEBHOOK_URL` — Optional webhook that receives digest-only JSON alerts (`decisionId`, `lane`, `disposition`, `ruleCodes`, `inputSha256`) on hard `age_ok` / minor refusals.
- `HOUSE_PROBE_TOKEN` — Shared secret checked on `POST /api/telemetry/probe`. Needed when the probe runs on another PC than Mission Control. Without it, only this PC may report. Setting it also lets other devices on your network connect to Mission Control; without it (and without `PREVIEW_HOSTNAME`) the page server listens on this PC only.

### Beta API Notes (`gemini-decision-1`)

- `gemini-decision-1` is a Beta model hosted on the `v1beta` Decisions API (`@google/genai >= 3.2.0`).
- It scores typed `noul`, `choice`, and `score` questions over shared multimodal inputs (`text`, `image`) and produces **zero output tokens**.
- It never writes replies — reasoning models handle generation after the Decision Gate chooses the lane, skill, and model ladder.
- If `GEMINI_API_KEY` is omitted, Lane A cloud evaluations return an explicit HTTP 503 error (never simulated), while Stage 0 local shield refusals and Lane B local-only routing still run deterministically.

### Running the Standalone CLIs & 8-Turn Test Suite

```bash
# Node.js CLI
node scripts/decision-router.mjs --run-tests

# Python CLI
python3 tools/decision/decision_compliance_router.py --run-tests
```

---

## 3. Dual-Lane Privacy & Local Negative-Prompt Shield

- **Lane A (`A_SFW`)**: Public / stream-safe turns. Screened locally first, then routed through Pass 1 + Pass 2 on `gemini-decision-1` with a hard `age_ok >= 0.90` gate.
- **Lane B (`B_ADULT_LOCAL`)**: Strictly isolated to local workstation models (`local-ollama-lane-b` on RTX 4070 Ti). Raw Lane B prompts and images are **never** forwarded to cloud APIs or written to the compliance ledger.
- **Local Negative-Prompt File**: Copy `config/negative-prompts.example.json` to `config/negative-prompts.local.json` (gitignored via `config/*.local.json`) to maintain private local-only blocklists without ever committing them to the public repository.
- **Audit Ledger**: Stored locally in `.mission-control-audit/` (gitignored) as a SHA-256 hash-chained, digest-only log.

---

## 4. Electrician Mode Telemetry (`house-probe.ps1`)

On each Windows workstation (Alienware, T5500, or Studio-4070Ti), run the PowerShell probe with environment variables:

```powershell
$env:MISSION_CONTROL_URL = "http://localhost:3000"
$env:HOUSE_NODE_ID       = "studio-4070ti"   # alienware | t5500 | studio-4070ti
$env:HOUSE_PROBE_TOKEN   = "your-token"   # needed when Mission Control runs on another PC

.\tools\telemetry\house-probe.ps1
```

Press `E` inside the 3D Command Sanctuary to watch live compute pulses stream across the copper busbars into the consoles and Seat 7 Dais.

---

## 5. Headless Blender MCP & Fast-Anything Asset Pipeline

All custom avatar exports enforce `DISABLE_TELEMETRY=true`, `BLENDER_MCP_SAFE_MODE=1`, localhost-only execution, Poly Haven CC0 materials only, 23-bone VRM rig checks, LOD0 (≤20k) / LOD1 (≤8k) / LOD2 (≤2k) budgets, and the `< 5 MB` file-size gate:

```bash
# Dry-run budget check without launching Blender
python3 tools/blender/blender_3d_studio_mcp.py --dry-run

# Full headless export inside Blender
DISABLE_TELEMETRY=true BLENDER_MCP_SAFE_MODE=1 \
  blender --background --python tools/blender/blender_3d_studio_mcp.py -- --seat gemini --variant operator-standard

# Fast-Anything batch GLB verifier (uses Rust bindings if installed, multiprocessing otherwise)
python3 tools/pipeline/fast_3d_pipeline.py --scan assets/studio
```
