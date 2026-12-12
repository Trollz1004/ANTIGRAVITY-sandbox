# Moving background, fcc-glm lane

Job A of the stream look swarm: the moving background, from the fcc-glm lane
(Ollama Cloud, GLM 5.4).

- `index.html` is the whole offering: one file, WebGL2, no outside requests.
- `proof/` holds its screenshots, the pictures beside the reference, and the
  numbers from the Eyes gate.
- `check.mjs` is the test for the file's rules. Run it with `node check.mjs`.

For the proof only, keys 0 to 9 set `window.missionState.jobsRunning` and the F
key fires one failure. The page reads `window.missionState` every frame.
