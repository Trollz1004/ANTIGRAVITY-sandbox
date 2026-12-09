import { test } from "node:test";
import assert from "node:assert/strict";

import {
  CORE_HUMANOID_BONES,
  VRM_HUMANOID_BONES,
  claudiaSheet,
  materialColor,
  outfitItems,
} from "./sheet.ts";

test("Claudia's sheet is versioned, all-audience and named on screen", () => {
  assert.equal(claudiaSheet.schemaVersion, 1);
  assert.equal(claudiaSheet.id, "claudia");
  assert.equal(claudiaSheet.name, "Claudia");
  assert.equal(claudiaSheet.audience, "all-audience");
  assert.equal(claudiaSheet.role, "stream-operator");
});

test("every declared bone uses a VRM humanoid name and all core bones are present", () => {
  for (const bone of claudiaSheet.body.rig.bones) {
    assert.ok(VRM_HUMANOID_BONES.includes(bone), `${bone} is not a VRM humanoid bone`);
  }
  for (const bone of CORE_HUMANOID_BONES) {
    assert.ok(claudiaSheet.body.rig.bones.includes(bone), `${bone} is missing`);
  }
});

test("Claudia always wears a full outfit", () => {
  for (const slot of ["top", "bottom", "feet"] as const) {
    assert.ok(claudiaSheet.outfit[slot].item.length > 0, `${slot} is covered`);
  }
  assert.equal(outfitItems(claudiaSheet).length, 6);
});

test("the sheet palette still holds the colours the avatar renders", () => {
  assert.equal(materialColor(claudiaSheet, "coat", "#000000"), 0x27515f);
  assert.equal(materialColor(claudiaSheet, "coatLight", "#000000"), 0x356a7a);
  assert.equal(materialColor(claudiaSheet, "coatDark", "#000000"), 0x18343e);
  assert.equal(materialColor(claudiaSheet, "shell", "#000000"), 0xbfe2e6);
  assert.equal(materialColor(claudiaSheet, "visor", "#000000"), 0x06141b);
  assert.equal(materialColor(claudiaSheet, "cyan", "#000000"), 0x7fd4ff);
  assert.equal(materialColor(claudiaSheet, "amber", "#000000"), 0xffc44d);
});

test("Claudia has no voice and names her house soul file", () => {
  assert.equal(claudiaSheet.voice, null);
  assert.equal(claudiaSheet.persona.soulPath, ".agents/subagents/claudia/SOUL.md");
  assert.equal(claudiaSheet.persona.sourceRepo, "Trollz1004/ANTIGRAVITY");
});

test("the full-detail budget is the brief's 60,000 triangles at 2048 px", () => {
  assert.equal(claudiaSheet.budget.trianglesFull, 60000);
  assert.equal(claudiaSheet.budget.texturePx, 2048);
});
