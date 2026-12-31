import type { IncomingMessage, ServerResponse } from "node:http";

export const PREFIX: string;
/** null when the request may reach the helper, else a short reason. */
export function refusal(req: IncomingMessage): string | null;
export function createWindowCards(options?: { demo?: boolean; onBridgeExit?: () => void }): Promise<{
  core: unknown;
  handler: (req: IncomingMessage, res: ServerResponse, next?: () => void) => Promise<void>;
  close: () => void;
}>;
