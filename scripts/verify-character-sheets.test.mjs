import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  REASON,
  verifyCharacterSheets,
} from "./lib/character-sheet.mjs";
import { listCharacterSheets } from "./lib/character-sheet.mjs";

const sha256 = (text) => createHash("sha256").update(text).digest("hex");
const AVATAR_TEXT = "three.js geometry";
const AVATAR_HASH = sha256(AVATAR_TEXT);

function fixtureRoot() {
  const root = mkdtempSync(join(tmpdir(), "character-sheet-"));
  writeFileSync(join(root, "avatar.vue"), AVATAR_TEXT);
  return root;
}

function makeSheet(overrides = {}) {
  return {
    schemaVersion: 1,
    id: "test-character",
    name: "Test Character",
    role: "npc",
    audience: "all-audience",
    body: {
      kind: "procedural",
      rig: {
        standard: "vrm-humanoid",
        bound: false,
        bones: [
          "hips",
          "spine",
          "chest",
          "upperChest",
          "neck",
          "head",
          "leftUpperLeg",
          "leftLowerLeg",
          "leftFoot",
          "rightUpperLeg",
          "rightLowerLeg",
          "rightFoot",
          "leftShoulder",
          "leftUpperArm",
          "leftLowerArm",
          "leftHand",
          "rightShoulder",
          "rightUpperArm",
          "rightLowerArm",
          "rightHand",
        ],
      },
      heightMeters: 1.75,
      proportions: { head: 1, shoulders: 1, torso: 1, legs: 1 },
      blendShapes: ["blink"],
    },
    outfit: {
      head: { item: "Cap", material: "cloth", asset: null },
      top: { item: "Shirt", material: "cloth", asset: null },
      bottom: { item: "Trousers", material: "cloth", asset: null },
      feet: { item: "Boots", material: "cloth", asset: null },
      hands: { item: "Gloves", material: "cloth", asset: null },
      accessory: { item: "Badge", material: "metal", asset: null },
    },
    materials: [
      { id: "cloth", baseColor: "#445566", metalness: 0, roughness: 1 },
      { id: "metal", baseColor: "#aabbcc", metalness: 1, roughness: 0.2 },
    ],
    animations: ["idle", "walk", "talk"],
    expressions: ["neutral", "blink"],
    voice: null,
    persona: { soulPath: "" },
    assets: [
      {
        id: "avatar",
        kind: "threejs-geometry",
        path: "avatar.vue",
        sha256: AVATAR_HASH,
        license: "Private — house original.",
        source: "Written in this test.",
      },
    ],
    budget: { trianglesFull: 20000, trianglesLods: [20000, 8000, 2000], texturePx: 1024 },
    ...overrides,
  };
}

function gate(root, sheets) {
  const files = sheets.map((sheet, index) => {
    const file = join(root, `sheet-${index}.character.json`);
    writeFileSync(file, JSON.stringify(sheet));
    return file;
  });
  return verifyCharacterSheets({ sheetFiles: files, root });
}

test("the studio's checked-in sheets all mount", () => {
  const result = verifyCharacterSheets({});
  assert.equal(result.ok, true, JSON.stringify(result.blocked));
  assert.ok(result.mounted.some((sheet) => sheet.id === "claudia"));
  assert.ok(listCharacterSheets().length >= 1);
});

test("an empty sheet set is refused", () => {
  const result = verifyCharacterSheets({ sheetFiles: [] });
  assert.equal(result.ok, false);
  assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.EMPTY_SHEET_SET));
});

test("a valid sheet with a matching hash mounts", () => {
  const root = fixtureRoot();
  try {
    assert.equal(gate(root, [makeSheet()]).ok, true);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an unknown schema version is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet({ schemaVersion: 2 })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.UNSUPPORTED_SCHEMA_VERSION));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an audience other than all-audience is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet({ audience: "adult" })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.AUDIENCE_NOT_ALL));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("two sheets with the same id are refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet(), makeSheet()]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.DUPLICATE_ID));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an NPC without three level-of-detail budgets is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet({ budget: { trianglesFull: 20000, texturePx: 1024 } })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.INVALID_BUDGET));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a voice without a known license is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet({ voice: { id: "v1", license: "unknown", source: "nowhere" } })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.VOICE_MISSING_LICENSE));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an absolute persona path is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet({ persona: { soulPath: "C:\\souls\\npc.md" } })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.INVALID_PERSONA));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an outfit slot naming an unknown material is refused", () => {
  const root = fixtureRoot();
  try {
    const outfit = { ...makeSheet().outfit, top: { item: "Shirt", material: "silk", asset: null } };
    const result = gate(root, [makeSheet({ outfit })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.UNKNOWN_MATERIAL));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an asset path that escapes the repository is refused", () => {
  const root = fixtureRoot();
  try {
    const assets = [{ ...makeSheet().assets[0], path: "../outside.vue" }];
    const result = gate(root, [makeSheet({ assets })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.OUT_OF_ROOT));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an unknown role is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [makeSheet({ role: "mascot" })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.INVALID_ROLE));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an imported model that is not bound is refused", () => {
  const root = fixtureRoot();
  try {
    const body = { ...makeSheet().body, kind: "vrm" };
    const result = gate(root, [makeSheet({ body })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.RIG_NOT_BOUND));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a missing proportion is refused", () => {
  const root = fixtureRoot();
  try {
    const body = { ...makeSheet().body, proportions: { head: 1, shoulders: 1, torso: 1 } };
    const result = gate(root, [makeSheet({ body })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.INVALID_PROPORTIONS));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a bone listed twice is refused", () => {
  const root = fixtureRoot();
  try {
    const body = { ...makeSheet().body, rig: { ...makeSheet().body.rig, bones: [...makeSheet().body.rig.bones, "hips"] } };
    const result = gate(root, [makeSheet({ body })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.DUPLICATE_BONE));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an outfit item that is not a string is refused", () => {
  const root = fixtureRoot();
  try {
    const outfit = { ...makeSheet().outfit, head: { item: 123, material: "cloth", asset: null } };
    const result = gate(root, [makeSheet({ outfit })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.INVALID_OUTFIT));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an unknown top-level field is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [{ ...makeSheet(), extra: true }]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.UNKNOWN_FIELD));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a duplicate material id is refused", () => {
  const root = fixtureRoot();
  try {
    const first = makeSheet().materials[0];
    const result = gate(root, [makeSheet({ materials: [...makeSheet().materials, { ...first }] })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.DUPLICATE_MATERIAL));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("an asset path that is a directory is refused without a crash", () => {
  const root = fixtureRoot();
  try {
    mkdirSync(join(root, "folder"));
    const assets = [{ ...makeSheet().assets[0], path: "folder" }];
    const result = gate(root, [makeSheet({ assets })]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.INVALID_ASSET));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("a voice without a hash is refused", () => {
  const root = fixtureRoot();
  try {
    const result = gate(root, [
      makeSheet({ voice: { id: "v1", license: "CC0-1.0", source: "written here" } }),
    ]);
    assert.equal(result.ok, false);
    assert.ok(result.blocked[0].reasons.some((reason) => reason.code === REASON.VOICE_MISSING_HASH));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
