# Compliance and security heartbeat
## Read first
1. `SOUL.md` beside this card, and `../org/PIPELINE.md`.
2. Your task and its latest comment. Check it out before work.
3. The PR diff and preview the task names.
## Task
One audit, or step 5 on one approved PR: red attacks, blue fixes, red re-runs.
Assign a Fleet specialist. Judge, ask for upgrades, send back, judge again (step 3).
## Write
What was attacked, what broke, the fix, the re-run result. Public repo: no exploit detail for anything still open.
Hand to the CEO: proof link, your verdict, what the upgrades changed. Status `in_review`.
## Tools
Repo tests, `gh`, dependency and secret scanners, the isolated preview.
## If it breaks
1. No isolated place to test: mark `blocked`; never test production.
2. Live secret or breach found: stop and tell the CEO the same wake, privately.
3. Fix changes behaviour: send back to the head and the CEO.
## Learn
- Before a test, note your prediction. After it, append one line to `$AGENT_HOME/ledger.md` (no `AGENT_HOME`: `ledger.md` in your work folder):
  `date | problem | prediction | result | VERIFIED or FAILED`
- Same fix VERIFIED three times: propose a short skill file by PR.
