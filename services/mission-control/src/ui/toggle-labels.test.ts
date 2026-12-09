import { test } from "node:test";
import assert from "node:assert/strict";

import { motionControl, reducedMotionControl } from "./toggle-labels.ts";

test("the reduced-motion box and its words always agree", () => {
  for (const motionOn of [true, false]) {
    const control = reducedMotionControl(motionOn);
    assert.equal(control.label, control.checked ? "on" : "off", `motionOn=${motionOn}`);
  }
});

test("the reduced-motion switch is ticked only while motion is off", () => {
  assert.deepEqual(reducedMotionControl(true), { checked: false, label: "off" });
  assert.deepEqual(reducedMotionControl(false), { checked: true, label: "on" });
});

test("the plain motion box is ticked only while motion is on", () => {
  for (const motionOn of [true, false]) {
    const control = motionControl(motionOn);
    assert.equal(control.checked, motionOn);
    assert.equal(control.label, control.checked ? "on" : "off");
  }
});
