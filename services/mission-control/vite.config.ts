import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { tlaCheck } from "./vite-plugins/tlaCheck";
import { characterSheetGate } from "./vite-plugins/characterSheetGate";
import { decisionGateway } from "./vite-plugins/decisionGateway";
import { windowCards } from "./vite-plugins/windowCards";
import { aiNotices } from "./vite-plugins/aiNotices";

// Comma-separated exact hostnames this VM is served on (Cloud preview proxy).
// Wildcards are deliberately not used; set PREVIEW_HOSTNAME when starting the server.
const allowedHosts = (process.env.PREVIEW_HOSTNAME ?? "")
  .split(",")
  .map((host) => host.trim())
  .filter(Boolean);

export default defineConfig({
  plugins: [vue(), tlaCheck(), characterSheetGate(), decisionGateway(), windowCards(), aiNotices()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    // Empty still allows localhost and plain addresses, never a stranger's name.
    allowedHosts,
  },
  build: { target: "es2022", sourcemap: false },
});
