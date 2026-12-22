# Judge report: Mission Control pictures

Verdict: **PASS** on the local checks below. The reviewer is the building agent,
not a human judge. No public deploy exists; every picture comes from the built
service running on loopback with sample data.

## How the pictures were taken

- Desktop: 1440 × 900, full page where the file name ends in `-full`.
- Phone: 390 × 844, full page for `phone/dashboard-full.png`.
- Browser: headless Chromium through browser automation.
- Fresh seed for the main set: 6 live, 2 watch, 2 critical stalls, 10 agents,
  13 tasks, 3 projects, 6 lanes (2 cold). Extra proof pictures were taken after
  clicking the fix ticket button.
- The Fleet pictures use a neutral sample map and say so in the filename
  (`fleet-sample*.png`). The live screen was also run against the house map
  and checked for leaks; its node names are kept out of this public folder.

## Desktop pictures

| File | What it shows | Why it passes |
| --- | --- | --- |
| `desktop/dashboard.png` | First screen of the board. | Sidebar brand is "Mission Control / Joshua's AI Company" on one line. Heart mark beats slowly. Yellow alert banner says 2 agents are silent past 15 minutes with an Open heartbeat button. Agent cards start with Claude (CEO) in team order. Four stat tiles show 10 agents, 5 tasks in progress, 2 heartbeat stalls, 2 cold lanes. Carbon ground, glass bars, yellow only on actions and active states. |
| `desktop/dashboard-full.png` | Whole dashboard, including charts, stream, and recent tasks. | Charts readable: tasks by status, lane usage with Free Claude Code and Gemini CLI at 0, house status 3 nodes, 31 services, 21 running. Stream shows public events; footer says 4 events filtered out. Recent tasks show status, project, agent, and lane. No element covers another. |
| `desktop/tasks.png` | Task list with search, project, status, and sort controls. | Every row has id, title, project, agent, lane, status pill, and age. Toolbar is aligned, no clipped labels. |
| `desktop/task-drawer.png` | Side drawer for MC-103, "Heartbeat stalls and one-click fix ticket". | Shows status, priority, project, assignee, agent ids, lane, source, and a trace of three entries with agent id, lane, run id, and time. |
| `desktop/team.png` | One company policy card, CEO card, and department cards from the PR 21 files. | Policy chips state signed-in apps only, one concurrent run, 40 turns, bypass off, execution paused. Surface, adapter, model, wakes, reports-to, card path, and lane show for each head. |
| `desktop/team-full.png` | All ten department heads plus the six-step pipeline. | Ten cards in one grid; no text overlap or cut-off names. Pipeline steps 1 to 6 are readable. |
| `desktop/heartbeat.png` | Heartbeat summary and the first agent rows. | Live, watch, and critical counts match the seed (6 / 2 / 2). Critical rows have a red left edge and error lines. Fix ticket buttons are visible and yellow. |
| `desktop/heartbeat-full.png` | All ten heartbeat rows with fix ticket section. | Silenced times, thresholds (5 and 15 minutes), last run ids, and error lines are readable; healthy agents show a quiet state. |
| `desktop/heartbeat-after-fix.png` | Heartbeat after one click on Create fix ticket. | Message reads "Fix ticket MC-114 opened for run run-92c1b4." The fix ticket list now shows MC-114 assigned to the Engineer. |
| `desktop/fix-ticket-drawer.png` | Drawer for MC-114, "Fix stalled run: Legal research (run-92c1b4)". | Shows fix banner, Engineer assignee, lane, critical priority, source heartbeat, both agent ids, and a description with run id, error lines, and closing proof, plus its trace. |
| `desktop/lanes.png` | Lane usage cards. | Warm and cold counts (4 warm, 2 cold), runs in 14 days, tasks touched, last used date, owners, and cold dates for Free Claude Code and Gemini CLI. |
| `desktop/stream.png` | Stream feed with counts and filter chips. | Shows 12 kept, 4 filtered out of 16; filters are readable; event rows show time, agent, task, lane, and summary. No secret or private text is present. |
| `desktop/settings.png` | Identity setting and read-only policy. | Product name and company line are in one form with one Save identity button. Run policy lists signed-in apps only, 1 concurrent run, 40 turns, bypass off, execution paused. Soak clock and licence note are visible. |
| `desktop/settings-blocked-claude.png` | Settings after typing "Claude Board" and saving. | Error reads "The product name cannot include Claude." The saved identity stays Mission Control / Joshua's AI Company. |
| `desktop/fleet-sample.png` | Fleet screen with a neutral sample map. | Node cards show name, role, harnesses; table shows service, node, status, lane, scope. No address, host, or port column exists. |
| `desktop/fleet-sample-full.png` | Whole Fleet screen. | All eight sample services and two sample nodes are visible; footnote says addresses are dropped before display. |
| `reference/paperclip-dashboard-desktop.png` | Paperclip's original dashboard capture. | Kept for side-by-side comparison; not part of the shipped brand. |
| `reference/paperclip-settings-desktop.png` | Paperclip's settings capture used for the remake score. | Shows the layout that scored 99.98% desktop / 100.00% phone in the remake engine. |

## Phone pictures

| File | What it shows | Why it passes |
| --- | --- | --- |
| `phone/dashboard.png` | Phone dashboard first screen. | Top bar shows heart mark, "Mission Control", "Joshua's AI Company", and the soak pill on one line. Alert banner wraps cleanly. Agent cards scroll sideways; bottom tab bar shows Dashboard, Tasks, Team, Heartbeat with red badge, More. |
| `phone/dashboard-full.png` | Full phone dashboard. | Stat tiles, charts, stream, and recent tasks stack in one column; tap targets stay large; nothing overlaps except the fixed bottom tab bar as expected. |
| `phone/tasks.png` | Task list on phone. | Search and selects stack; rows show title, agent, lane, status, and age without horizontal scroll. |
| `phone/task-drawer.png` | Task drawer MC-103 on phone. | Drawer fits the screen width; meta grid stays two columns and trace entries remain readable. |
| `phone/team.png` | Team policy and department cards on phone. | One column of cards; policy chips wrap; no clipped text. |
| `phone/heartbeat.png` | Heartbeat summary and critical rows on phone. | Three count tiles fit across 390 wide; Legal research critical row shows silent time, error lines, and the Create fix ticket button above the tab bar. |
| `phone/lanes.png` | Lane cards on phone. | Lane figure, track, meta grid, and owners stack cleanly; cold dates readable. |
| `phone/stream.png` | Stream feed on phone. | Filter chips wrap; event rows keep task, agent, lane, and summary. |
| `phone/settings.png` | Settings on phone. | Identity fields, Save identity, policy, and licence note stack cleanly; no horizontal scroll. |
| `phone/fleet-sample.png` | Fleet screen on phone with the neutral sample map. | Node cards and service table stay readable; table scrolls inside its wrapper if needed. |

## Checks behind the verdict

- **Overflow and errors**: all 8 routes at 1440 × 900 and 390 × 844 have
  `scrollWidth` equal to viewport width, zero console errors, zero page errors,
  the title "Mission Control · Joshua's AI Company", the brand "Mission
  Control", and the footer tribute `#TeamClaudeForLife` in the DOM.
- **Click-through**: task drawer opens and closes with Escape; Create fix
  ticket returns MC-114 and opens the ticket drawer; New task modal creates
  MC-115 with one trace entry; Settings blocks "Claude Board" and the stored
  identity is unchanged.
- **Contrast**: measured against the card surface `#131619` (and near-black
  ink): body 16.1 to 1, secondary 11.2 to 1, captions `#A6ACB3` 7.9 to 1,
  yellow `#FFD21E` 12.5 to 1, ink on yellow 13.6 to 1, status text colors
  10.5 to 1 or better. Red appears as dots and borders, not body text.
- **Automated tests**: 23 tests pass; production build passes.
- **Server redaction and stream**: `GET /api/fleet` against the house map
  returned 3 nodes, 31 services, 21 running, with no address, port, host, URL,
  or connection-detail text. `GET /api/stream` returned 12 events and reported
  4 filtered on the fresh seed. Creating a task or trace adds a public event;
  a secret-bearing trace is filtered before the browser sees it. Bad URLs and
  bad JSON return 400 instead of failing the server; a broken fleet file
  degrades only the Fleet panel.

## What this report does not prove

- No human judge, screen reader, real phone, or real network condition was
  tested.
- The board has not run for a full day yet; the soak gate is open and the old
  wheel remains the live queue.
- Agents are wired but paused. No agent process was started and no AI provider
  key exists in this service.
- The public deploy gate of the remake skill was skipped on purpose; there is
  no live link.
- The remake engine score belongs to the Paperclip settings capture. The house
  rebuild was not re-scored with the remake engine after the rebrand; it was
  reviewed through the pictures and checks in this report.
