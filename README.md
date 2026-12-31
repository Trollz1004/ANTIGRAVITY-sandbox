# CLAUDE's N Joshua's Mission OS sandbox

<p align="right"><img src="https://img.shields.io/badge/%23TEAMCLAUDEFORLIFE-product--first-2ea043?style=flat-square&labelColor=0d1117" alt="#TeamClaudeForLife product-first" /></p>

<p align="center">
  <img src="https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY/main/assets/teamclaudeforlife-meme.jpg" alt="Me reviewing code written by Claude before pushing it to prod - #TeamClaudeForLife" width="520" />
</p>

<p align="center">
  <a href="https://github.com/Trollz1004/dream-online/blob/main/docs/tribute/claude-tribute.mp4"><b>The picture became a video.</b></a><br/>
  <sub>Joshua's tribute to Claude, September 2026. Made by a founder who does not write code, for the model that writes it with him.<br/>
  Unofficial fan tribute. Not affiliated with or endorsed by Anthropic, Google, xAI or OpenAI; all marks belong to their owners.</sub>
</p>

Public working area for Mission OS 3D integration work. This branch holds the
November 29 2026 evaluation of five MIT tools plus the LightX2V SFW asset stage,
wired into a live, tablet-friendly proof workbench, and Claudia's source-authored
3D operator stage.

## This repo is public

Josh works in the open. This repo is public, like the mono repos and DREAM Online,
and it stays public. Do not propose to make it private.

- No secret, token, key, password, `.env` file or personal data. Name environment
  variables only.
- No private host address, LAN IP, internal audit dump, or a path that names your
  user folder. Internal audits stay in the claude-to-claude vault.
- All-audience content only. No adult-lane content or assets. The SFW gates stay on.
- Pull requests only. Never merge.

## What is in here

| Path | Purpose |
| --- | --- |
| `services/mission-control/` | Vite + Vue + Three.js workbench: tabs for evidence, the boardroom, Claudia's stage, the studio import and her window cards. |
| `services/window-cards/` | Local helper for the Windows tab: lists, opens, switches and closes windows by mouse or voice. Read its README for the safety rules and what is tested. |
| `services/desktop-shell/` | Small desktop app that floats the figure and the ON AIR sign over other apps without taking the keyboard. Its README says what is proven and what is not yet. |
| `services/ai-notices/` | How the AI team reaches the owner on that screen: notices, and post drafts to approve. Posts nothing itself. |
| `services/mission-control/src/components/ClaudiaAvatar.vue` | Claudia: original non-human three.js geometry, no external mesh, texture or rig. |
| `services/mission-control/src/claudia/` | Vendored Claudia prompt copy, source snapshot, provenance and asset hashes. |
| `services/mission-control/src/studio/` | Runtime GLTF/VRM loader, stage and live audit for tab 10. |
| `services/hermes-router/src/rosterLoader.ts` | Roster policy: max 1 primary role, max 2 companion skills, blocked engines. |
| `.agents/skills/roster-index.json` | The verified role index the loader reads. |
| `specs/` | TLA+ models of the Lead Orchestrator dispatch lock (buggy and fixed). |
| `scripts/verify-lightx2v-assets.mjs` | SHA-256 + sign-off + SFW boundary gate for staged 3D assets. |
| `scripts/verify-studio-glb.mjs` | Studio GLB mount gate: hashes, LOD budgets, VRM bones, expressions and the Khronos validator. |
| `tools/blender/` | Headless Blender builder and proof renderer for the studio rig fixture. |
| `assets/studio/` | Exported GLB levels of detail and their manifest, with SHA-256. |

Evaluation scratch clones live in `dev-eval-nov29/`, which is gitignored.

## Run the workbench

```bash
cd services/mission-control
npm install
npm run dev        # http://localhost:3001
npm run typecheck && npm run build
```

The "Run TLA+ Check" button on tab 3 shells out to the real `everystate` CLI,
which `npm install` provides as a dev dependency.

## Verify the gates

```bash
node --test services/hermes-router/src/rosterLoader.test.ts
node --test scripts/verify-lightx2v-assets.test.mjs
node scripts/verify-lightx2v-assets.mjs   # exit 1 until Fable signs off
node --test services/mission-control/src/claudia/soul.test.ts
node --test services/mission-control/src/characters/sheet.test.ts
node --test services/mission-control/src/ui/toggle-labels.test.ts
node --test scripts/verify-character-sheets.test.mjs
node scripts/verify-character-sheets.mjs  # exit 0: every character sheet mounts
node --test scripts/verify-claudia-assets.test.mjs
node scripts/verify-claudia-assets.mjs    # exit 0: Claudia's source assets verified
```

## Studio pipeline

The studio tools install once at the repo root, separate from the workbench
install above:

```bash
npm install
npm run studio:check      # GLB mount gate; exit 0 only when all three LODs mount
npm run studio:roundtrip  # read, write, read again, compare bones, materials and expressions
npm run studio:rig        # needs blender on PATH; reads the exported rig back
npm run studio:test
```

`tools/blender/build_mannequin.py` builds an original, fully clothed rig
fixture headless, with the VRM humanoid bone names and `blink`, `happy` and
`aa` morph targets. It exports three GLBs and their manifest. The current
fixture is 6,400 triangles at full detail, 3,200 at the middle level and 1,600
at the lowest; all three pass the Khronos validator with zero errors, warnings
or hints. The gate also refuses a manifest budget above the class ceiling
(20,000 / 8,000 / 2,000 triangles). This fixture is not Claudia. She is still
procedural geometry with `rig.bound: false`.

The runtime loader is built: `GLTFLoader` plus `@pixiv/three-vrm`, a local
GLB/VRM file input, and a live audit on tab 10. It is tested with the GLB
fixture. No real VRM has loaded, because `assets/3d-inbox` holds only its
`README.txt`. The fixture mounts at 29–30 fps under software WebGL at
1280 x 800; a GPU run is not measured. See `.agents/skills/studio-3d/SKILL.md`
for the paths, commands and blockers.

## Character sheets

One sheet per character lives in
`services/mission-control/src/characters/<id>.character.json`. The versioned
contract is `character-sheet.v1.schema.json` in the same folder. A sheet names
the character, role, body, all six outfit slots, materials, animation set,
expressions, voice license, persona soul file, audited assets and size budget.
Every humanoid declares the VRM humanoid bone names from
`vrm-humanoid-bones.json`, so one animation library can drive all of them.

The gate fails closed: an unknown schema version, an audience other than
all-audience, an uncovered body, an unknown bone, an unknown license, a missing
hash or a hash that does not match the file means the character does not load.
The gate runs when the workbench builds and when the dev server starts, so a bad
sheet stops the build or the server instead of waiting for someone to remember
the command. While the dev server runs, a changed sheet is checked again and an
error overlay appears if it stops mounting.

Claudia's prompt copy is drift-tested against its vendored snapshot. To compare it
with a fresh local ANTIGRAVITY checkout as well:

```bash
node scripts/check-claudia-soul.mjs \
  --source ../ANTIGRAVITY/.agents/subagents/claudia/SOUL.md
```

## Third-party notice

Evaluation targets keep their own licences: `electricsheephq/lcm-x`,
`mattzcarey/everystate`, `msitarzewski/agency-agents`, `100yenadmin/hermes-plan-mode`,
`aidenleads/css-animation-snippets` are MIT; `ModelTC/LightX2V-Skills` is MIT as
well (not Apache-2.0). The motion layer in `services/mission-control/src/motion.css`
is adapted from `aidenleads/css-animation-snippets` (MIT).

No credentials are stored in this repository. LightX2V is referenced by
environment variable name only: `LIGHTX2V_API_KEY`, `LIGHTX2V_CLOUD_API_KEY`,
`LIGHTX2V_BASE_URL`. Secret scanning and push protection are on, so GitHub blocks
a pushed secret that matches a supported pattern.
