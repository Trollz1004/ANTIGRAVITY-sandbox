import type { IncomingMessage, ServerResponse } from "node:http";

export const PREFIX: string;
export function realRoot(env?: Record<string, string | undefined>, platform?: string): string | null;
export function createAiNotices(options?: { root?: string | null }): (
  req: IncomingMessage,
  res: ServerResponse,
  next?: () => void,
) => Promise<void>;
