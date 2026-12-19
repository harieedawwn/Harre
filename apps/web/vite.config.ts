import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";

const api = { target: "http://127.0.0.1:8787", ws: true };
export default defineConfig({
  plugins: [react()],
  build: {
    manifest: true,
    target: "es2020",
    rollupOptions: { input: { index: resolve(__dirname, "index.html"), host: resolve(__dirname, "host.html") } },
  },
  server: { proxy: { "/api": api, "/ws": api } },
});
