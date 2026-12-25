import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { texts } from "./texts";
import vi from "./src/text/vi.json" with { type: "json" };

/** Link previews need an absolute image address. */
const site = process.env.SITE_URL ?? "https://harre.mi-makase24.workers.dev";
/** `%t:key%` in the HTML files comes from vi.json, `%site%` is the live address. */
const htmlText = { name: "html-text", transformIndexHtml: (h: string) => h.replace(/%t:([\w.]+)%/g, (_, k: string) => (vi as Record<string, string>)[k] ?? k).replaceAll("%site%", site) };

const api = { target: "http://127.0.0.1:8787", ws: true };
export default defineConfig({
  plugins: [react(), texts, htmlText],
  build: {
    manifest: true,
    target: "es2020",
    rollupOptions: { input: { index: resolve(__dirname, "index.html"), host: resolve(__dirname, "host.html"), cine: resolve(__dirname, "cine.html"), thu: resolve(__dirname, "thu.html") } },
  },
  server: { proxy: { "/api": api, "/ws": api } },
});
