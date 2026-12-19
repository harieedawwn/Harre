// Gzip budgets (docs/spec/architecture.md): phone JS ≤ 90 KB, phone CSS ≤ 25 KB, host JS ≤ 250 KB (initial, static imports only).
import { readFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const mf = JSON.parse(readFileSync(join(dist, ".vite", "manifest.json"), "utf8"));
const gz = (f) => gzipSync(readFileSync(join(dist, f))).length;

function initial(entry) {
  const seen = new Set(), js = new Set(), css = new Set();
  (function walk(k) {
    if (seen.has(k)) return;
    seen.add(k);
    const c = mf[k];
    js.add(c.file);
    (c.css ?? []).forEach((f) => css.add(f));
    (c.imports ?? []).forEach(walk);
  })(entry);
  return { js: [...js].reduce((a, f) => a + gz(f), 0), css: [...css].reduce((a, f) => a + gz(f), 0) };
}
const entries = [["index.html", "phone", 90, 25], ["host.html", "host", 250, 60]];
let bad = false;
for (const [k, name, jsMax, cssMax] of entries) {
  const r = initial(k);
  const ok = r.js <= jsMax * 1024 && r.css <= cssMax * 1024;
  if (!ok) bad = true;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: js ${(r.js / 1024).toFixed(1)} KB / ${jsMax}, css ${(r.css / 1024).toFixed(1)} KB / ${cssMax}`);
}
process.exit(bad ? 1 : 0);
