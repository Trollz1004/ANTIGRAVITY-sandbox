# FABLE HANDOFF: three-repo consolidation audit (2026-12-02)

To: Fable (orchestrator). From: Claude Sonnet 5.5 cloud session for Josh. Claude-to-Claude; Josh will not read this.
Status words: VERIFIED (I or a subagent ran or hashed it), UNVERIFIED (read only or not checked), DECISION (Josh or judge must rule).
Nothing was moved, merged, archived, transferred or deleted. This file is the only change. Every action below is a proposal.

## 0. Josh's ask and newer facts (all relayed in chat 2026-12-02)
- Exactly THREE repos: (1) ANTIGRAVITY, (2) dream-online, (3) the 3D repo = Mission OS 3D sandbox + 3D studio (avatar create/render). Combine everything else into those, then put the three in the AI Solutions org.
- NEW RULING (Josh, chat): Sabretooth is out, no more issues from it. The i9 / 4070-class box replaces it as 3D Mission OS, streaming and dev node ("best rig").
- Repo docs already carry the i9: dream-online docs/house/NODES.md, ADDRESS-DOCTRINE.md, THE-HOUSE.md and ops/fleet/fleet-map.json list it as "i9 (RTX 4070)" at 192.168.0.74, role mission-os-and-streaming, joined 2026-12-01 (VERIFIED). Josh said "4070ti"; the sandbox handoff calls it STUDIO-4070TI (C:\STUDIO-4070TI\sandbox). DECISION/cheap fix: confirm the exact GPU name once and write one spelling everywhere.
- Fleet map drift (VERIFIED): dream-online has i9; ANTIGRAVITY (updated 2026-11-16) and swarm-command (2026-11-20) have only Alienware + T5500. CLAUDE.md in every repo still says "two nodes, .40 and .15", while the house-spine test already expects the i9. Three divergent copies. Pick ONE canonical fleet-map.json and update every CLAUDE.md in one PR set.

## 1. Verdict in six lines
1. ANTIGRAVITY is a catch-all dump (5240 files, ~258 MB tracked media, no LFS), not a clean ops repo. It holds a full date app, 5 site codebases, a skill library and dead absorbed repos.
2. dream-online is ~40 percent real engine/studio code (46.7k lines TS, tsc clean, 292/297 tests, vite build ok) and ~60 percent ops/agent/docs duplicated from ANTIGRAVITY. There is NO netcode, world server, accounts or persistence. Completeness: ~40 percent of a single-player vertical slice, 3 to 5 percent of a live MMO. README and STATE.md overclaim (STATE.md still cites a Godot slice, 789 tests, that is not in the tree).
3. The "third platform" is five unconnected pieces in five repos. It does not exist as a product yet. No real avatar asset exists anywhere (the only avatar.glb is a 4-vertex quad).
4. Duplication is the main structural bug: .agents is a forked copy in both repos (291 same-path, 273 identical, 18 divergent, no sync); 302 of 1365 dream-online files are byte-identical twins in ANTIGRAVITY.
5. No real secret found in any tracked file by pattern scan (VERIFIED, all repos). History NOT scanned (shallow clones). Only placeholders, test fixtures, base64.
6. Law conflicts found: trolly-agent clone points at Trollz1004 though its CLAUDE.md says youandinotai only (VERIFIED: origin=Trollz1004, lane.identity unset, no hook installed); Sabretooth/GrinDroid files in Trollz1004 repos; Stripe residue; loopback reach URLs everywhere; public repos carrying kid-mission wording and lead data.

## 2. Target structure (my recommendation)
THREE repos, all in the AI Solutions org (the scoped org is Ai-Solutions-Store; DECISION on exact org name):
- ANTIGRAVITY (ops/platform + marketing + product sites + wheel/router/fleet).
- dream-online (game: engine, studio, NPC lab, game docs, one public marketing site).
- studio-3d = RENAME of Trollz1004/ANTIGRAVITY-sandbox (private, VERIFIED private). Reason: it already holds the only unmerged 3D work (branch feat/eval-nov29-workbench, tip 8f8c278, 45 files), the SFW asset gate, and a Mission OS README; creating a fresh repo as the 3D subagent suggested would orphan that branch. Fold trolly-3d-testbed (README only) into it and archive the stub.
Everything else folds or archives per section 5.

## 3. Hard-law checks the plan must respect
- Law 9: adult lane and Sabretooth are separate houses. Ruled by Josh: Sabretooth gone. NSFW-ALIENWARE-HERMES-NODE is already in the Ai-Solutions-Store org (VERIFIED: private, Organization-owned). DECISION: moving the three SFW repos into THE SAME org puts them beside the adult-lane repo. Law 9 says separate account/sign-in. Confirm with Josh that a shared org is acceptable, or create/choose an org for the three and leave the adult node where it is. Do not transfer until answered.
- Law 4: PRs only, nothing permanently deleted. Archive = tag + copy + GitHub archive, never delete. Tag each main before any split (pre-split-2026-12-02). No history rewrite.
- Law 5: no new org, repo, key or cost until Josh says finalize. Repo transfer and rename are his click.
- Law 6: Square only. Law 7: mission/kids wording off public repos. ANTIGRAVITY, dream-online and misses-trollz are PUBLIC (VERIFIED), so section 6 item 4 matters.
- Law 10: no hardcoded user folder names; nothing scheduled may take focus on the Alienware (and now the i9).
- Law 3: no secret values anywhere. This file lists paths and pattern types only.

## 4. Per-repo findings (condensed; full per-dir detail is in the four subagent reports, see section 9)
### ANTIGRAVITY
- Keep as core: ops (minus generated output), mission-os, mission-control (JARVIS), services/*, scripts, agent-contracts, briefings, config, infra, tools, tests, .github (cleaned), specs (jarvis series), docs (minus media), domains/onlinerecycle.net (the LLC site).
- Broken: mission-control/package.json needs archify file:vendor/archify which is missing (fresh install fails); mission-control/tests/pets.test.js imports missing lib/pets.mjs; .github/workflows/mission-control-ci.yml targets dirs that do not exist and never triggers; v5-test-gate and root package.json scripts reference removed packages; ROOT-MAP.md lists mission-control-v5/v6, payments/, omniroute/ that are not tracked. No CI runs the mission-control or mission-os tests. Main green status UNVERIFIED.
- Bloat: 13 mp4 (~155 MB) in ops/hermes/out are tracked though .gitignore line 340 ignores them; nested ops/ops/; growth.db; .coverage; 25 files of archive/2026-11-18-apps-crosslisting-os duplicate live mission-control/crosslisting-os.
- Tracked env-like: scripts/clawx-control/deploy/T5500-Linux/.env.production (placeholder values, header says never commit) and domains/youandinotai.com/frontend/.env.production (one non-secret VITE_API_URL). Replace with .example, gitignore.
- Mission control exists three times: ANTIGRAVITY/mission-control (vanilla JS, :9150), mission-os (plain Node dashboard + Stitch HTML), sandbox Vue workbench (:3001). Not the same lineage (VERIFIED: no shared commits). Decide one canonical.
### dream-online
- Keep: src/, tests/, game/server (live-npc-lab, dreamops-bridge; tests pass), public/ assets, docs/gdd, docs/screenshots, docs/tech (game), sites/dream-online-net, dreamforge, game CI workflows and ruleset, tribute (README says nobody removes it without Josh).
- Move to ANTIGRAVITY: ops/ (266, mostly not game; busiest dir while game is paused), adapters/, workers/claudes-house, apps/hermes-leadgen (also has 20 committed graphify-out files and lead data), agent/, .agents/, .claude/, .specify/ (pure dup), docs/house + standards + handoffs + prompts + research + partners, root ruling files, platform UI (UnifiedAntigravityWorkspaceShell, GmControlModal, ReaInspectorModal, OpenUiGameDevStudioModal and the server.ts /api/gm,/api/agent-sdk,/api/memory,/api/graphy routes). CAVEAT: engine `npm test` and engine-suite.yml import ops/router, judge-memory, hooks, codemap. Split the test script and workflow BEFORE moving ops.
- Spine home DECISION: every CLAUDE.md points at dream-online docs/house/SPINE.md. If docs/house moves to ANTIGRAVITY, update all CLAUDE.md pointers in the same PR set. My pick: move house docs to ANTIGRAVITY and leave a one-line pointer in dream-online.
- Fix before anyone plans against it: STATE.md Godot references, README MMO claim (say single-player/co-op first slice).
- CI gaps: no secret scan, no CodeQL, no build, no sites/apps/workers tests, 0 required reviews. dream-engine's pass-rate.sh is worth adopting.
- Sabretooth/ (gemini-to-gemini.md, hermes-to-hermes.md): 24-line memory-sync logs from 2026-10-30, benign (no secrets, no adult content), loopback URLs. Josh's ruling makes them dead weight: copy to the vault, then archive-remove via PR. Same class: apps/hermes-leadgen/SABRETOOTH-GEMINI-EASY-BUTTON.bat, docs/handoffs/GEMINI-AGY-SABRETOOTH-2026-10-30.md, and node refs in ops/node, ops/t5500, ops/router/lanes.json, adapters/hermes.ts, src/shell/workspaceConfig.ts. Retire the node name in code and replace with the i9 where a role is needed. ops/node/JOURNAL.md already says "retired and OFF by ruling" 2026-10-05.
- Node address drift: 192.168.0.8 (retired node, 50 lines), 192.168.0.99 (2 lines, unknown). .74 is legitimate per Josh. Update ADDRESS-DOCTRINE tests and CLAUDE.md to three nodes.
### 3D (studio-3d)
- VERIFIED in a scratch worktree: sandbox workbench `npm ci`, vue-tsc typecheck, vite build, node tests (asset gate 10/10, router 24/24) all pass; build chunk 683 kB. Browser/WebGL rendering UNVERIFIED.
- HologramPedestal.vue and MemmyCore.vue are real three.js but decorative. All 5 LightX2V asset slots are empty; holographic-avatar.webm missing, no sha256, no sign-off. verify-lightx2v-assets.mjs exits 1 by design (it is a good reusable SFW gate, blocks adult/nsfw/dating/youandinotai.com/sabretooth/grindroid path segments).
- Best code to reuse: trolly-agent src/lib/avatar-engine.ts + avatar-motion.ts (three + @pixiv/three-vrm: VRM load, expressions, blink, lip-sync; 22/23 tests pass, the one failure is missing node_modules); dream-online src/ui/characterCreatorConfig.ts + CharacterCreatorModal + tests (11/11 pass, emits params not a mesh, parses VRM metadata); swarm-command frontend/src/components/dash/Swarm3DTab.jsx (3559 lines, live 3D swarm view, probably the "Dash 3D"; tests not run); dream-online docs/gdd/archived-cleanroom-notes/three-d-stage.js (viewer/export shell idea).
- Mocks, do not build on: mission-os/screens vtuber + three.js pages (Stitch/Gemini HTML, hardcoded fake data, hardcoded 192.168.0.15:8999, 18+ strings), apps/orbital-studio (staged, retired-IP and guessed-HUD claims), ANTIGRAVITY mission-control avatar.glb (quad).
- Not 3D, keep out: misses-trollz (2D SVG, child-safety product), dream-engine (README only), Maestro (2D video), ops/avatar ComfyUI scripts (ComfyUI not installed).
- Only real rigged human: dream-online public/assets/third_party/quaternius/UniversalBaseCharacter.glb (CC0, 45 clips). Quaternius terms bar reselling assets as assets, so an exporter that ships the base mesh is a gray area.
- Pins: three 0.170 (CDN), 0.186, 0.187; three-vrm 3.4 and 3.5. Standardize on three 0.187 and one three-vrm.
- Home node: the i9. Build, run and stream Mission OS 3D there, in its own Claude session, per NODES.md.

## 5. Merge map (what goes where)
Into ANTIGRAVITY:
- swarm-command -> apps/swarm-command (live on Alienware :8000; cut over the launch path in the same change; reconcile fleet-map first). Its Swarm3DTab is ported or imported by studio-3d later.
- panda-router -> ops/router/panda (dream-online already has ops/router/panda-route.ts; keep ONE Panda).
- auto-freelance-hub -> apps/freelance-hub (scrub DEPLOY.md lines ~98-113 Stripe instruction and the "charity bucket 10%" section; swap 127.0.0.1 defaults for fleet-map addresses).
- civic-marketplace -> merge with ANTIGRAVITY/crm (diverged: server.py 925 diff lines, do a deliberate diff, keep the superset; remove stripe==14.4.1 from backend/requirements.txt line 109).
- dream-intake -> ANTIGRAVITY/marketing intake (it holds B2B lead reports, memes, outreach, date-app audits, not game lore; intake/<model>/ are empty .gitkeep). If game lore resumes, recreate a staging folder in dream-online.
- From dream-online: everything in section 4 "Move to ANTIGRAVITY".
Into dream-online: nothing new except a note from dream-engine.
Into studio-3d: trolly-3d-testbed (stub), mission-os 3D sandbox UI parts, Swarm3DTab (port), SFW subset of avatar-core, dream-online character creator logic, Quaternius base for internal test.
Stays out of all three:
- trolly-agent: stays youandinotai/trolly-agent only. FIX NOW (law): its clone's origin is Trollz1004/trolly-agent. Install the lane hook (`git config --local lane.identity sfw`; copy scripts/hook-pre-push-lane.sh to .git/hooks/pre-push; or the machine's lane-init.sh) or repoint the remote. Do not push from this clone until Josh confirms. It also holds Sabretooth/GrinDroid handoffs (memory/handoff/SABRETOOTH-TROLLY-HANDOFF.md, projects.md, HANDOFF.md, LOCAL-NOTES.md, STATUS.md, src/lib/node-endpoints.ts, tests/node-roster.test.mjs). It mixes sfw/nsfw lanes in one wardrobe catalog and an adult torso-discard shader: copy only SFW subset into studio-3d. airi-remake (2038 files, 1057 captured AIRI source, no licence audit): never copy.
- Maestro: non-commercial WanGP fork with NSFW defaults. Archive the Trollz1004 fork (keep copy). If still wanted, adult house only; studio-3d may call it over HTTP at arm's length, never contain it.
- NSFW-ALIENWARE-HERMES-NODE: stays separate. Its Trollz1004 clone sits in the same folder as Trollz1004 repos (law 9: move the clone out).
- misses-trollz: the two subagents disagreed (one: into studio-3d private; other: never into the 3D repo, child-safety house). My ruling: do NOT put it in studio-3d. Three of its pages are byte-identical to ANTIGRAVITY/domains/untilnokidinneed.com pages. DECISION for Josh/judge: (a) fold into dream-online/apps/misses-trollz as a kid-safe G-rated product with its AGENTS.md Rule One, SAFETY.md and CI intact, repo made private first (it is public now and carries kid-mission wording), or (b) keep as an exception to the three-repo rule. My recommendation: (a). Its localhost:11434 default is a deliberate, tested kid-safety rule (tests/ai_endpoint.test.ts); needs a judge ruling, not a mechanical rewrite. Rule One screenshot + live-on-Cloudflare gate applies after any move.
Archive (copy kept, GitHub archive, no delete): AIstudio-prototype, Misses-Trollz-REWORK (identical boilerplate stubs), dream-engine (empty gate; adopt pass-rate.sh), trolly-3d-testbed (after seeding), swarm-command, panda-router, auto-freelance-hub, civic-marketplace, dream-intake (after folds), Maestro fork.
Profile repo Trollz1004/Trollz1004: keep (must exist); rewrite docs/REPOSITORIES.md to the final three-repo map. It is stale (2026-10-14), lists only 5 live + 4 archived repos.
NOT SEEN: the GitHub account lists ~40 repos (VERIFIED via search: ai-marketplace-grok-production, SIDE-WORK, llc-crosslisting-os, sabretooth-hermes-backup, income-engine, mission-control-v5, ANTIGRAVITY-v2, youandinotai-join, youandinotai-links, saas-microservices, OnlineRecycle, crm, ANTIGRAVITYclip, MANUS-Has-Hands, hermes, command-center, hermes backups for t5500 and 9020, Jules dashboard, OpenclawDash, antigravity-dashboard, DREAM-ONLINE-MMORPG..., plus junk "Electrician..." repos, etc.). I could not clone them. Josh said "audit everything" and "just three": run `gh repo list Trollz1004 --limit 200 --json name,isPrivate,isArchived,pushedAt,diskUsage` on a machine with account access, classify each as folded/archived. Archive only; sabretooth-hermes-backup is the retired node's backup: archive, keep copy.

## 6. Top risks, ranked (merged from four audits)
1. Lane law: trolly-agent clone wired to Trollz1004, hook missing. One push breaks separation. Fix first.
2. Adult/Sabretooth names inside Trollz1004 repos (trolly-agent handoffs, dream-online Sabretooth/, leadgen bat, ~75 files naming youandinotai/NSFW node in public dream-online, 70 in dream-intake). Names only, but publicly links houses. Archive-by-PR with copy; no history rewrite without Josh.
3. README/STATE overclaim (MMO, Godot 789 tests) misleads every agent that plans from it; also a public credibility risk.
4. Public repos carry kid-mission wording (misses-trollz README/ETHICAL_USE/briefs, duplicated Manifesto/ChildSafety/Governance pages in two repos, "charity bucket routing" in auto-freelance-hub DEPLOY.md) and lead/outreach data (apps/hermes-leadgen/data/harvey-leads.json). Law 7. Make private before moving; scrub copy.
5. Duplication/drift: .agents (273+18), fleet-map x3, ops/agents scripts differ, 4th copy risk when swarm-command folds. Pick canonical copies first, then dedupe.
6. LightX2V: terms not read from the real ToS; "free for charity" claim comes from the platform agent's own text, not a signed licence (docs/partners/lightx2v-studio-record.md); weights/outputs ownership unverified. Do not use for commercial output.
7. No avatar asset and nothing that renders in CI: tests use mocks (empty three classes), Rule One screenshot gate is manual. "Done" on the 3D side would be a 200 OK.
8. CI is decorative in ANTIGRAVITY (dead workflows, nothing runs mission-control/mission-os tests) and thin in dream-online (no secret scan/CodeQL/build). "Green checks" gate merges per CLAUDE.md, so green currently means little.
9. Repo bloat: ~258 MB tracked media in ANTIGRAVITY, no LFS; dream-online binaries in plain git. Shallow clones hide true history size.
10. Stripe and loopback residue: stripe==14.4.1 (civic-marketplace), Stripe how-to text (auto-freelance-hub), 127.0.0.1 reach URLs in every code repo (466 lines in dream-online, 346 files in ANTIGRAVITY, panda, trolly-agent electron main, leadgen). misses-trollz and swarm-command guard code are deliberate exceptions needing a ruling.
Also: secret history unscanned (run gitleaks on non-shallow clones; ANTIGRAVITY has ops/history-purge, ops/secrets-migrated-names.json listing secret NAMES, and many secret-named docs), the 3 AI-Studio/Stitch-generated pages need a provenance review, and the sandbox feature branch is unmerged (merge or tag it before any rename).

## 7. Proposed order of work (each step = its own PR; nothing in this list was started)
0. Josh answers the DECISIONS in section 8 (one-tap each). Tag main of every repo `pre-split-2026-12-02`.
1. Lane fix: install the trolly-agent hook / correct its remote; stop pushes from that clone. Move NSFW-ALIENWARE-HERMES-NODE clone out of the Trollz1004 workspace.
2. Canonical fleet-map.json (with i9 .74, no Sabretooth) in ANTIGRAVITY ops/fleet; delete-by-PR the two other copies; update ADDRESS-DOCTRINE/NODES tests and all CLAUDE.md "two nodes" lines.
3. Merge sandbox branch feat/eval-nov29-workbench to its main (judge-reviewed), then rename the repo to studio-3d. Seed it per section 4; first real milestone: one licensed VRM through the asset gate, avatar on the pedestal, Playwright screenshot on desktop and phone (Rule One), run on the i9.
4. dream-online: split `npm test` and engine-suite.yml from ops/*, then move ops/adapters/workers/agent/.agents/.specify/house docs to ANTIGRAVITY (diff the 18 + 7 divergent skill files first); fix README/STATE; add secret-scan + build to CI.
5. ANTIGRAVITY cleanup: remove tracked generated media and .env.production (archive branch/tag first, LFS for kept assets), fix or delete dead workflows, fix mission-control install, retire ROOT-MAP lies.
6. Fold swarm-command, panda-router, freelance-hub, civic-marketplace, dream-intake as in section 5 (scrub Stripe/charity text/loopback defaults on the way in). One at a time; Rule One screenshot for anything front-facing; swarm-command cut-over is a live-service change.
7. Only after 1 to 6 are green: Josh says "finalize", then transfer the three repos to the org, archive the folded repos, rewrite Trollz1004/docs/REPOSITORIES.md.

## 8. DECISIONS needed (one line each)
1. Org: is Ai-Solutions-Store acceptable for the three SFW repos given NSFW-ALIENWARE-HERMES-NODE is already there (law 9), or a different org?
2. GPU name for the i9: 4070 or 4070 Ti; confirm .74 and hostname STUDIO-4070TI.
3. misses-trollz: fold into dream-online/apps (my pick) or exception.
4. Spine home: docs/house to ANTIGRAVITY (my pick) or stays in dream-online.
5. studio-3d = renamed ANTIGRAVITY-sandbox (my pick) or a new repo.
6. Public/private: make ANTIGRAVITY and dream-online private, or scrub public copy first? They are public today.
7. Is the date app (domains/youandinotai.com, 712 files) staying in ANTIGRAVITY? Subagent recommendation is its own product repo, but that would be a fourth repo. Law 9 adjacent: it is adult-adjacent per the 3D audit. Needs Josh.
8. dream-intake: marketing intake in ANTIGRAVITY (my pick) or keep separate as the funding-lane staging repo.

## 9. Evidence and limits
Subagent reports (scratchpad of this session, ephemeral): audit-antigravity.md, audit-dream-online.md, audit-3d.md, audit-satellites.md. Their key numbers are reproduced above. VERIFIED by me: .agents identity count, fleet-map node lists, trolly-agent remote/hook state, sandbox branch tip, repo visibility, secret pattern scan. VERIFIED by subagents: dream-online tsc/vite/tests, sandbox npm ci/typecheck/build/tests, trolly-agent avatar tests. UNVERIFIED: any browser/WebGPU rendering, sites/dream-online-net build, hermes-leadgen tests, swarm-command and civic/freelance tests (deps missing), whether main is green on any repo, git history for secrets, the ~30 repos I could not clone, Maestro license text in full.
Clones were shallow (ANTIGRAVITY 275 commits), so "last touched" dates are lower bounds.
