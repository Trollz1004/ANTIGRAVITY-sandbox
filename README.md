# Mission OS sandbox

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
| `services/mission-control/` | Vite + Vue + Three.js workbench: nine tabs of evidence, boardroom and Claudia's stage. |
| `services/mission-control/src/components/ClaudiaAvatar.vue` | Claudia: original non-human three.js geometry, no external mesh, texture or rig. |
| `services/mission-control/src/claudia/` | Vendored Claudia prompt copy, source snapshot, provenance and asset hashes. |
| `services/hermes-router/src/rosterLoader.ts` | Roster policy: max 1 primary role, max 2 companion skills, blocked engines. |
| `.agents/skills/roster-index.json` | The verified role index the loader reads. |
| `specs/` | TLA+ models of the Lead Orchestrator dispatch lock (buggy and fixed). |
| `scripts/verify-lightx2v-assets.mjs` | SHA-256 + sign-off + SFW boundary gate for staged 3D assets. |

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
