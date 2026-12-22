# The board team

One company with projects, not separate companies. The team can run headless from the board on signed-in programs, with no API key. It has not been run yet; the settings and checks below come from source and vendor docs.

## Who hires whom
The CEO (Claude, co-founder) hires each department head: CTO, CMO, CFO, designer, CRM and support, lead gen, compliance and security, and legal research. The CTO hires the engineer, who leads the build work. Each head hires its own specialists from the agency skills, as sub-agents for one task. Josh is above the CEO.

## Direct to Josh
Buffy is an employee agent on the Freebuff lane. She is not one of the ten heads, is not hired by the CEO, and works outside the pipeline. She reports only to Josh. Her cards are `buffy/SOUL.md` and `buffy/HEARTBEAT.md`.

## Pipeline
Full text: `org/PIPELINE.md`.
1. CEO researches, then assigns a department.
2. Head assigns a specialist.
3. Head judges, asks for upgrades, judges again.
4. CEO judges.
5. Red team and blue team test it in isolation.
6. Merge, then delete the merged branch.

## Models and wakes
Cheapest lane that passes. Never Fable.

| Head | Adapter | Model | Wakes |
| - | - | - | - |
| CEO | `claude_local`, `engine: cli` | Sonnet; Opus 5.5 to judge and merge | at most hourly, plus events |
| CTO | `codex_local`, `engine: cli` | signed-in Codex | assignment only |
| Engineer | `claude_local`, `engine: cli`, Free Claude Code proxy | cheapest that passes | assignment only |
| CMO | `process` running `agy -p` | cheapest Gemini that passes | assignment only |
| Designer | `process` running `agy -p` | Gemini 4 Carbon | assignment only |
| CFO | `claude_local`, `engine: cli` | Haiku | once a day |
| CRM and support | `claude_local`, `engine: cli` | Haiku | assignment only |
| Lead gen | `process` running `agy -p` | cheapest Gemini that passes | assignment only |
| Compliance and security | `claude_local`, `engine: cli` | Sonnet | assignment only |
| Legal research | `claude_local`, `engine: cli` | Sonnet | assignment only |

No Claude head wakes on a timer more than once an hour; all of them share one plan's limits.

## Set on every agent
- Claude and Codex: set `engine: cli`. The board's default is ACP.
- Turn off `dangerouslySkipPermissions` (Claude) and `dangerouslyBypassApprovalsAndSandbox` (Codex). Both default to on. Claude then needs an allow list, or `--permission-mode auto` in `extraArgs`.
- `maxConcurrentRuns: 1` (default 20), `maxTurnsPerRun` about 40 (default 300), a `timeoutSec`.
- Instructions: external bundle, root = the role folder, entry file `HEARTBEAT.md`. Cards also read `../org/PIPELINE.md`, so keep the role folders together. Process lanes: the argument is "Read <card path> and follow it".
- Opus for judging: set it per task with `assigneeAdapterOverrides.adapterConfig.model`.
- Free Claude Code gets its own `CLAUDE_CONFIG_DIR`, so the subscription sign-in never passes through the proxy. It opens PRs and never merges.
- `agy`: sign in once by hand. One `agy` run at a time. A denied tool still exits 0, so check the file or PR.

## Keeping context small
A timer wake with no task starts a fresh session. Wakes on a task resume that task's session, so reset it when it drifts. Each card is a pointer; the agent reads files only when the step needs them.

## Stalls
The board flags a silent run at 5 minutes and marks it critical at 15. It also has liveness recovery and an optional per-task watchdog. On each wake the CEO opens a child fix ticket for the engineer with the run id, the last error lines and the proof that will close it. A second failure moves the task to another lane.

## Limits to know
- Dollar budgets do not limit subscription use; it is recorded as $0. The limits are the wake interval, turns, timeout and pause.
- Anthropic says plan limits assume ordinary, individual use. Start with these intervals and watch the Providers tab.
- `claude -p` is due to default to `--bare`, which skips the subscription sign-in. Recheck after Claude Code updates.
- `gemini_local` runs Gemini CLI, which stopped serving Google AI Pro and Ultra accounts on 2026-06-18.

Sources are in the caller's report. Addresses: `ops/fleet/fleet-map.json` in dream-online. If the remake renames the `PAPERCLIP_*` variables or routes, update the cards.
