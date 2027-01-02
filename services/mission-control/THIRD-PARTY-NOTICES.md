# Third-party notices — Mission OS Piece 1

This file lists the third-party software, formats and assets used by the Mission OS Piece 1
stage (`src/cards/stage/`, `src/cards/world/`, `public/claudia/`, `public/world/`), with license,
copyright line, URL and the changes made here.

## Runtime packages already in this app (unchanged)

| Package | License | Copyright | URL | Use here |
| --- | --- | --- | --- | --- |
| three.js (`three` 0.187) | MIT | Copyright © 2010-2026 three.js authors | https://github.com/mrdoob/three.js | WebGL rendering for the live 3D World, the sea backdrop and the three Claudia looks. Not modified. `RoomEnvironment` from `three/examples/jsm/environments/RoomEnvironment.js` gives the soft studio reflections for gold, copper and glass. |
| meshoptimizer (WASM decoder bundled inside three.js, `three/examples/jsm/libs/meshopt_decoder.module.js`) | MIT | Copyright © 2016-2022 Arseny Kapoulkine | https://github.com/zeux/meshoptimizer | Loaded with three.js `GLTFLoader` to decode the meshopt-compressed pack model `public/claudia/models/claudia-real.glb`. Not modified. |
| Vue (`vue` 3.5) | MIT | Copyright © 2013-present Yuxi (Evan) You | https://github.com/vuejs/core | Component framework for every screen here. Not modified. |
| Vite (`vite` 7) and `@vitejs/plugin-vue` | MIT | Copyright © 2019-present VoidZero Inc. and Vite contributors; plugin: Copyright © 2018-present Evan You | https://github.com/vitejs/vite | Build tool and single-file component compilation. Not modified. |

## Code written for this ticket (original, MIT-compatible)

- `src/cards/stage/` and `src/cards/world/` were written from scratch for this ticket, following the
  ticket text. No code was copied from GPL/AGPL projects, Unsloth Studio, Live2D or Spine.
- The pack's `transition/iris-wipe.css` was not copied into the repo. An original iris wipe is
  implemented in `src/cards/stage/ClaudiaStage.vue` (`.iris-wipe`, `@keyframes iris-open`,
  `clip-path: circle(...)` from the centre) and is original to this ticket.
- `src/cards/world/kit.ts` (procedural canvas textures, sky dome, stars, moon disc, glow) is original.
- `src/cards/stage/looks/params.ts`, `realFace.ts`, `fire.ts`, `redhair.ts` are original. `realistic.ts`
  is original code that sets up materials, lights, shadows and the rig for the pack's CC0 GLB (below).
  No borrowed text, sounds, fonts or logos are used.

## Claudia realistic model — from the ticket pack (`mission-os-pack-v7.zip`)

The zip was attached for this follow-up. Only `model/real/claudia-real.glb` from the pack is used,
imported unchanged as `public/claudia/models/claudia-real.glb` (2,260,596 bytes, meshopt-compressed
glTF with the pack's 34 morph targets and 9 materials). The ticket names **MPFB / MakeHuman (CC0)**
as the origin of the body, face and suit mesh parts; the hair is the pack author's own.
`src/cards/stage/looks/realistic.ts` loads it with three.js `GLTFLoader` + `MeshoptDecoder` and
sets skin, hair, eye, suit and teeth materials, lights, shadows and eye bones; `realFace.ts` maps the
8 faces and mouth visemes to the model's own morph targets.

The rest of the pack was not copied into the repo: `world/`, `model/fire/`, `model/claudia.glb`
(the red-haired look), `art/`, `look/`, `motion/avatar-motion.ts` and `transition/iris-wipe.css`.
The Fire and Red-haired looks and the 3D World stay the original procedural work described above.

- MPFB / MakeHuman: CC0 1.0 Universal (public domain dedication). https://static.makehumancommunity.org/mpfb.html — used as the origin of the realistic model above.

## Fonts

No web fonts are fetched by Piece 1. The stage uses a rounded system font stack
(`"Nunito", "Quicksand", "Varela Round", ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui`) that
resolves to fonts already on the machine, so nothing is downloaded at runtime. (The older workbench
tabs keep the font links that were already in `index.html` before this ticket.)

## Art

All pictures in `public/world/cards/` (six card pictures) and `public/world/places/` (four place
stills) were generated for this ticket as original art with no company names, logos, characters or
text. `public/claudia/looks/realistic.jpg` is a screenshot of the pack's real GLB rendered in this app;
`fire.jpg` and `redhair.jpg` remain original generated art for the two procedural looks. The proof
pictures in `public/world/proof/` are screenshots of the app.
