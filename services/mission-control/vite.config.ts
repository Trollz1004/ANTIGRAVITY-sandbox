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

// Another device may connect only when the owner set one of these: a preview
// host name, or the token that lets the other PCs report their health.
const lan = allowedHosts.length > 0 || Boolean(process.env.HOUSE_PROBE_TOKEN?.trim());

export default defineConfig({
  plugins: [vue(), tlaCheck(), characterSheetGate(), decisionGateway(), windowCards(), aiNotices()],
  server: {
    host: lan ? "0.0.0.0" : "127.0.0.1",
    port: 3000,
    strictPort: true,
    // Empty still allows localhost and plain addresses, never a stranger's name.
    allowedHosts,
    // The dev server hands out files by path. Vite's own list, plus the saved decision record.
    fs: { deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.mission-control-audit/**"] },
  },
  build: { target: "es2022", sourcemap: false },
});
