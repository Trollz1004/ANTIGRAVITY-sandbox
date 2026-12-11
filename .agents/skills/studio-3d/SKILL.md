# studio-3d

Use this skill for any 3D studio work in this repo: character sheets, VRM and
GLB import, Blender builds, levels of detail, exports and their gates. It is a
map, not a second copy of the brief. Read the brief first:
`docs/handoffs/FREEBUFF-3D-STUDIO-BRIEF-2026-12-09.md`.

Related skills used with this one: `house-look`, `impeccable`, `hallmark`,
`motion`.

## Where the contract lives

| Thing | Path |
| --- | --- |
| One character sheet, version 1 | `services/mission-control/src/characters/character-sheet.v1.schema.json` |
| Claudia's sheet | `services/mission-control/src/characters/claudia.character.json` |
| Shared VRM humanoid bone names | `services/mission-control/src/characters/vrm-humanoid-bones.json` |
| Sheet gate (fails closed) | `scripts/lib/character-sheet.mjs`, `scripts/verify-character-sheets.mjs` |
| Sheet gate at build and dev | `services/mission-control/vite-plugins/characterSheetGate.ts` |
| Studio GLB contract | `scripts/lib/studio-glb.mjs` |
| Studio GLB mount gate | `scripts/verify-studio-glb.mjs` |
| GLB round trip | `scripts/round-trip-glb.mjs` |
| Studio GLB tests | `scripts/studio-glb.test.mjs` |
| Headless Blender builder | `tools/blender/build_mannequin.py` |
| Proof renderer | `tools/blender/render_mannequin.py` |
| Blender rig check | `tools/blender/check_rig.py` |
| Rig fixture and manifest | `assets/studio/mannequin/` |
| Proof images (pipeline) | `docs/proof/2026-12-09-studio-pipeline/` |
| Proof images (runtime) | `docs/proof/2026-12-09-studio-runtime/` |

## How to run each

Install the studio tools once at the repo root. They are separate from the
workbench install:

```bash
npm install
```

Build the rig fixture with Blender headless. On this Windows node Blender 5.3
is at the path below; on a machine with `blender` on PATH use `blender`.

```bash
npm run studio:mannequin   # needs blender on PATH
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b \
  -P tools/blender/build_mannequin.py -- --out assets/studio/mannequin
```

Check the mount gate and the round trip:

```bash
npm run studio:check       # exit 0 only when all three LODs may mount
npm run studio:roundtrip   # exit 0 only when bones, materials and expressions survive
npm run studio:rig         # needs blender on PATH; reads the exported rig back
npm run studio:test
```

Render the proof set from the exported GLBs:

```bash
"C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b \
  -P tools/blender/render_mannequin.py -- \
  --glb assets/studio/mannequin --out docs/proof/2026-12-09-studio-pipeline
```

## The two contracts, side by side

- **Bones.** The 20 core VRM humanoid bones are required. Any bone from the
  optional list is allowed, per character. Claudia declares the 20 core bones
  plus `leftEye` and `rightEye`. The fixture adds `jaw`. Both pass because a
  character does not have to use every optional bone. The gate checks the core
  set, not an exact list.
- **Budget.** A character sheet carries the character's own budget. Claudia is a
  stream character: 60,000 triangles at full detail, 2048 px textures, no LOD
  list. The studio fixture is an NPC-class pipeline test: 20,000 / 8,000 / 2,000
  triangles per level. The sheet gate checks the sheet; the studio gate checks
  each GLB against its manifest budget. They are different assets, not two
  claims about one asset. A manifest budget may be lower than the class ceiling,
  never higher. Do not move Claudia onto the fixture budget without a measured
  reason.

## What the gate refuses

- a missing or mismatched SHA-256, a missing source, or a license the studio
  does not accept;
- a file over 5 MB, a path outside the repo, or a missing file;
- a triangle count over the LOD budget, a budget above the class ceiling, or
  levels that do not get smaller;
- a joint that is not a VRM humanoid bone, or a missing core bone;
- a vertex without normalized skin weights, or no materials;
- LOD0 without the `blink`, `happy` and `aa` morph targets;
- a Khronos validator error.

## Current state and blockers

- The fixture is an original, fully clothed mannequin, not Claudia. Three LODs:
  6,400 / 3,200 / 1,600 triangles. Validator: 0 errors, 0 warnings, 0 hints.
- Claudia is still procedural three.js geometry. Her sheet says
  `rig.bound: false`; binding her is Job 5 work and is not done.
- The drop box `assets/3d-inbox` holds only `README.txt`. No real VRM 0.x or
  1.0 file has loaded. The runtime loader is built: `GLTFLoader` plus
  `@pixiv/three-vrm`, a local GLB/VRM input and a live audit. It is tested with
  the GLB fixture only. A local file must be self-contained: the loader allows
  the file itself and data URIs, and rejects any network resource.
- There are no textures, so texture compression and baking are not exercised.
- The fixture mounts in the Studio tab. Software WebGL measured 29–30 fps at
  1280 x 800; a GPU run is not measured.
- This harness did not use Blender MCP. The headless scripts are the
  reproducible path; live Blender MCP is still to be wired and pinned.

## Rules that still bind every change

Clean lane only; every character wears at least a basic outfit; original
designs only; no browsing or downloads from websites; outside assets only from
the inbox or Poly Haven through Blender MCP, each with source, license and
SHA-256; under 5 MB per asset; no game content; no secrets; pull requests only,
never merge.
