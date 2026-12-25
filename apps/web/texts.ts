/**
 * All words live in src/text/vi.json, but the phone's first load has a budget: it gets only the keys that code outside src/host and
 * src/editor can name. The rest comes with the projector (src/text/host.ts). Found by reading the sources, so nobody keeps a list.
 */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Plugin } from "vite";

const SRC = fileURLToPath(new URL("./src", import.meta.url)), VI = join(SRC, "text/vi.json");
const HOST_ONLY = new Set([join(SRC, "host"), join(SRC, "editor")]);

export function split(): { phone: Record<string, string>; host: Record<string, string> } {
  const exact = new Set<string>(), start = new Set<string>();
  const read = (dir: string) => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) { if (!HOST_ONLY.has(p)) read(p); }
      // "a.b" is a key; `a.${x}` and "a." + x reach every key that begins like this
      else if (/\.tsx?$/.test(e.name)) for (const [, k, end] of readFileSync(p, "utf8").matchAll(/["'`]([a-z]\w*\.[\w.]*)(\$\{|["'`])/gi)) (end === "${" || k!.endsWith(".") ? start : exact).add(k!);
    }
  };
  read(SRC);
  const phone: Record<string, string> = {}, host: Record<string, string> = {};
  for (const [k, x] of Object.entries(JSON.parse(readFileSync(VI, "utf8")) as Record<string, string>)) (exact.has(k) || [...start].some((s) => k.startsWith(s)) ? phone : host)[k] = x;
  return { phone, host };
}

export const texts: Plugin = {
  name: "texts",
  resolveId: (id) => (id === "virtual:vi-phone" || id === "virtual:vi-host" ? `\0${id}` : null),
  load(id) {
    if (!id.startsWith("\0virtual:vi-")) return null;
    this.addWatchFile(VI);
    return `export default JSON.parse(${JSON.stringify(JSON.stringify(split()[id.endsWith("phone") ? "phone" : "host"]))})`;
  },
};
