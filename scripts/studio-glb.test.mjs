import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import test from "node:test";

import { NodeIO } from "@gltf-transform/core";

import { MANIFEST_PATH, compareSummaries, countTriangles, summarizeDocument, validateGlb } from "./lib/studio-glb.mjs";

const summary = () => ({
  joints: ["hips", "spine", "head"],
  materials: ["coat", "shell"],
  morphTargets: ["aa", "blink", "happy"],
  triangles: 6400,
  weighted: true,
});

test("a round trip with the same parts has no problems", () => {
  assert.deepEqual(compareSummaries(summary(), summary()), []);
});

test("a lost bone fails the round trip", () => {
  const after = summary();
  after.joints = ["hips", "spine"];
  assert.match(compareSummaries(summary(), after).join("\n"), /joints lost: head/);
});

test("a lost material fails the round trip", () => {
  const after = summary();
  after.materials = ["coat"];
  assert.match(compareSummaries(summary(), after).join("\n"), /materials lost: shell/);
});

test("a lost expression fails the round trip", () => {
  const after = summary();
  after.morphTargets = ["blink", "happy"];
  assert.match(compareSummaries(summary(), after).join("\n"), /expressions lost: aa/);
});

test("a changed triangle count fails the round trip", () => {
  const after = summary();
  after.triangles = 6399;
  assert.match(compareSummaries(summary(), after).join("\n"), /triangle count changed/);
});

test("the exported LOD0 keeps the VRM bones, materials and expressions", async () => {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const lod0 = manifest.assets.find((asset) => asset.lod === 0);
  const io = new NodeIO();
  const document = await io.read(resolve(MANIFEST_PATH, "..", "..", "..", "..", lod0.path));
  const inspected = summarizeDocument(document);

  for (const bone of ["hips", "spine", "chest", "upperChest", "neck", "head", "leftHand", "rightFoot"]) {
    assert.ok(inspected.joints.includes(bone), `missing bone ${bone}`);
  }
  assert.deepEqual(inspected.materials, ["amber", "coat", "coatDark", "coatLight", "cyan", "shell", "visor"]);
  assert.deepEqual(inspected.morphTargets, ["aa", "blink", "happy"]);
  assert.equal(inspected.weighted, true);
  assert.equal(countTriangles(document), lod0.triangles);
});

test("the exported LOD0 validates with zero errors", async () => {
  const manifest = JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));
  const lod0 = manifest.assets.find((asset) => asset.lod === 0);
  const report = await validateGlb(resolve(MANIFEST_PATH, "..", "..", "..", "..", lod0.path));
  assert.equal(report.issues.numErrors, 0);
});
