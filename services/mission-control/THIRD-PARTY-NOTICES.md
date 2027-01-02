# Third-party notices — Mission OS Piece 1

This file lists the third-party software, formats and assets used by the Mission OS Piece 1
stage (`src/cards/stage/`, `src/cards/world/`, `public/claudia/`, `public/world/`), with license,
copyright line, URL and the changes made here.

## Runtime packages already in this app (unchanged)

| Package | License | Copyright | URL | Use here |
| --- | --- | --- | --- | --- |
| three.js (`three` 0.187) | MIT | Copyright © 2010-2026 three.js authors | https://github.com/mrdoob/three.js | WebGL rendering for the live 3D World, the sea backdrop and the three Claudia looks. Not modified. `RoomEnvironment` from `three/examples/jsm/environments/RoomEnvironment.js` gives the soft studio reflections for gold, copper and glass. |
| meshoptimizer (WASM decoder bundled inside three.js, `three/examples/jsm/libs/meshopt_decoder.module.js`) | MIT | Copyright © 2016-2022 Arseny Kapoulkine | https://github.com/zeux/meshoptimizer | Ships inside the three.js package; not loaded or modified by Piece 1 because the pack's glTF models were not present (see "Pack not present" below). The MIT notice is kept here for when a glTF using meshopt compression is loaded. |
| Vue (`vue` 3.5) | MIT | Copyright © 2013-present Yuxi (Evan) You | https://github.com/vuejs/core | Component framework for every screen here. Not modified. |
| Vite (`vite` 7) and `@vitejs/plugin-vue` | MIT | Copyright © 2019-present VoidZero Inc. and Vite contributors; plugin: Copyright © 2018-present Evan You | https://github.com/vitejs/vite | Build tool and single-file component compilation. Not modified. |

## Code written for this ticket (original, MIT-compatible)

- `src/cards/stage/` and `src/cards/world/` were written from scratch for this ticket, following the
  ticket text. No code was copied from GPL/AGPL projects, Unsloth Studio, Live2D or Spine.
- The iris wipe (`transition/iris-wipe.css` in the ticket's pack) was **not present**. An original
  iris wipe is implemented in `src/cards/stage/ClaudiaStage.vue` (`.iris-wipe`, `@keyframes iris-open`,
  `clip-path: circle(...)` from the centre) and is original to this ticket.
- `src/cards/world/kit.ts` (procedural canvas textures, sky dome, stars, moon disc, glow) is original.
- `src/cards/stage/looks/params.ts`, `realistic.ts`, `fire.ts`, `redhair.ts` are original procedural
  figures. No borrowed sample characters, art, sounds, fonts or logos are used.

## Claudia models — the pack (`mission-os-pack-v7.zip`) was not present

The ticket lists `model/real/claudia-real.glb`, `model/real/real.js`, `model/fire/pts.js`,
`model/fire/fire.js`, `model/claudia.glb`, `world/world.js`, `art/`, `look/`, `motion/avatar-motion.ts`
and `transition/iris-wipe.css` inside `mission-os-pack-v7.zip`. The zip was not attached to this
machine (searched the whole disk and the usual folders; zero hits), so none of those files were used.
The ticket names **MPFB / MakeHuman (CC0)** as the origin of the realistic Claudia model in the pack.
No MPFB/MakeHuman mesh or derivative is included in this branch; the realistic, fire and red-haired
Claudia looks here are original procedural three.js geometry that follows the pack description
(adult woman, red hair, dark striped suit, 15 viseme mouth shapes, 8 faces, 3 orbiting fireballs,
red-haired figure with a drawn mouth overlay and a held state sign).

- MPFB / MakeHuman: CC0 1.0 Universal (public domain dedication). https://static.makehumancommunity.org/mpfb.html — not bundled, see above.

## Fonts

No web fonts are fetched by Piece 1. The stage uses a rounded system font stack
(`"Nunito", "Quicksand", "Varela Round", ui-rounded, "SF Pro Rounded", "Segoe UI", system-ui`) that
resolves to fonts already on the machine, so nothing is downloaded at runtime. (The older workbench
tabs keep the font links that were already in `index.html` before this ticket.)

## Art

All pictures in `public/world/cards/` (six card pictures), `public/world/places/` (four place stills)
and `public/claudia/looks/` (three look stills) were generated for this ticket as original art with
no company names, logos, characters or text, and are released under the same terms as the repo.
