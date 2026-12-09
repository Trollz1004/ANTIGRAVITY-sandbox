/**
 * Toggle words must match the box. A checked box named "off" is the bug this
 * helper exists to prevent: both the checked state and the words come from one
 * call, and the test asserts they agree.
 */
export interface ToggleControl {
  checked: boolean;
  label: "on" | "off";
}

/**
 * The header control is a reduced-motion switch. When motion is on, the box is
 * clear and the words read "off"; when motion is off, the box is ticked and the
 * words read "on".
 */
export function reducedMotionControl(motionOn: boolean): ToggleControl {
  return { checked: !motionOn, label: motionOn ? "off" : "on" };
}

/** A plain motion switch: ticked means motion is on. */
export function motionControl(motionOn: boolean): ToggleControl {
  return { checked: motionOn, label: motionOn ? "on" : "off" };
}
