## Job A — the moving background

Lane **fcc-b**, model **Kimi K3.1 Pro**. One self-contained WebGL2 page with a full-screen triangle, a six-octave domain-warped green aurora, dimensional carbon weave, job-reactive intensity and speed, a three-second red failure flare, DPR capped at 2, reduced-motion freeze, and a one-line CSS fallback.

## Eyes gate

**PASS — round 1.** Rendered headlessly in Playwright Chromium with `--enable-unsafe-swiftshader`. No outside requests occurred.

| Viewport  | Alive at rest: changed pixels in 0.5 s | Changed by >2/255 | Purple maximum | Reduced motion |
| --------- | -------------------------------------: | ----------------: | -------------: | -------------: |
| 1920×1080 |                                50.899% |           24.321% |       0.00000% | 0.000% changed |
| 390×844   |                                24.721% |           11.686% |       0.00000% | 0.000% changed |

The rest-motion gate is at least 2%; the purple gate is below 0.5%. The red-flare captures are taken 1.25 seconds into the flare so the travelling line is inside both viewports.

### Desktop: reference beside offering

![Desktop reference beside the fcc-b background](https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY-sandbox/stream-look-fcc-b/stream-look/background-fcc-b/proof/comparison-desktop.png)

### Phone: reference beside offering

![Phone reference beside the fcc-b background](https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY-sandbox/stream-look-fcc-b/stream-look/background-fcc-b/proof/comparison-phone.png)

### All ten required states

![Desktop and phone contact sheet](https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY-sandbox/stream-look-fcc-b/stream-look/background-fcc-b/proof/contact-sheet.png)

Individual PNGs and complete measurements are in `stream-look/background-fcc-b/proof/`. `metrics.json` includes all five states at both sizes, mean colour, DPR 3 cap verification, key controls, and the fallback check.

### Rounds

- **Round 1:** Built the interlaced carbon bundles with fibre-level shading and anisotropic green streaks. Added the state-reactive flare, then moved the proof capture to 1.25 seconds after the initial check showed the flare still outside the phone viewport. Re-rendered every state. All numeric gates pass.

The comparison sheets set the offering directly beside Josh's references. This runtime cannot ingest images, so it does not claim a human-style visual review; the head chef retains the final visual verdict.

## Checks

- Red test first: `node stream-look/background-fcc-b/proof/gate.mjs` failed with `background index.html must exist` before implementation.
- Green test: `node stream-look/background-fcc-b/proof/gate.mjs --round=1` — **PASS**.
- Formatter: `npx prettier --check --single-quote stream-look/background-fcc-b/index.html stream-look/background-fcc-b/proof/gate.mjs` — **PASS**.
- No production libraries, external assets, fonts, or licences are required. Playwright (Apache-2.0) is used only for the requested proof.

## Done / left

Done: Job A and all required proof pictures and numbers. Left: the head chef's visual choice between offerings. Nothing was merged.

Agent files current: no agent file changed by this pull request.
