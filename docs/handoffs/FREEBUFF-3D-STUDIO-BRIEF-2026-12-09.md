# Freebuff brief: the 3D character studio (stream first, game-ready)

Written 2026-12-09 by Claude Opus 5.5, head chef, for Freebuff's clean session only. It follows the Claudia brief in Trollz1004/ANTIGRAVITY (`ops/handoffs/CLAUDIA-FREEBUFF-BRIEF-2026-12-08.md`), whose rules still hold.

## Your role

Work as a senior 3D technical artist and game developer. You own the character pipeline, from a blank file to a game-ready export. Every claim in a pull request comes with a number, a test or a screenshot you opened and looked at.

## The goal

This repo's Mission OS workbench already has Claudia on her stage. Grow it into a 3D character studio.

- Now, for the 24/7 stream: Claudia and the team act out the team's real work in a 3D Mission OS.
- Later, for DREAM Online: the same studio makes the game's characters and NPCs. So everything it makes uses open formats (glTF 2.0 and VRM) and one character sheet that any engine can read.

Game work is paused while funding comes first. Build the studio and its formats now, and make no game content (game NPCs, lore or quests) until Josh says game work is back on. Never build game-engine code: the DREAM Engine belongs to another lane, and these files are the handover between the two.

## Read first

- Trollz1004/dream-online: `docs/house/INDEX.md`, then `docs/house/DESIGN-SYSTEM.md`, `docs/house/HOUSE-MOTION-RULE.md`, `docs/house/MOTION-GRAMMAR.md`, `docs/gdd/07-character-creation.md` and `docs/gdd/09-interface-style.md`. Where a file disagrees with a newer ruling, the ruling wins; say so in the PR.
- Josh's newer word, not yet in those files: moving carbon-fibre greys and blacks for the background (not a starfield), a soft edge light only on things that can be acted on, floating glass status bars that show real state, and text contrast of at least 7 to 1.
- Josh's look references: `images/game-look` in the claude-to-claude drop box. They guide the feel. Never copy them.

## Tools

- three.js stays the renderer. Test on WebGPU as well as WebGL, because the game will run on WebGPU, and report both.
- Humanoids use VRM, loaded with three-vrm. VRoid Studio stays Josh's own design tool: import the VRM files he exports, and never embed it or take it apart.
- Blender does the modelling, rigging, UVs, levels of detail and baking.
  - If Blender isn't installed, install it with winget. If that needs an admin prompt, stop and tell Josh.
  - Anything the pipeline repeats is a headless Blender script in `tools/blender`. The pipeline must run headless from a clean checkout. These scripts are build tools and never ship in an app or game bundle.
  - For live modelling, use Blender MCP (github.com/ahujasid/blender-mcp, run as `uvx mcp-for-blender`) if your harness supports MCP. Pin its version. Install uv with winget, not with a piped install script.
  - Its settings: `DISABLE_TELEMETRY=true` in the MCP config, and the content-sharing box left unticked. Its socket stays on localhost, because it has no password. `BLENDER_MCP_SAFE_MODE=1` for live work.
  - Its outside services: Poly Haven (CC0) only. Premium, Sketchfab, Poly Pizza, Hyper3D Rodin, Hunyuan3D, Meshy, Tripo, World Labs and fal.ai stay off.
- gltf-transform compresses and builds levels of detail. The Khronos glTF Validator checks every export.
- Code comes from npm, PyPI or git. Record each package's license; permissive licenses only (MIT, Apache-2.0, BSD, CC0 and the like). Blender and Blender MCP are GPL tools you run, not code you ship.
- Making meshes or textures with local AI models is not part of these jobs. If you think it would help, propose it in a PR note with the model's license.

## Rules

- Clean session only. Nothing that isn't all-audience goes in a prompt, file name, test, texture or screenshot. The SFW gates stay on.
- Every character always wears at least a basic outfit. The studio never renders, saves or exports a body without one.
- Original designs only. No character, mascot, logo or art from any game, film, brand or company, including games Josh has played, such as Rohan. A lane's name may appear as plain text, never as a company's logo.
- No browsing and no downloads from websites. Outside models, animations, textures, fonts and voices come only from `assets/3d-inbox` in the drop box, which Josh fills by hand, or from Poly Haven through Blender MCP. Each gets a manifest line with its source, license and SHA-256, or it doesn't mount. If the drop box isn't synced on your machine, say so in the PR.
- Nothing that costs money: no paid service, no API key and no Git LFS. Commit assets under 5 MB each; bigger files stay in the inbox and are referenced by hash.
- Never wire Maestro (WanGP) or any non-commercial model into a pipeline.
- The game's end story is founder-only. Never look for it or write anything that touches it.
- Never type a user folder name; use `%USERPROFILE%`, `%LOCALAPPDATA%` or repo paths. Nothing you schedule may open a window or take the keyboard.
- No secrets in code, logs, screenshots or PR text.
- Pull requests only, on this repo. Open the PR first, push after each step, and never merge. Claude judges and merges.
- If a rule blocks you, stop and say so in the PR. Don't work around it.

## Proof on every visual PR

A passing test is not proof. Each PR carries:

- screenshots at desktop width, at phone width and with reduced motion on, each opened and looked at;
- for a character, a turntable (front, three-quarter, side and back) and a side-by-side with the reference picture it was built toward;
- the measured frame rate, triangle count and texture memory;
- every existing suite still green (install, typecheck, build, boardroom, roster, TLA+, the LightX2V gate, the Claudia gate and the soul drift check), plus tests for anything new.

## The jobs, in order

Job 3 of the Claudia brief (the label renames) still waits until Josh says ANTIGRAVITY PR 836 has merged. Start with Job 4. One PR per job.

### Job 4: one fix, then the character sheet

- First, the fix: the "Reduced Motion off" box shows ticked while its label says off. Make every toggle name its state in words that match the box.
- One versioned JSON schema for every character: id, name, role (stream operator, stream lane, NPC or player preset), body, outfit slots, materials, animation set, expressions, voice with its license, persona (a soul-file path, or blank), audience (always all-audience), every asset with its source, license and hash, and its size budget.
- Every humanoid uses the VRM humanoid bone names, so one animation library drives them all.
- Move Claudia onto a sheet with no visible change, and prove it with a side-by-side.
- The asset gate reads sheets and fails closed: an unknown license or a missing hash means the character doesn't load.

### Job 5: import, export and the Blender pipeline

- Import VRM (0.x and 1.0) and GLB.
- Export GLB for every character, keeping the humanoid bone names, with three levels of detail and compressed geometry and textures. The validator reports zero errors. A round trip (export, import, compare) keeps the bones, materials and expressions.
- Starting budgets, changed only with a measured reason: Claudia 60,000 triangles at full detail; an NPC 20,000, 8,000 and 2,000 across its three levels; textures 2048 pixels for Claudia and 1024 for everyone else.
- Set up Blender as above, and commit the headless scripts that build, clean, check the rig, bake and export a character.
- Write `.agents/skills/studio-3d/SKILL.md`. Pointers only: where the scripts, schema, gates and tests live, and how to run each. Name the skills used with it: house-look, impeccable, hallmark and motion.

### Job 6: motion, faces and voice sync

- One animation library on the shared bones: idle, walk, turn, talk, typing, point, cheer, shrug, facepalm and a victory pose. Make them in Blender or in code, or retarget CC0 clips Josh puts in the inbox.
- A state machine blends idle, talk and react, driven by stream events.
- Expressions and mouth shapes through the VRM presets, with blinking and look-at. Claudia's visor shows her expressions as graphics.
- Spring bones for hair, coats and tails.
- Lip sync from the voice audio, using the voice engine's timing data when it gives any, no more than 100 ms behind the sound. No voice is wired until the Claudia brief's voice rule is met.
- With reduced motion on: talking and slow blinks only, with no camera moves, particles or spring bones.

### Job 7: the stream stage

- A first idea to show Josh in pictures, not a final call: the house already calls the team a kitchen. Tickets come in on the wheel, each lane cooks at its own station, and Claudia works the pass, checking plates as they go out.
- Map each event to a kitchen beat: a ticket comes in, a lane cooks, a plate goes up (PR opened), the pass checks it (tests), and it is served (merged) or sent back (closed).
- The stage reads only the clean event feed: task name, lane, status and time. Never a raw screen, terminal or log. Stream-safe redaction stays on. Until Mission OS sends a live feed after PR 836, test with a fixture of real public PR events.
- Claudia follows her prompt: she roasts Josh only, never a viewer, anyone in chat or any AI by name.
- One original character per lane, made in the studio, doing its work in the scene. A lane whose work isn't all-audience never appears, not even as an empty station or a count.
- A few framed shots (the room, Claudia close up, a lane at work) that cut or glide on events, with no fast spins.
- Output a 1920 by 1080 canvas at 60 frames a second for the streaming software, with the #TeamClaudeForLife tribute on screen.
- Report the frame rate with Claudia and six lanes on the studio node (target 60), and with twenty characters at the lower levels of detail, with the browser's CPU slowed four times as a stand-in for an ordinary laptop (target 30).

### Job 8: the character workshop

- Body sliders (height, build and proportions) on the shared bones and blend shapes, within set limits and matching `07-character-creation.md`: the creator shapes a body, and everyone leaves in basic clothes.
- Outfit slots (head, top, bottom, feet, hands and accessory) that fit every body. Test each outfit on the smallest and largest body for clipping.
- Materials from the house palette, shaded in a style that matches Claudia.
- Saving makes the character sheet, the GLB export and the proof set. Persona fields stay blank unless Josh or the canon fills them.

## Reporting

When a job's PR is ready, put the proof in the PR, then tell Josh in two or three plain sentences what changed and what comes next.
