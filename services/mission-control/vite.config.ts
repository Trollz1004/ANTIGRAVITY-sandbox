import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { tlaCheck } from "./vite-plugins/tlaCheck";

export default defineConfig({
  plugins: [vue(), tlaCheck()],
  server: {
    host: "0.0.0.0",
    port: 3001,
    strictPort: true,
    // The Cloud preview proxy presents this VM's hostname as the Host header.
    allowedHosts: process.env.PREVIEW_HOSTNAME ? [process.env.PREVIEW_HOSTNAME, ".agent37.app"] : undefined,
  },
  build: { target: "es2022", sourcemap: false },
});
