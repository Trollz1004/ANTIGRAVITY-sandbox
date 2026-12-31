import type { Connect } from "vite";

import { refusal } from "../../window-cards/src/index.js";

/**
 * Lets only this page, on this PC, use the routes under a path. Same guard as
 * the window cards. Call it before the routes are added.
 */
export function thisPcOnly(middlewares: Connect.Server, path: string): void {
  middlewares.use(path, (req, res, next) => {
    const why = refusal(req);
    if (!why) return next();
    res.writeHead(403, { "content-type": "application/json", "cache-control": "no-store" });
    res.end(JSON.stringify({ error: "This only works on the PC itself, from its own page.", why }));
  });
}
