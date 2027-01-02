import { test } from "node:test";
import assert from "node:assert/strict";
import {
  REAL_MORPH_NAMES,
  REAL_VISEME_TARGETS,
  realFaceWeights,
  realViseme,
} from "./realFace.ts";
import { FACES_8, VISEME_SHAPES } from "./params.ts";
import type { ClaudiaFace, VisemeShape } from "../types.ts";

test("every one of the 23 mouth shapes maps to a real morph target or rest", () => {
  assert.equal(VISEME_SHAPES.length, 23);
  for (const shape of VISEME_SHAPES) {
    assert.ok(shape in REAL_VISEME_TARGETS, `${shape} has a mapping entry`);
    const target = REAL_VISEME_TARGETS[shape as VisemeShape];
    if (target !== null) {
      assert.ok((REAL_MORPH_NAMES as readonly string[]).includes(target), `${shape} -> ${target} exists in the GLB`);
      assert.ok(target.startsWith("viseme_"), `${shape} uses a viseme target`);
    }
  }
  assert.equal(REAL_VISEME_TARGETS.rest, null);
  assert.equal(REAL_VISEME_TARGETS.viseme_sil, null);
  assert.equal(REAL_VISEME_TARGETS.MBP, "viseme_PP");
  assert.equal(REAL_VISEME_TARGETS.FV, "viseme_FF");
  assert.equal(REAL_VISEME_TARGETS.A, "viseme_aa");
  assert.equal(REAL_VISEME_TARGETS.viseme_aa, "viseme_aa");
  assert.equal(REAL_VISEME_TARGETS.O, "viseme_O");
  assert.equal(REAL_VISEME_TARGETS.OO, "viseme_U");
  assert.equal(REAL_VISEME_TARGETS.L, "viseme_nn");
  assert.equal(REAL_VISEME_TARGETS.viseme_sil, null);
  assert.equal(new Set(Object.values(REAL_VISEME_TARGETS).filter(Boolean)).size, 14, "all 14 spoken visemes are used");
});

test("viseme weight is clamped and scaled to the pack amounts", () => {
  assert.equal(realViseme("rest", 1), null);
  assert.equal(realViseme("viseme_sil", 0.8), null);
  assert.equal(realViseme("A", 0), null);
  assert.equal(realViseme("A", -1), null);
  const a = realViseme("A", 1);
  assert.deepEqual(a, { target: "viseme_aa", value: 0.8 });
  const half = realViseme("MBP", 0.5);
  assert.ok(half && half.target === "viseme_PP" && Math.abs(half.value - 0.5) < 1e-9);
  const over = realViseme("viseme_O", 4);
  assert.ok(over && over.value <= 1 && Math.abs(over.value - 0.85) < 1e-9);
  const wide = realViseme("E", 1);
  assert.ok(wide && wide.value > (realViseme("viseme_SS", 1)?.value ?? 0) * 0.8);
});

test("all eight faces use real morph targets, stay in range and differ", () => {
  assert.equal(FACES_8.length, 8);
  const seen = new Set<string>();
  for (const face of FACES_8) {
    const weights = realFaceWeights(face as ClaudiaFace);
    const keys = Object.keys(weights);
    assert.ok(keys.length > 0, `${face} has weights`);
    for (const key of keys) {
      assert.ok((REAL_MORPH_NAMES as readonly string[]).includes(key), `${face}.${key} is a real morph target`);
      const value = weights[key as keyof typeof weights] ?? 0;
      assert.ok(value >= 0 && value <= 1, `${face}.${key} in 0..1`);
    }
    seen.add(JSON.stringify(Object.entries(weights).sort(([a], [b]) => a.localeCompare(b))));
  }
  assert.equal(seen.size, 8, "each face has its own weight set");
});

test("faces read clearly: shock, rage, laugh, rolling and tired are strong", () => {
  const calm = realFaceWeights("calm");
  const smug = realFaceWeights("smug");
  const shock = realFaceWeights("shock");
  const laugh = realFaceWeights("laugh");
  const rage = realFaceWeights("rage");
  const flat = realFaceWeights("flat");
  const rolling = realFaceWeights("rolling");
  const tired = realFaceWeights("tired");

  assert.ok((shock.browInnerUp ?? 0) > (calm.browInnerUp ?? 0) + 0.5, "shock lifts the inner brows");
  assert.ok((shock.eyeWideLeft ?? 0) > (calm.eyeWideLeft ?? 0) + 0.4, "shock widens the eyes");
  assert.ok((shock.jawOpen ?? 0) > 0.2, "shock opens the mouth a little");
  assert.ok((rage.browDownLeft ?? 0) > (calm.browDownLeft ?? 0) + 0.6, "rage pulls the brows down");
  assert.ok((rage.mouthFrownLeft ?? 0) > (calm.mouthFrownLeft ?? 0) + 0.2, "rage frowns");
  assert.ok((laugh.mouthSmileLeft ?? 0) > (flat.mouthSmileLeft ?? 0) + 0.6, "laugh smiles wide");
  assert.ok((laugh.eyeSquintLeft ?? 0) > (calm.eyeSquintLeft ?? 0) + 0.25, "laugh squints");
  assert.ok((smug.mouthSmileLeft ?? 0) > (smug.mouthSmileRight ?? 0) + 0.15, "smug is lopsided");
  assert.ok((flat.mouthSmileLeft ?? 0) <= 0.02 && (flat.mouthFrownLeft ?? 0) <= 0.02, "flat has a level mouth");
  assert.ok((tired.eyeBlinkLeft ?? 0) > (calm.eyeBlinkLeft ?? 0) + 0.15, "tired has heavy lids");
  assert.ok((tired.eyeSquintLeft ?? 0) > (calm.eyeSquintLeft ?? 0) + 0.15, "tired squints");
  assert.ok((rolling.eyeBlinkLeft ?? 0) <= 0.2, "rolling keeps the eyes mostly open");
  assert.ok((rolling.mouthSmileLeft ?? 0) < 0.2, "rolling does not grin");
});
