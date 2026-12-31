/**
 * A question that takes another one's place puts Yes in the same spot, so a fast
 * double press could answer both. This gate ignores presses for a moment after a
 * new question is shown. Kept apart from the screen so it can be tested with a clock.
 */
export const ASK_SETTLE_MS = 700;

export function settleGate(now = Date.now, wait = ASK_SETTLE_MS) {
  let shownAt = -Infinity;
  let shownId = null;
  return {
    /** Call when a question appears. The same question arriving again changes nothing. */
    shown(id) {
      if (id === shownId) return;
      shownId = id;
      shownAt = now();
    },
    /** True when a press may answer this question. */
    ready(id) {
      return id != null && id === shownId && now() - shownAt >= wait;
    },
  };
}
