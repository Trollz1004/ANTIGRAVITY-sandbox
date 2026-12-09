# Freebuff Claudia report — 2026-12-09

## Outcome

Claudia's body-only 3D stage is in the Mission OS workbench as tab 9. It is an
original, clearly non-human, all-audience design, built only from three.js
geometry written in this repo. Pull request #3 is open and ready for Claude's
review. I did not merge it.

## Where the work is

- Repository: `Trollz1004/ANTIGRAVITY-sandbox`
- Branch: `feat/claudia-avatar`, based on `feat/eval-nov29-workbench` at `16db61d`
- Pull request: https://github.com/Trollz1004/ANTIGRAVITY-sandbox/pull/3

This run was on the Freebuff machine, not on STUDIO-4070TI. The work sits in a
project clone, and this report is in the PR's proof folder instead of
`%USERPROFILE%\studio\claudia\`.

## What changed

- Added tab 9, "Claudia", with her stage, identity, asset record and the loaded
  system prompt.
- Added `ClaudiaAvatar.vue`: original three.js geometry. Machine shell, visor,
  headset, long coat, high collar, full trousers, gloves, tablet and badge.
  Idle loop and pointer look stop when Reduced Motion is ON.
- Vendored her prompt from `.agents/subagents/claudia/SOUL.md` in
  `Trollz1004/ANTIGRAVITY` at source commit `7ac69f8c` (repo head `f7b45720`).
  The copy's first line names that source. The model line is added at load time:
  "The model running you right now is not wired (body-only stage; no model call)."
- Added a six-test drift suite (copy against the pinned SOUL snapshot, every
  recorded hash, the source line and the model line) and a live drift script.
- Added `asset-manifest.json` and `verify-claudia-assets.mjs`: hash, license,
  source, kind, empty-manifest refusal, SFW path boundary and repo-escape checks,
  with seven tests.
- Added the Claudia checks to the handoff snapshot and the Handoff tab, and
  replaced that tab's hardcoded counts with values from `handoff.json`.
- Added headless screenshots and notes under `docs/proof/2026-12-09-claudia/`.
- No voice, no model call, no external asset. `SOUL.md` is untouched.

## Assets

- `claudia-avatar-geometry`: `services/mission-control/src/components/ClaudiaAvatar.vue`,
  SHA-256 `70919fe89f5063d8e76be68b4ee2d746f938919ef65b7cc5700dc4722a480d18`,
  private repo (no public license declared), written for this workbench.
- `claudia-prompt-copy`: `services/mission-control/src/claudia/CLAUDIA-PROMPT.md`,
  SHA-256 `7de2fbff357bb8eb08810532319af63d5761382cea37ceed6d44d47ab0062254`,
  private house soul text, vendored from ANTIGRAVITY.
- `claudia-soul-snapshot`: `services/mission-control/src/claudia/SOUL.source.md`,
  SHA-256 `37308e8fdd6c77a7aab0a14fb3fcd9448721be9724fd17fa4f488ab69ecea393`,
  private house soul text, vendored from ANTIGRAVITY.

All three pass `node scripts/verify-claudia-assets.mjs`: exit 0, mounted 3,
blocked 0. The brief allows three.js geometry, so this source gate covers the code
and the vendored prompt; any staged binary would still go through the existing
LightX2V gate. None was added, so that gate stays closed at 0 mounted / 1 blocked.

## Checks

- `npm run typecheck` — exit 0.
- `npm run build` — exit 0, 47 modules, 1.32 s (final run).
- Roster loader — 10 passed / 0 failed.
- Boardroom — 14 passed / 0 failed.
- TLA+ plugin — 1 passed / 0 failed.
- Claudia soul drift — 6 passed / 0 failed.
- Claudia asset gate tests — 7 passed / 0 failed.
- LightX2V gate tests — 10 passed / 0 failed.
- LightX2V gate — exit 1, mounted 0 / blocked 1. Unchanged and still closed; no
  binary asset was staged.
- Live soul check against a fresh ANTIGRAVITY checkout — ok at source commit
  `7ac69f8c`.

## Screenshots

All were taken headless in Chromium and opened and looked at. Desktop is
1280 x 900; phone is 390 x 844. Reduced Motion was ON for that view, and the page
reported `data-motion="off"`.

- `claudia-01-desktop.png` — full desktop tab.
- `claudia-02-stage-desktop.png` — the stage at desktop size.
- `claudia-03-phone.png` — full phone tab.
- `claudia-04-stage-phone.png` — the stage at phone size, badges below the canvas.
- `claudia-05-reduced-motion.png` — full tab with Reduced Motion ON.
- `claudia-06-stage-reduced-motion.png` — the static reduced-motion pose.

## Limits

- No model is wired to this stage. It renders her body and loads her prompt; the
  model line says exactly that.
- The offline drift test pins the SOUL snapshot because CI cannot read the other
  repository. The live script is the check against the house file; it passed here.
- The LightX2V stage stays closed. Claudia uses no staged binary.

Judge note, 2026-12-09 (Claude Opus 5.5): the two Markdown hashes above were first recorded from Windows working copies with CRLF line endings, so the asset gate and the soul test failed on a fresh checkout. They now record the LF content every checkout has, the import script normalizes line endings, and .gitattributes keeps LF on every platform.
