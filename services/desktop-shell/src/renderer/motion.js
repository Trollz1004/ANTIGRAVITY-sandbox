// The figure's small motions as plain numbers, shared by the page and the tests.

const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

const LOOK_DEPTH = 700;
const MAX_YAW = 0.7;
const MAX_PITCH = 0.4;

/** How far the head turns for a mouse that is dx, dy pixels from the face. */
export function lookAngles(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return { yaw: 0, pitch: 0 };
  return {
    yaw: clamp(Math.atan2(dx, LOOK_DEPTH), -MAX_YAW, MAX_YAW),
    pitch: clamp(Math.atan2(dy, LOOK_DEPTH), -MAX_PITCH, MAX_PITCH),
  };
}

export const nextBlinkDelay = (random) => 2200 + random * 4000;

const BLINK_HALF = 80;
export const BLINK_MS = BLINK_HALF * 2;
/** 0 is open, 1 is shut. */
export function blinkAmount(sinceStart) {
  if (!(sinceStart > 0) || sinceStart >= BLINK_MS) return 0;
  return sinceStart <= BLINK_HALF ? sinceStart / BLINK_HALF : (BLINK_MS - sinceStart) / BLINK_HALF;
}
