import type { Connect, Plugin } from "vite";

import { createWindowCards, PREFIX, refusal } from "../../window-cards/src/index.js";

/**
 * Mounts the window cards helper inside this page's own local server, so the
 * feature opens no extra port. The helper refuses every request that does not
 * come from this page on this PC; see services/window-cards/src/guard.js.
 * It starts on first use, so a build or a page that never opens the tab pays nothing.
 */
export function windowCards(): Plugin {
  let ready: ReturnType<typeof createWindowCards> | null = null;
  let startedAt = 0;
  let ended = false;
  // A helper whose Windows program has ended is replaced, but not more than once in a while.
  const RESTART_MS = 5000;

  const start = () => {
    const mine = createWindowCards({
      onBridgeExit: () => {
        if (ready === mine) ended = true;
      },
    });
    startedAt = Date.now();
    ended = false;
    return mine;
  };

  const mount = (middlewares: Connect.Server) => {
    middlewares.use((req, res, next) => {
      if (!req.url?.startsWith(PREFIX)) return next();
      // Checked here too, so a stranger's request cannot even start the helper.
      const why = refusal(req);
      if (why) {
        res.writeHead(403, { "content-type": "application/json" });
        return res.end(JSON.stringify({ error: why }));
      }
      if (ready && ended && Date.now() - startedAt > RESTART_MS) {
        ready.then(({ close }) => close()).catch(() => {});
        ready = null;
      }
      ready ??= start();
      ready
        .then(({ handler }) => handler(req, res, next))
        .catch(() => {
          ready = null;
          res.writeHead(500, { "content-type": "application/json" });
          res.end(JSON.stringify({ error: "helper-trouble", message: "The window helper could not start." }));
        });
    });
  };

  /** Turns the microphone off and ends the helper when the page server stops. */
  const stop = () => {
    const running = ready;
    ready = null;
    running?.then(({ close }) => close()).catch(() => {});
  };

  return {
    name: "window-cards",
    configureServer(server) {
      mount(server.middlewares);
      server.httpServer?.once("close", stop);
    },
    configurePreviewServer(server) {
      mount(server.middlewares);
      server.httpServer?.once("close", stop);
    },
  };
}
