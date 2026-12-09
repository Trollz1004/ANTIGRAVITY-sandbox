# Character sheets, one toggle fix — proof 2026-12-09

Headless Chromium screenshots on `feat/character-sheets`. The before set is
`main` at `6adff5e`; the after set is the same page on the branch. Desktop is
1280 x 900; phone is 390 x 844. The reduced-motion shots were taken with the
header toggle ON, and the page reported `data-motion="off"`.

| File | What it shows |
| --- | --- |
| `01-toggle-before.png` | The bug: Reduced Motion box ticked, words say off |
| `02-toggle-after.png` | The fix: box clear, words say off |
| `03-toggle-reduced-motion-on.png` | Ticked box and words say on |
| `04-side-by-side-toggle.png` | Before and after, one under the other |
| `05-side-by-side-stage.png` | Claudia before and after the sheet: no visible change |
| `06-claudia-desktop.png` | Full tab after the move |
| `07-claudia-phone.png` | Full tab at phone width |
| `08-claudia-reduced-motion.png` | Full tab with Reduced Motion ON |
| `09-stage-phone.png` | The stage at phone width |

## Measurements

- Stage render: **24,692 triangles**, **55 draw calls**, **0 bytes of texture
  memory** (no texture maps), **60.1 fps** over 121 frames / 2.0 s at 1280 x 900.
- Before and after use the same geometry and palette; the side-by-side is the
  no-visible-change proof. The captures are not pixel-identical: the idle loop
  phase and the mote scatter are not frame-locked between page loads. The page
  now prints the measured triangle and draw counts into the stage's data
  attributes, so the number is not typed in.
- No turntable in this set. This job moves Claudia onto a sheet and changes no
  pose, material or camera; the four-angle turntable belongs to Job 5, when her
  bound rig and GLB export exist. Saying that plainly is better than faking one.

## Checks at this commit

- install (`npm ci`) exit 0; typecheck exit 0; build exit 0.
- roster 10/10; boardroom 14/14; TLA+ plugin 1/1; Claudia soul 6/6; soul drift
  check 4/4.
- character sheet tests 20/20; sheet gate 1 mounted / 0 blocked; Claudia gate
  3 mounted / 0 blocked; Claudia gate tests 7/7; toggle label tests 3/3.
- LightX2V gate tests 10/10; LightX2V gate exit 1 by design (0 mounted, 1
  blocked: missing file, missing SHA-256, missing Fable sign-off).
- Live soul drift check: ok against the local ANTIGRAVITY clone at `f7b45720`.
- Gate wiring: with Claudia's audience changed to `adult`, `npm run build` exited
  1 and `vite` exited 1 before serving. Both named `AUDIENCE_NOT_ALL`. The
  sheet was restored and the gate then mounted 1 / blocked 0.
