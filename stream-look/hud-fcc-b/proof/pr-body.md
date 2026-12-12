## Job B — Claudia operations HUD

Lane **fcc-b**, model **Kimi K3.1 Pro**. This branch starts from current `main` and places the HUD over the selected `stream-look/background-fcc-glm/index.html`. The judged fcc-b Job A offering and its pull request are unchanged.

The HUD includes Claudia's empty avatar frame at top left, a four-action hotbar at bottom centre, a five-job live tracker at right, and a selectable three-PC map at top right. The phone layout stacks the panels and keeps the hotbar inside the viewport. Green edge light is reserved for the selected/actionable controls; failure text is red. The tracker watches `window.missionState.jobs` and re-renders when that array changes.

## Eyes gate

**PASS — round 3.** Rendered headlessly in Playwright Chromium with `--enable-unsafe-swiftshader`. No outside requests occurred.

| Viewport  | Alive at rest: changed pixels in 0.5 s | Changed by >2/255 | Purple maximum | Reduced motion |
| --------- | -------------------------------------: | ----------------: | -------------: | -------------: |
| 1920×1080 |                                86.025% |           52.767% |       0.00000% | 0.000% changed |
| 390×844   |                                85.392% |           60.156% |       0.00000% | 0.000% changed |

The rest-motion gate is at least 2%; the purple gate is below 0.5%. All ten required state captures passed. The five text colours measure **18.226:1, 12.519:1, 8.920:1, 12.971:1, and 7.795:1** against the panel base, so every text colour clears 7:1.

### Desktop: reference beside offering

![Desktop reference beside the fcc-b HUD](https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY-sandbox/stream-look-fcc-b-hud-main/stream-look/hud-fcc-b/proof/comparison-desktop.png)

### Phone: reference beside offering

![Phone reference beside the fcc-b HUD](https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY-sandbox/stream-look-fcc-b-hud-main/stream-look/hud-fcc-b/proof/comparison-phone.png)

### All ten required states

![Desktop and phone HUD contact sheet](https://raw.githubusercontent.com/Trollz1004/ANTIGRAVITY-sandbox/stream-look-fcc-b-hud-main/stream-look/hud-fcc-b/proof/contact-sheet.png)

Individual PNGs and complete measurements are in `stream-look/hud-fcc-b/proof/`. `metrics.json` records all five states at both sizes, contrast ratios, and zero external requests.

### Rounds

- **Round 1:** Built the dark glass HUD, original three-PC map, live job rows, avatar frame, and hotbar. The numeric gate passed.
- **Round 2:** Layout inspection found the phone hotbar using its intrinsic width. Fixed its pointer events and width constraints, added a viewport-fit assertion, added contrast checks, and re-rendered. The numeric gate passed.
- **Round 3:** Pulled `main`, moved only the HUD work to a fresh main-based branch, replaced the provisional background with the selected `background-fcc-glm`, and regenerated every picture and measurement. The numeric gate passed.

The comparison sheets set the offering directly beside Josh's references. This runtime cannot ingest images, so it does not claim a human-style visual review; the head chef retains the final visual verdict.

## Checks

- Red test first: `node stream-look/background-fcc-b/proof/gate.mjs --job=hud --round=1` failed with `hud index.html must exist` before the HUD implementation.
- Final green test: `node stream-look/hud-fcc-b/proof/gate.mjs --job=hud --round=3` — **PASS**.
- Formatter: `npx prettier --check --single-quote stream-look/hud-fcc-b/index.html stream-look/hud-fcc-b/proof/gate.mjs stream-look/hud-fcc-b/proof/pr-body.md` — **PASS**.
- Runtime checks: five jobs render, selected main background is live, phone panels stack, phone hotbar fits, no horizontal overflow, reduced motion is still, and no outside requests occur.
- No production libraries, external assets, fonts, game art, or external licences are used. Playwright (Apache-2.0) is used only for the requested proof.

## Done / left

Done: Job B over the selected main background, with all required proof pictures and numbers. Left: the head chef's visual judgment. Nothing was merged, and no other lane's folder was changed.

Agent files current: no agent file changed by this pull request.
