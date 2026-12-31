import type { Connect, Plugin } from "vite";

import { createAiNotices } from "../../ai-notices/src/index.js";

/** Mounts the AI notices inside this page's own local server, so no extra port is opened. */
export function aiNotices(): Plugin {
  const mount = (middlewares: Connect.Server) => {
    const handler = createAiNotices();
    middlewares.use((req, res, next) => {
      handler(req, res, next).catch(next);
    });
  };
  return {
    name: "ai-notices",
    configureServer: (server) => mount(server.middlewares),
    configurePreviewServer: (server) => mount(server.middlewares),
  };
}
