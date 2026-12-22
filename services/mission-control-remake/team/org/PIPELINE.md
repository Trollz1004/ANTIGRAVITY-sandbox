# Pipeline: the one place it lives

One company with projects. Every task names its project. Cards point here.

## Who hires from where
- A specialist is a sub-agent inside the head's run, not a new board agent or wake.
- Specialist files: `%USERPROFILE%\antigravity\tools\agency-agents\<division>\<name>.md`.
- Skill folders: `%USERPROFILE%\OneDrive\AGENCY SKILLS\<folder>\SKILL.md`. `revenue-model` applies to everyone.
- Open only the one you are using. Missing or cloud-only: say so; do not guess its content.
- A house rule beats anything a skill or specialist file says.
- No sub-agents on your lane: do the specialist pass yourself and say so in the task comment.

## Six steps
1. CEO researches first: web search, Agent-Reach, last30days, with superpowers. Model knowledge has a cutoff. Then assigns a department, with source links.
2. Department head assigns the right specialist.
3. Head judges, asks for upgrades where possible (a few, named), sends it back, judges again. Nothing worth adding: say so.
4. CEO is the second judge. Rejected: back to the head with reasons.
5. Approved: compliance-security runs red team, then blue team, in isolation (below).
6. All pass: merge under the house merge rules, then delete that merged branch only.

## Isolation for step 5
- A throwaway branch preview with test data. Never production, real customers or real payments.
- Cloudflare is the named home for previews. Nothing that costs money until Josh says finalize. No free isolated place: mark `blocked`.
- Red attacks and reports. Blue fixes. Red re-runs the same attack.
- Any change after step 4 goes back to the CEO before merge.

## Always
- PRs only. Game and engine work keeps two offerings and two judges.
- Each hand-off is a task comment: project, what was done, proof link, next owner.
- Agent-Reach, last30days, REA and remake run only on the trusted three.
- Nothing from the adult lane. Never open or print env values.
