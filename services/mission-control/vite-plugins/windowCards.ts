import type { Connect, Plugin } from "vite";

import { createWindowCards, PREFIX } from "../../window-cards/src/index.js";

/**
 * Mounts the window cards helper inside this page's own local server, so the
 * feature opens no extra port. The helper refuses every request that does not
 * come from this page on this PC; see services/window-cards/src/guard.js.
 * It starts on first use, so a build or a page that never opens the tab pays nothing.
 */
export function windowCards(): Plugin {
  let ready: ReturnType<typeof createWindowCards> | null = null;

  const mount = (middlewares: Connect.Server) => {
    middlewares.use((req, res, next) => {
      if (!req.url?.startsWith(PREFIX)) return next();
      ready ??= createWindowCards();
      ready
        .then(({ handler }) => handler(req, res, next))
        .catch((error: Error) => {
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "helper-trouble", message: error.message }));
        });
    });
  };

  return {
    name: "window-cards",
    configureServer(server) {
      mount(server.middlewares);
    },
    configurePreviewServer(server) {
      mount(server.middlewares);
    },
  };
}
