import { test } from "node:test";
import assert from "node:assert/strict";
import {
  LOOK_IDS,
  LOOK_LABELS,
  MOUTH_SHAPES_8,
  FACES_8,
  VISEMES_15,
  VISEME_SHAPES,
  visemeParams,
  faceParams,
  signColors,
  shapeLabel,
} from "./params.ts";
import type { ClaudiaFace, VisemeShape } from "../types.ts";

test("three looks, eight mouths, eight faces, fifteen HeadTTS visemes", () => {
  assert.deepEqual(LOOK_IDS, ["realistic", "fire", "redhair"]);
  assert.deepEqual(LOOK_LABELS, { realistic: "Realistic", fire: "Fire", redhair: "Red-haired" });
  assert.deepEqual([...MOUTH_SHAPES_8], ["rest", "MBP", "FV", "E", "A", "O", "OO", "L"]);
  assert.equal(MOUTH_SHAPES_8.length, 8);
  assert.deepEqual([...FACES_8], ["calm", "smug", "shock", "laugh", "rage", "flat", "rolling", "tired"]);
  assert.equal(FACES_8.length, 8);
  assert.equal(VISEMES_15.length, 15);
  for (const name of VISEMES_15) assert.ok(name.startsWith("viseme_"), name);
  assert.equal(new Set(VISEMES_15).size, 15);
  for (const name of ["rest", "MBP", "FV", "E", "A", "O", "OO", "L"] as const) {
    assert.ok(VISEME_SHAPES.includes(name), `${name} is a viseme shape`);
  }
});

test("each of the 23 mouth shapes has numeric parameters", () => {
  assert.equal(VISEME_SHAPES.length, 23);
  for (const shape of VISEME_SHAPES) {
    const p = visemeParams(shape);
    for (const key of ["open", "width", "round", "teeth", "tongue", "press"] as const) {
      assert.equal(typeof p[key], "number", `${shape}.${key}`);
      assert.ok(Number.isFinite(p[key]), `${shape}.${key} finite`);
    }
    assert.ok(p.open >= 0 && p.open <= 1);
    assert.ok(p.width >= 0 && p.width <= 1);
    assert.ok(p.round >= 0 && p.round <= 1);
  }
});

test("the eight core mouth shapes are visibly different", () => {
  const rest = visemeParams("rest");
  const closed = visemeParams("MBP");
  const fv = visemeParams("FV");
  const wide = visemeParams("E");
  const open = visemeParams("A");
  const round = visemeParams("O");
  const smallRound = visemeParams("OO");
  const tongue = visemeParams("L");

  assert.ok(closed.open === 0 && closed.press > 0.6, "lips truly close for M/B/P");
  assert.equal(visemeParams("viseme_PP").open, 0, "viseme_PP closes too");
  assert.ok(fv.teeth > 0.5 && fv.teethOnLip, "F/V shows teeth on the lower lip");
  assert.ok(wide.width > 0.75, "E is wide");
  assert.ok(wide.width > rest.width + 0.15);
  assert.ok(open.open > 0.75, "A is open");
  assert.ok(open.open > round.open && round.open > smallRound.open, "A > O > OO");
  assert.ok(round.round > 0.7);
  assert.ok(smallRound.round > 0.85 && smallRound.width < round.width, "OO is small and round");
  assert.ok(tongue.tongue > 0.7, "L raises the tongue");
  assert.equal(visemeParams("viseme_FF").teethOnLip, true);
  assert.equal(visemeParams("viseme_aa").open, open.open, "viseme_aa matches A");
  assert.equal(visemeParams("viseme_U").round, smallRound.round, "viseme_U matches OO");
});

test("all eight faces have distinct settings", () => {
  const seen = new Set<string>();
  for (const face of FACES_8) {
    const p = faceParams(face as ClaudiaFace);
    for (const key of ["browRaise", "browAngle", "eyeOpen", "smile", "jaw", "tilt", "squint", "lookUp"] as const) {
      assert.equal(typeof p[key], "number", `${face}.${key}`);
    }
    seen.add(`${p.browRaise}|${p.browAngle}|${p.eyeOpen}|${p.smile}|${p.jaw}`);
  }
  assert.equal(seen.size, 8, "each face has its own look");
  assert.ok(faceParams("shock").eyeOpen > faceParams("flat").eyeOpen);
  assert.ok(faceParams("rage").browAngle < faceParams("calm").browAngle || faceParams("rage").jaw > faceParams("calm").jaw);
  assert.ok(faceParams("tired").eyeOpen < faceParams("calm").eyeOpen);
  assert.ok(faceParams("laugh").smile > faceParams("flat").smile);
});

test("sign colours and shape labels are words plus values", () => {
  assert.ok(signColors().length === 3);
  for (const shape of VISEME_SHAPES) assert.ok(shapeLabel(shape).length > 0);
  assert.equal(shapeLabel("MBP" as VisemeShape), "Closed (M/B/P)");
});
