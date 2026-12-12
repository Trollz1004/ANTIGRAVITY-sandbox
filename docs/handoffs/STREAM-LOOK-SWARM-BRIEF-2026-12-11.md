# Stream look swarm brief, Dec 11, 2026

Josh ruled on Dec 11 at 9:30 pm: no waiting. The free lanes build Mission OS's stream look now, in parallel, as competing offerings, and the head chef picks the best one by its pictures. For these jobs this replaces the "later, plan only" wording in the last section of dream-online's shared 3D plan. The paid lanes stay on money work.

Why many offerings at once: visuals written blind by text models have failed every time Josh has watched. The fix is looking. Every offering renders itself, screenshots itself, sets its pictures beside the reference, and fixes what it sees before it asks for a judge.

## Read first
- This file, and the reference pictures in stream-look/reference/ (fleet-map-desktop.png and fleet-map-phone.png). They are Josh's chosen look: woven carbon fibre in dark greys and black, white text, and a green glow only on what matters. Where the shared plan says cyan, the reference's green wins.
- In Trollz1004/dream-online: docs/house/HOUSE-MOTION-RULE.md, docs/house/DESIGN-SYSTEM.md, docs/house/MOTION-GRAMMAR.md, docs/gdd/09-interface-style.md, and the last section of ops/handoffs/SHARED-3D-PLAN-2026-12-11.md.

## Job A: the moving background
Build stream-look/background-LANE/index.html, where LANE is your lane's short name. One self-contained file, WebGL2, with no outside requests (no fonts, no CDN).
- One full-screen fragment shader on a full-screen triangle, pixel ratio capped at 2, and at most one noise loop of six octaves, so it stays light next to the 3D avatar and the stream encoder.
- The ground is woven carbon fibre with real depth, as in the reference. Over it runs a slow, domain-warped aurora in the reference's green.
- The glow means something. Read `window.missionState = { jobsRunning: 0 to 10, failedAt: time in ms or 0 }` every frame. More jobs make the streaks brighter and busier. A failure fires one red flare that fades over about 3 seconds. Zero jobs rests calm but still alive.
- For the proof only, keys 0 to 9 set jobsRunning and the F key fires a failure.
- With reduced motion it holds one still frame. Without WebGL2 it shows the carbon ground in CSS with one line of text.
- Nothing purple, no glowing blobs, no gradient text. Text over it keeps 7:1 contrast.

## Job B: the HUD, after Job A
Build stream-look/hud-LANE/index.html on top of your own background: an avatar frame for Claudia (top left; an empty frame is fine), a hotbar (bottom centre), a job tracker (right) and a small map of the three PCs (top right). Use the calm, dark, see-through style of doc 09, white text, and the green glow only on what can be acted on. The job tracker reads `window.missionState.jobs`, an array of { name, lane, status }; include five sample jobs for the proof. At phone width it stacks. No art, icons or layout from any real game.

## The Eyes gate: proof before any pull request
Render with Playwright, headless, never a visible window. If WebGL2 fails headless, launch Chromium with --enable-unsafe-swiftshader.
1. Screenshots at 1920x1080 and 390x844 with jobsRunning at 0, 5 and 10, one during a red flare, and one with reduced motion. Save them in a proof folder next to your index.html.
2. Alive at rest: with jobsRunning at 0, two frames 0.5 seconds apart must differ in at least 2% of their pixels. Report the number.
3. Purple check: report the share of pixels with hue between 260 and 300 degrees and saturation above 30%. It must be under 0.5%.
4. Set your screenshots beside the reference pictures. If yours would not pass next to them, fix it and render again, up to five rounds, and say in the PR what changed each round.

Then open a draft PR in Trollz1004/ANTIGRAVITY-sandbox titled "Stream look offering, JOB, by LANE", naming your lane truthfully, with the pictures and the numbers in the description. Start your branch from claude/stream-look-swarm-20261211 if this brief is not on main yet. Never merge: the head chef merges only the best offering and closes the rest with a verdict.

## Rules
- Work only in your own folders under stream-look/. Never touch another lane's folder.
- Headless only: never open a window or take Josh's keyboard focus. He is using these PCs.
- No outside code or assets beyond what the repo already has. Name any licence you rely on.
- Never open, print or edit an env file. Never merge.
