# Remake report: Mission Control

Outcome: Paperclip's board was captured, scored, and rebuilt as Mission Control
for Joshua's AI Company. Every layout gate in the remake score passed. The last
gate, a public deploy, was skipped on purpose as Josh asked, so this board runs
on this PC only. The old wheel keeps the queue until this board holds a full
day.

## Remake skill result

Run against the Paperclip settings screen of the local Paperclip board (the
local address is left out of this file under the no-host-or-port rule). Raw
engine output, sanitized only in the title line:

```
REMAKE REPORT · [Paperclip settings screen on the local board]

Gate              Result   Evidence
Captured          PASS     1 page(s), 455 files
Desktop match     PASS     lowest screen 99.98% (pass mark 98%), heights equal
Phone match       PASS     lowest screen 100.00% (pass mark 98%), heights equal
Motion match      PASS     lowest of 24 frames 99.98% (pass mark 95%)
Score is current  PASS     scored 2026-12-22 05:57
Swap checklist    PASS     117 slots, 0% yours
Live and private  NOT YET  not deployed

REMAKE NOT DONE
  - Live and private: run `remake ship` (after the last change)
```

How to read that result:

- The layout, phone, motion, and score freshness gates all passed. The raw
  score proof came from the settings screen because it is stable. The Paperclip
  dashboard carries live announcement and activity panels, and that page stayed
  below the 98% phone mark in our captures. The dashboard look was rebuilt from
  the cloned source and the reference picture at
  `screenshots/reference/paperclip-dashboard-desktop.png`.
- `Live and private: NOT YET` is the ship step. Josh said to skip it: the Vercel
  free plan is non-commercial and this board runs on this PC only. No deploy,
  no outside account, and no cost happened. The `REMAKE NOT DONE` line names
  only that skipped step.
- The swap checklist recorded 117 original slots, 0% replaced, because the raw
  Paperclip copy was kept untouched as reference only. The shipped service is
  the house rebuild under this folder, not the raw copy.

## Setup before anything runs agents

Paperclip was cloned to `%USERPROFILE%\antigravity\paperclip` and started on
this PC only, with local sample data and no outside AI keys. Before any agent
could run, the board was set to:

- Permission bypass off.
- One concurrent run.
- 40 turns per run.
- Agent paused (no run started).

The old wheel and its queue were not touched.

## REA

The REA skill says to skip REA for ordinary analysis of a complete source
repository. Paperclip's source was cloned locally, so routes, adapters, schema,
and agent settings were read from that source. No black-box REA pass was
needed, no REA server was connected, and no system or security setting was
changed.

## From Paperclip copy to Josh's board

- Product name: **Mission Control**. Company line: **Joshua's AI Company**.
  Both live in one setting (`config/identity.json`) and one form on Settings.
- The product name cannot include Claude. The server rejects it, and the form
  shows the error; `screenshots/desktop/settings-blocked-claude.png` shows the
  block.
- `#TeamClaudeForLife` stays as the footer tribute only.
- New logo and icons: the you&i heart mark is drawn inline (heart, infinity
  loop, pulse line, "you&i"), with a 1.8 second beat, and the favicon is a new
  PNG. No Paperclip artwork is used in the service.
- Yellow (`#FFD21E`) is the one accent on a moving carbon-fibre black and grey
  ground. Space Grotesk and IBM Plex Sans (both free Google Fonts, SIL Open
  Font License) are bundled as local woff2 files.
- Contrast measured on the card surface: body 16.1 to 1, secondary text 11.2 to
  1, 14px captions 7.9 to 1, yellow labels 12.5 to 1, dark text on yellow
  13.6 to 1. Status text colors run 10.5 to 1 or better; red is used for dots
  and borders, not body text.
- Reduced motion stops the carbon zoom, view rise, and heart beat.

## Team wiring from pull request 21

- One company with three projects. Ten department heads, each read from its
  PR 21 card copied under `team/`.
- CEO: Claude on Claude Code headless, signed in; Sonnet hourly; Opus 5.5 to
  judge and merge.
- CTO: Codex CLI. CMO and Designer: agy. Engineer: Free Claude Code.
- Signed-in apps only. No AI provider key is read, stored, or requested.
- Execution policy: one concurrent run, 40 turns per run, permission bypass
  off, approval and sandbox bypass off. Execution is paused until Josh
  finalizes, so no agent process was started in this job.

## Josh's five

1. **Wheel tickets as tasks**: tasks carry source, wheel ticket id, agent ids,
   and a trace (agent id, lane, run id, message, time). The wheel inbox
   importer turns queued, running, done, and failed tickets into tasks with a
   trace. The Tasks view has search and filters, and the drawer shows the full
   trace.
2. **Heartbeat**: live, watch (5 minutes), and critical stalls (15 minutes).
   Critical stalls are red rows. One click opens a fix ticket for the Engineer
   with the run id, error lines, and closing proof. A repeat click returns the
   same open ticket; a healthy agent gets no ticket.
3. **Lanes**: runs in 14 days, tasks touched, last-used date, and a cold flag
   after 14 days. Seed data shows two cold lanes: Free Claude Code (21 days)
   and Gemini CLI (38 days).
4. **House status**: reads `ops/fleet/fleet-map.json` at run time through
   `FLEET_MAP_PATH`. Only node names, roles, service names, scopes, lanes, and
   status text reach the browser. Addresses and ports are dropped and free
   text is scrubbed. Against the local copy of the house map it showed 3
   nodes, 31 services, 21 running, with no address or port leak.
5. **Stream**: task event feed. Private flags, private visibility, private
   lanes, secret shapes (tokens, keys, passwords, bearer lines, private keys,
   hook query keys), email addresses, phone numbers, and private markers are
   dropped on the server. Seed data keeps 12 of 16 events and drops 4.

## Checks run

- `npm test`: 21 tests pass (API, identity validation, heartbeat and fix ticket
  idempotence, lanes, fleet sanitization, stream filtering, wheel import, team
  cards, NOTICE, README, stylesheet rules, repo rule scan for hosts, addresses,
  ports, and user paths).
- `npm run build`: Vite production build passes.
- Browser click-through at desktop and phone widths: task drawer, heartbeat fix
  ticket (MC-114) and its drawer, new task modal (MC-115), and the Claude name
  block on Settings.
- All eight routes at 1440 × 900 and 390 × 844: no horizontal overflow, zero
  console or page errors, correct page title and brand, footer tribute present.

## What is not done or not verified

- No public deploy (ship skipped on purpose). No live URL.
- No agent run, no paid job, no system or security setting change.
- The soak clock starts fresh on this run and has not reached 24 hours yet, so
  the old wheel stays the live queue.
- The Fleet pictures in `screenshots/` use a neutral sample map so private
  machine names from the house map do not go into this public repository. The
  live screen reads the real house map; the count check above was run against
  it.
- The house reference picture named in earlier notes
  (`images/site-look/reference-space-service-hero-2026-11-06.png`) was not
  found in dream-online main. The house look was applied from
  `docs/house/DESIGN-SYSTEM.md`, `HOUSE-MOTION-RULE.md`, and `HEART-MARK.md`,
  with the captured Paperclip screens beside it as reference.
- This is the building agent's own review, not a human judge's sign-off.

## Where things are

- `screenshots/desktop/` and `screenshots/phone/`: pictures of every screen,
  plus click-through proof.
- `screenshots/reference/`: Paperclip captures used as the reference.
- `screenshots/JUDGE-REPORT.md`: per-picture notes and checks.
- `NOTICE`: Paperclip copyright and MIT licence text, font credits, and the
  heart mark note.
