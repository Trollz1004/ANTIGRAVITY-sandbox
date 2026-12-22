# Mission Control

Mission Control is the board the wheel runs on. It is an in-house remake of
Paperclip's board: one company with projects, tasks with agent ids and traces,
a heartbeat watch, lane usage, house status and a filtered stream feed.

Product name: Mission Control. Company line: Joshua's AI Company. Both lines
live in one setting (`config/identity.json`, editable together on the Settings
screen).

## What is here

- `server/` - Node server with no runtime dependencies. It serves the built
  interface and a small JSON API.
- `src/` - React interface built with Vite. It holds the carbon-fibre ground,
  signal yellow accent, house heart mark, inline icons and the eight screens
  (Dashboard, Tasks, Team, Heartbeat, Lanes, Fleet, Stream, Settings).
- `config/team.json` - the ten department-head records, wired from the PR 21
  cards copied under `team/`. One company with projects. The CEO is Claude on
  Claude Code headless, Sonnet hourly, with judging on Opus 5.5. The CTO uses
  Codex CLI. The CMO and Designer use agy. The Engineer uses Free Claude Code.
- `config/lanes.json` - lane names and the cold-after window.
- `data/seed.json` - local sample data for a first run. It includes stalled
  heartbeats, cold lanes, private and secret-bearing stream events, and wheel
  tickets with traces. No agent process starts from this file.
- `tests/` - Node tests for the API, the stream filter, heartbeat and lane
  logic, fleet redaction, wheel import and repo rules.
- `screenshots/` - desktop and phone pictures, the house reference beside
  them, and the judge report.
- `REMAKE-REPORT.md` - the remake skill numbers and decisions.
- `NOTICE` - Paperclip's MIT licence and the other parts used here.

## Run policy

- Signed-in apps only. Never an AI provider key. No key is read, stored or
  requested.
- Every agent is set to one concurrent run, 40 turns per run, permission
  bypass off, approval and sandbox bypass off.
- Execution is paused until Josh finalizes. This board is the control plane;
  it does not start an agent by itself.
- The old wheel keeps the queue until this board holds a full day without
  stopping. The sidebar and Settings show the soak clock, and the server
  reports it at `/api/health`.
- Nothing from the adult lane. The stream filter drops private lanes,
  private events, secret shapes and personal details before they reach the
  browser.

## Build and start

Requirements: Node 24 or newer.

1. In this folder, run `npm install`.
2. Run `npm run build`.
3. Set the run variables for this PC:
   - `MC_HOST`: the loopback address of this PC.
   - `MC_PORT`: a free local port.
   - `MC_DATA_DIR` (optional): where the board keeps its state file.
   - `FLEET_MAP_PATH` (optional): path to the house fleet map
     (`ops/fleet/fleet-map.json`) for the Fleet screen. Read at run time; only
     node names, roles, service names, scopes and status text reach the
     browser. Addresses and ports are dropped.
   - `WHEEL_INBOX_DIR` (optional): path to the wheel inbox. JSON tickets under
     `queued/`, `running/`, `done/` and `failed/` become tasks with agent ids
     and traces at start.
4. Run `npm start`. The server prints one line when it is ready.

The interface is served from `dist/` by the same server. `dist/` is ignored
by git; the build step makes it.

## Checks

- `npm test` runs the Node tests.
- `npm run check` runs the tests, then the build.
- `screenshots/JUDGE-REPORT.md` records the visual review of the pictures in
  `screenshots/desktop/` and `screenshots/phone/`.

## API

- `GET /api/health` - liveness, product name and soak clock.
- `GET /api/state` - one payload for the interface: identity, company,
  projects, agents, heartbeat, tasks, lanes, fleet summary, stream and soak.
- `GET /api/tasks`, `GET /api/tasks/:id`, `POST /api/tasks`,
  `POST /api/tasks/:id/trace`.
- `GET /api/heartbeat`, `POST /api/heartbeat` (fresh heartbeat for an agent),
  `POST /api/heartbeat/fix` (one-click fix ticket for a stalled agent).
- `GET /api/lanes` - runs in 14 days, tasks touched, last-used date, cold
  state.
- `GET /api/fleet` - redacted house status.
- `GET /api/stream` - filtered task event feed.
- `GET /api/settings`, `PUT /api/settings/identity` - product name and company
  line saved together as one setting.

## Limits to know

- Agents are wired as records, cards and run policy. No signed-in CLI is
  launched by this service in this job, and execution stays paused until Josh
  says finalize.
- The fleet map may be older than today. The screen shows its `updated` date.
- The interface needs the build step before `npm start`; without `dist/` the
  server returns a short page that says so.
- Paperclip is named in `NOTICE` with its MIT licence. Mission Control is not
  endorsed by Paperclip AI.
