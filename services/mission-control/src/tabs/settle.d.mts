export const ASK_SETTLE_MS: number;
export function settleGate(
  now?: () => number,
  wait?: number,
): { shown(id: string | null | undefined): void; ready(id: string | null | undefined): boolean };
