import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { Document, NodeIO } from "@gltf-transform/core";

import {
  MANIFEST_PATH,
  assetPath,
  checkManifest,
  compareSummaries,
  countTriangles,
  summarizeDocument,
  validateGlb,
} from "./lib/studio-glb.mjs";

const summary = () => ({
  joints: ["hips", "spine", "head"],
  materials: ["coat", "shell"],
  materialColors: { coat: "27515f", shell: "bfe2e6" },
  morphTargets: ["aa", "blink", "happy"],
  morphDeltas: { aa: 24, blink: 260, happy: 24 },
  triangles: 6400,
  weighted: true,
});

const manifest = () => JSON.parse(readFileSync(MANIFEST_PATH, "utf8"));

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

test("a changed material color fails the round trip", () => {
  const after = summary();
  after.materialColors = { coat: "ff0000", shell: "bfe2e6" };
  assert.match(compareSummaries(summary(), after).join("\n"), /material coat color changed/);
});

test("changed expression deltas fail the round trip", () => {
  const after = summary();
  after.morphDeltas = { aa: 0, blink: 260, happy: 24 };
  assert.match(compareSummaries(summary(), after).join("\n"), /expression aa deltas changed/);
});

test("the gate refuses a non-permissive license", () => {
  const value = manifest();
  value.assets[0].license = "GPL-3.0";
  assert.ok(checkManifest(value).some((problem) => problem.code === "UNKNOWN_LICENSE"));
});

test("the gate refuses a wrong hash", () => {
  const value = manifest();
  value.assets[0].sha256 = "0".repeat(64);
  assert.ok(checkManifest(value).some((problem) => problem.code === "SHA_MISMATCH"));
});

test("the gate refuses a budget overflow", () => {
  const value = manifest();
  value.assets[0].triangles = 99999;
  assert.ok(checkManifest(value).some((problem) => problem.code === "BUDGET_EXCEEDED"));
});

test("the gate refuses a budget above the class ceiling", () => {
  const value = manifest();
  value.assets[0].budget = 99999;
  assert.ok(checkManifest(value).some((problem) => problem.code === "BUDGET_ABOVE_CEILING"));
});

test("the gate counts a triangle strip by its faces", () => {
  const document = new Document();
  const buffer = document.createBuffer();
  const position = document.createAccessor().setType("VEC3").setArray(new Float32Array(12)).setBuffer(buffer);
  const indices = document.createAccessor().setType("SCALAR").setArray(new Uint16Array([0, 1, 2, 3])).setBuffer(buffer);
  const primitive = document.createPrimitive().setAttribute("POSITION", position).setIndices(indices).setMode(5);
  document.createMesh().addPrimitive(primitive);

  assert.equal(countTriangles(document), 2);
  primitive.setMode(0);
  assert.equal(countTriangles(document), 0);
});

test("the gate refuses an unfilled outfit", () => {
  const value = manifest();
  value.outfit.top = "";
  assert.ok(checkManifest(value).some((problem) => problem.code === "MISSING_OUTFIT"));
});

test("the gate refuses levels that do not get smaller", () => {
  const value = manifest();
  value.assets[0].triangles = 1600;
  value.assets[1].triangles = 3200;
  assert.ok(checkManifest(value).some((problem) => problem.code === "LOD_NOT_DESCENDING"));
});

test("the exported LOD0 keeps the VRM bones, materials and expressions", async () => {
  const lod0 = manifest().assets.find((asset) => asset.lod === 0);
  const io = new NodeIO();
  const document = await io.read(assetPath(lod0));
  const inspected = summarizeDocument(document);

  for (const bone of ["hips", "spine", "chest", "upperChest", "neck", "head", "leftHand", "rightFoot"]) {
    assert.ok(inspected.joints.includes(bone), `missing bone ${bone}`);
  }
  assert.deepEqual(inspected.materials, ["amber", "coat", "coatDark", "coatLight", "cyan", "shell", "visor"]);
  assert.deepEqual(inspected.morphTargets, ["aa", "blink", "happy"]);
  assert.ok(Object.values(inspected.materialColors).every((color) => /^[0-9a-f]{6}$/.test(color)));
  assert.ok(Object.values(inspected.morphDeltas).every((moved) => moved > 0));
  assert.equal(inspected.weighted, true);
  assert.equal(countTriangles(document), lod0.triangles);
});

test("the exported LOD0 validates with zero errors", async () => {
  const lod0 = manifest().assets.find((asset) => asset.lod === 0);
  const report = await validateGlb(assetPath(lod0));
  assert.equal(report.issues.numErrors, 0);
});
