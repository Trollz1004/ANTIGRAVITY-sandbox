import type { IncomingMessage, ServerResponse } from "node:http";

export const PREFIX: string;
export function createWindowCards(options?: { demo?: boolean }): Promise<{
  core: unknown;
  handler: (req: IncomingMessage, res: ServerResponse, next?: () => void) => Promise<void>;
  close: () => void;
}>;
