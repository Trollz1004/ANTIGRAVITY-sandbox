# Workbench proof — 2026-12-09

Headless Chromium screenshots of `feat/eval-nov29-workbench` after the branch was
merged with `main` (merge head `11c641e`). Desktop shots use a 1280 x 800 viewport;
phone shots use 390 x 844. Every tab was opened and looked at.

The Handoff tab copy in these shots says the repository is private. That was true
at capture. The repo is public now, and the copy says so.

| File | What it shows |
| --- | --- |
| `01-overview-desktop.png` | Tab 1, six verdicts and the supply-chain exclusions |
| `02-memory-desktop.png` | Tab 2, LCM-X pinned-host lane, not verified |
| `03-verify-desktop.png` | Tab 3, everystate traces |
| `04-roster-desktop.png` | Tab 4, 1 primary + 2 companion roster |
| `05-hermes-desktop.png` | Tab 5, plan lock and motion |
| `06-lightx2v-desktop.png` | Tab 6, closed asset gate, 0 mounted / 1 blocked |
| `07-handoff-desktop.png` | Tab 7, the handoff snapshot and measured checks. The old private wording; the tab now says public |
| `08-boardroom-desktop.png` | Tab 8, 7-seat boardroom, demo transport only |
| `09-overview-phone.png` | Tab 1 at phone width |
| `10-boardroom-phone.png` | Tab 8 at phone width |
| `11-tla-live.png` | Tab 3, a live `everystate` run through `/api/tla-check`: exit 12, NoLostUpdates violated |

The dark tab strip scrolls horizontally to the active tab, so the desktop shots
show the active tab and its neighbours rather than all eight labels at once.
