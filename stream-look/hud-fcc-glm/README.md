# Stream HUD, fcc-glm lane

Job B of the stream look swarm: the HUD, from the fcc-glm lane (Ollama Cloud,
GLM 5.4). It sits on this lane's own moving background.

- `index.html` is the whole offering: one file, no outside requests. It holds
  the avatar frame (top left), the map of the three PCs (top right), the job
  tracker (right) and the hotbar (bottom centre). At phone width they stack.
- `proof/` holds its screenshots, the pictures beside the reference, and the
  numbers from the Eyes gate (`proof/numbers.json`).
- `check.mjs` is the test for the file's rules. Run it with `node check.mjs`.

The job tracker reads `window.missionState.jobs`, an array of `{ name, lane,
status }`. Without it, it shows five made-up jobs. The map reads
`window.missionState.pcs`, three `{ name, status }`; without it, it shows three
idle PCs. The only green glow sits on the job that waits on you and on its
hotbar slot.

Without WebGL2 the page shows the background's still carbon ground and its one
line of text, and the HUD panels stay on top of it.
