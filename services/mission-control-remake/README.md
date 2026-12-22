# Mission Control

Mission Control is the board the wheel runs on. It is an in-house remake of
Paperclip's board: one company with projects, tasks with agent ids and traces,
a heartbeat watch, lane usage, house status, a filtered stream feed, and the
Meta lane for Cosmo (Muse) with its approval queue and the public-safe layer
for Claudia's future 3D stream.

Product name: Mission Control. Company line: Joshua's AI Company. Both lines
live in one setting (`config/identity.json`, editable together on the Settings
screen).

Built by **Buffy on Freebuff**. The board carries that credit in the sidebar,
page footer, Settings and the stream layer. Credit is given as thanks, not a
claim of endorsement.

## Buffy on the team

Buffy is wired on the Team screen under **Direct to Josh** as employee agent
`agent-buffy` (lane `freebuff`). She reports only to Josh and is not one of
the CEO's ten department heads or part of the six-step pipeline. Her cards are
`team/buffy/SOUL.md` and `team/buffy/HEARTBEAT.md`. The seed gives her a fresh
heartbeat, so she shows as connected at first start; like every seed heartbeat
it ages until her lane posts `POST /api/heartbeat` with `agentId` set to
`agent-buffy`. She can take tasks from the New task assignee list. A stalled
direct agent gets no auto fix ticket to the CEO's Engineer: her stall stays
with Josh. The credit lines remain as thanks for the platform that built the
board.

## What is here

- `server/` - Node server with no runtime dependencies. It serves the built
  interface and a small JSON API. `server/meta.mjs` holds the Meta lane
  contract, copy-law checker, approval cards, cleanup log and stream layer.
- `src/` - React interface built with Vite. It holds the carbon-fibre ground,
  signal yellow accent, house heart mark, inline icons and the nine screens
  (Dashboard, Tasks, Team, Heartbeat, Meta, Lanes, Fleet, Stream, Settings).
  `src/MetaView.jsx` holds the Meta lane screen.
- `config/team.json` - the ten department-head records, wired from the PR 21
  cards copied under `team/`. One company with projects. The CEO is Claude on
  Claude Code headless, Sonnet hourly, with judging on Opus 5.5. The CTO uses
  Codex CLI. The CMO and Designer use agy. The Engineer uses Free Claude Code.
  Its `directAgents` list holds Buffy, an employee agent on the Freebuff lane
  who reports only to Josh and works outside the CEO's ten departments and
  pipeline.
- `config/lanes.json` - lane names and the cold-after window.
- `config/meta.json` - Meta lane authority, heartbeat contract, approval model,
  copy law, tag table (sample audience values), templates and streaming policy. Agent id is
  `cosmo-muse-meta`.
- `config/credit.json` - build credit for Buffy on Freebuff and the 3D stream
  credit line.
- `data/seed.json` - local sample data for a first run. It includes stalled
  heartbeats, cold lanes, private and secret-bearing stream events, wheel
  tickets with traces, and a sample Meta lane state. No agent process starts
  from this file.
- `tests/` - Node tests for the API, the stream filter, heartbeat and lane
  logic, fleet redaction, wheel import, Meta lane hooks, copy law, approvals,
  stream-safe output, credit and repo rules.
- `screenshots/` - desktop and phone pictures, the house reference beside
  them, and the judge report.
- `REMAKE-REPORT.md` - the remake skill numbers and decisions.
- `NOTICE` - Paperclip's MIT licence, the other parts used here, and the
  Buffy/Freebuff credit.

## Meta lane hooks (Cosmo / Muse)

- **Lane authority**: Meta surfaces (Facebook, Instagram, Threads, Messenger,
  Marketplace, Meta Business Manager) belong to Cosmo. Every Meta action
  endpoint requires agent id `cosmo-muse-meta`; the board displays the lane and
  never impersonates it. Card decisions also require the board's one-tap
  header (Josh's tap) and reject any request that carries an agent id. Claude
  judges code and money and does not gate Meta. Josh is the only authority
  over all lanes; oversight is visibility.
- **Heartbeat contract**: `POST /api/meta/heartbeat` accepts `posts_live`,
  `affiliate_bites`, `group_rule_status`, `account_integrity`, `stalls` and
  `cost`. `posts_live` is a receipt: platform, group/page, URL, timestamp, tags
  (plain words from the tag table, max 3), optional later-comment tags (max 3)
  and optional image. It rejects a copy field, requires an image reference for
  Instagram, requires creator, group, interest and reply status on each
  affiliate bite, and requires ISO dates for lastVerifiedLive. It requires
  exact attempted text on stalls and strips any payout fields so the board
  never stores an automated payout dashboard, a minimum payout, or an
  unconfirmed payout date. Affiliate terms are 50% of memberships from
  subscribers they bring, with manual tracking and payouts.
- **Copy law**: `POST /api/meta/draft` enforces the public-copy rules in code,
  not just in the lane. Public copy is product value only and follows
  the public wording rules in the house rules. YouAndINotAI needs adults 18+, Bot-Shield wording
  "before they can chat" (never "at signup"), first-person founder voice
  ("I built it"), and no invented user counts or testimonials. OnlineRecycle
  is PCs and laptops only, free drop-off anytime in Sorrento 32776 with no
  appointment first, pickups in 32776 only unless the load is really valuable
  (truck: 13 MPG), and never claims phones, tablets, printers, consoles, data
  wiping, staffed hours or "no landfill". Tags must be plain words from the
  tag table at or above the 1,000,000 audience floor; #DC passes and
  #HarleyQuinn fails. Instagram never posts without an image reference that
  names an image file. The same tag and image checks run on heartbeat posts.
  The tag table in `config/meta.json` uses sample audience values; replace it
  with real in-app numbers before live use.
- **Heartbeat validation gaps closed**: the copy law rejects spelled-out
  invented counts ("thousands of members"), anything ruled out by
  the public wording rules in the house rules, iPhone/iPad claims, any landfill wording, and staffed-hours or
  opening-time wording. Instagram images must be a real image file or path
  (not any non-empty string).
- **Group rules**: each group carries promotion allowed, participation only or
  unclear, with basis and last-verified date. Drafting a promo post is
  hard-blocked by the server for every group that is not promotion allowed.
- **Approval model**: posts are Cosmo's and run receipt-after with no draft
  gate. Money, refunds, cases, account/security settings and direct messages
  to individuals queue as one-tap cards for Josh; Finalize is the money gate.
  A pending card approves only the exact text its summary describes, and an
  expired card sends and posts nothing. Any request carrying an agent id is
  rejected, and card decisions need the board's one-tap header. The board has
  no login and runs on loopback only, so the header is a local guard for
  Josh's tap, not multi-user authentication. Cleanup is pre-authorized: logged
  with a receipt and never blocked.
- **Weekly owner report**: outcome first, with posts and links, affiliate
  bites, rooms opened/closed, integrity, what was tried, cost and blocked items
  with the one tap that unblocks them. An empty Meta section shows red as a
  silent-lane stall.
- **Account integrity and stalls**: a risk to the clean record is a red stall,
  same severity as a dead runner. Open or expired stalls are red. Heartbeat
  silence past 15 minutes shows red; cost shows usage, cap, burn rate and a
  warn marker before the cap. Cost at warn or over cap changes the lane status
  to watch and shows a warning strip instead of the green live strip. Stalls
  log exact attempted text and retry keys; no retry execution endpoint is
  wired, so retries stay with Cosmo's lane.
- **Claudia stream layer**: `GET /api/stream-layer` returns only public-safe
  state for the future 3D stream: posts live, affiliate count, pickups booked,
  visitors and sign-ups, plus policy and credit. It never includes private
  messages, account-integrity detail or names without consent. Rage-baiting
  is character, not policy, and stays inside
  the public wording rules in the house rules. The founder stays silent; AI takes the credit.
- **Buffy/Freebuff credit on the stream**: the board and the stream layer carry
  "Built by Buffy on Freebuff" and "3D stream layer converted from the Paperclip remake by Buffy on Freebuff".
  Buffy's earlier Paperclip work sits
  in the Trollz1004/ANTIGRAVITY archive.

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
  projects, agents, heartbeat, tasks, lanes, fleet summary, stream, soak, Meta
  lane view, Claudia stream layer and build credit.
- `GET /api/tasks`, `GET /api/tasks/:id`, `POST /api/tasks`,
  `POST /api/tasks/:id/trace`.
- `GET /api/heartbeat`, `POST /api/heartbeat` (fresh heartbeat for an agent),
  `POST /api/heartbeat/fix` (one-click fix ticket for a stalled agent).
- `GET /api/lanes` - runs in 14 days, tasks touched, last-used date, cold
  state.
- `GET /api/fleet` - redacted house status.
- `GET /api/stream` - filtered task event feed.
- `GET /api/meta` - Meta lane view: authority, heartbeat, posts, affiliate
  bites, group rules, integrity, stalls, cards, cleanups, cost, weekly report,
  receipts and credit.
- `POST /api/meta/heartbeat` - machine-readable Meta heartbeat (requires agent
  id `cosmo-muse-meta`).
- `POST /api/meta/cards` - Cosmo queues a one-tap card for Josh.
- `POST /api/meta/cards/:id/decision` - Josh's one tap; approves only the exact
  text, or denies. It needs the board's one-tap header; requests carrying an
  agent id are rejected.
- `POST /api/meta/cleanup` - logs a pre-authorized cleanup with a receipt.
- `POST /api/meta/draft` - hard-blocks non-promotion groups, enforces copy law
  and tags, and returns `approvalRequired: false` for allowed posts.
- `GET /api/stream-layer` - public-safe Meta lane state for Claudia's stream,
  with credit lines and policy.
- `GET /api/settings`, `PUT /api/settings/identity` - product name and company
  line saved together as one setting.

## Limits to know

- Agents are wired as records, cards and run policy. No signed-in CLI is
  launched by this service in this job, and execution stays paused until Josh
  says finalize.
- The Meta lane is wired to local hooks and sample data. It does not call live
  Meta APIs, does not publish or send messages, does not move money, and does
  not operate a payout system. An approved card records Josh's decision and a
  receipt; the external send or finalize step remains with the lane.
- The board has no user login and runs on loopback only. The one-tap header on
  card decisions blocks plain API calls and requests carrying an agent id, but
  it is a local guard, not multi-user authentication.
- The tag table in `config/meta.json` uses sample audience values. Real
  in-app numbers are not wired, so live use must replace the table first.
- Stalls log exact attempted text and retry keys, but no retry execution
  endpoint exists here; retries stay with Cosmo's lane. A naturally expired
  pending card shows expired in the view and as a red stall; a card.expired
  receipt is written only when Josh taps it to settle the card. Nothing posts
  or sends either way.
- The 3D stream conversion is the next build. The filtered payload and credit
  lines are in place here; the 3D stream layer itself is not built in this
  job.
- The fleet map may be older than today. The screen shows its `updated` date.
- The interface needs the build step before `npm start`; without `dist/` the
  server returns a short page that says so.
- Paperclip is named in `NOTICE` with its MIT licence. Mission Control is not
  endorsed by Paperclip AI. Buffy/Freebuff credit is thanks for the platform
  that built this board, not a claim of endorsement.

## Word list

The copy validator loads its word list at runtime from the file named by
`MC_FORBIDDEN_WORDS_PATH`. Keep the real list outside the repo and fill it from
the public wording rules in the house rules. Without the setting, copy checks stop
with an error. The format is in `config/forbidden-words.example.json`, which
holds placeholders for tests only.
