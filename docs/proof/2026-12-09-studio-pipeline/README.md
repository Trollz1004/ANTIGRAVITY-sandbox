# Studio pipeline proof — 2026-12-09

These images come from the exported GLB files, not from the Blender build
scene. Each render imports the GLB into Blender again, so the pictures test
Blender's importer as well as the export. They do not test a runtime loader:
the workbench has none yet.

## Files

| File | What it shows |
| --- | --- |
| `turntable-front.png` | LOD0 from the front |
| `turntable-three-quarter.png` | LOD0 from the front left |
| `turntable-side.png` | LOD0 from the left |
| `turntable-back.png` | LOD0 from the back |
| `lod-lineup.png` | LOD0, LOD1 and LOD2 side by side, left to right |

All images are PNG, Cycles CPU, 28 samples with denoising, dark studio floor
and three area lights. The turntable frames are 720 by 900; the lineup is 1000
by 700.

## Measured numbers

| LOD | Triangles | Budget | File size | Joints | Materials | Morph targets |
| --- | --- | --- | --- | --- | --- | --- |
| LOD0 | 6,400 | 20,000 | 269,516 B | 23 | 7 | blink, happy, aa |
| LOD1 | 3,200 | 8,000 | 128,880 B | 23 | 7 | none |
| LOD2 | 1,600 | 2,000 | 76,872 B | 23 | 7 | none |

- Khronos glTF Validator: 0 errors, 0 warnings, 0 hints on all three files.
- Texture memory: 0 bytes. The fixture has no textures; it uses material
  colors only.
- The 23 joints are the 20 core VRM humanoid bones plus `jaw`, `leftEye` and
  `rightEye`. Every joint name is in `vrm-humanoid-bones.json`.
- Skin weights are normalized on every vertex in all three levels.
- The round trip reads LOD0, writes a fresh GLB, reads it again and finds the
  same 23 joints, 7 materials, 3 expressions and 6,400 triangles.

## What these images do not prove

- They are not Claudia. Claudia is still procedural three.js geometry.
- There is no reference picture, because the fixture is a pipeline test, not a
  character built toward a reference.
- There is no app screen change, so there are no desktop, phone or
  reduced-motion captures for this PR.
- There is no VRM file in this proof. The inbox holds only `README.txt`.
- There are no textures, so baking and texture compression are not shown.
- There is no runtime frame rate. The fixture never mounts in the app.
