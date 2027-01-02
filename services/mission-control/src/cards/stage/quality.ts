import { reactive } from "vue";

export type ShadowLevel = "high" | "low" | "off";

/**
 * Degrade ladder, in the order the ticket asks for:
 * refresh shadows less -> lower Claudia pixel ratio -> lower World pixel ratio -> offer the red-haired look.
 */
export const quality = reactive({
  shadows: "high" as ShadowLevel,
  claudiaDpr: 1.5,
  worldDpr: 1.5,
  offerLighter: false,
  step: 0,
});

const history: Record<string, number[]> = {};

/** True when the page should lower its cost. Call with fresh frame-rate samples. */
export function reportFps(source: "world" | "claudia", fps: number): boolean {
  if (!Number.isFinite(fps) || fps <= 0) return false;
  const list = (history[source] ??= []);
  list.push(fps);
  if (list.length > 2) list.shift();
  if (list.length < 2) return false;
  if ((list[0] + list[1]) / 2 >= 46) return false;
  return stepDown();
}

function stepDown(): boolean {
  for (const key of Object.keys(history)) history[key].length = 0;
  switch (quality.step) {
    case 0:
      quality.shadows = "low";
      break;
    case 1:
      quality.claudiaDpr = 1.0;
      break;
    case 2:
      quality.worldDpr = 1.0;
      break;
    case 3:
      quality.shadows = "off";
      break;
    case 4:
      quality.claudiaDpr = 0.8;
      break;
    case 5:
      quality.worldDpr = 0.8;
      break;
    default:
      if (!quality.offerLighter) {
        quality.offerLighter = true;
        quality.step += 1;
        return true;
      }
      return false;
  }
  quality.step += 1;
  return true;
}

export function resetQuality(): void {
  quality.shadows = "high";
  quality.claudiaDpr = 1.5;
  quality.worldDpr = 1.5;
  quality.offerLighter = false;
  quality.step = 0;
  for (const key of Object.keys(history)) history[key].length = 0;
}
