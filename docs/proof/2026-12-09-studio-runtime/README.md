# Studio runtime proof — 2026-12-09

Headless Chrome at desktop 1280 x 800, at phone width 390, and with Reduced
Motion on. Chrome used SwiftShader software WebGL, so the frame rate is a floor,
not a hardware result. Every image was opened and looked at.

| File | What it shows |
| --- | --- |
| `01-desktop.png` | The Studio tab at desktop width: the fixture on the stage, the live audit and the 29 fps reading |
| `02-phone.png` | The first phone viewport: header, intro and the top of the stage |
| `02b-phone-full.png` | The full phone page: stage, audit, fixture table and the not-yet list |
| `03-reduced-motion.png` | Reduced Motion on: one static frame, no turntable |

## Measured

- The loaded file is `assets/studio/mannequin/mannequin-lod0.glb`: GLB, 1 skin,
  23 joints, 0 unknown joints, 6,400 mesh triangles, 7 materials, morph targets
  `aa`, `blink` and `happy`, 0 bytes of texture memory.
- The stage reports 6,592 rendered triangles and 9 draw calls. That total
  includes the grid and the pedestal, not only the character.
- Frame rate: 29 fps in the captured run (30 fps in the run before it), at
  1280 x 800 under software WebGL.
- Reduced Motion: the toggle says on, `data-motion="off"`, and the frame-rate
  line reads "static frame (reduced motion or loading)".
- `vue-tsc --noEmit` exit 0; `vite build` exit 0; studio gate 3 mounted,
  0 blocked; 14 of 14 studio tests pass; the GLB round trip exits 0.

## What this does not prove

- No real VRM has loaded. The VRM path is registered and takes the same input,
  but only the GLB fixture is tested.
- No texture. The 5 MB ceiling and texture memory are still untested.
- The fixture is a mannequin, not an avatar and not Claudia.
- The frame rate is software WebGL, not the stream node's GPU.
