// Gzip budgets (docs/spec/architecture.md): phone JS ≤ 90 KB, phone CSS ≤ 25 KB, host JS ≤ 250 KB (initial, static imports only).
// 3D: lazy code ≤ 260 KB gzip, files under /3d ≤ 10 MB in all, one map ≤ 3 MB, one cutscene ≤ 250 KB.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
const mf = JSON.parse(readFileSync(join(dist, ".vite", "manifest.json"), "utf8"));
const gz = (f) => gzipSync(readFileSync(join(dist, f))).length;

/** what a page starts with: the chunks of its script tags (host.html has several, because the wide "/" opens the same code) */
const start = (page) => {
  const srcs = new Set([...readFileSync(join(dist, page), "utf8").matchAll(/<script type="module"[^>]*src="\/([^"]+)"/g)].map((m) => m[1]));
  const keys = Object.keys(mf).filter((k) => srcs.has(mf[k].file));
  if (!keys.length) throw new Error(`size: no scripts found for ${page}`);
  return keys;
};
function initial(entries) {
  const seen = new Set(), js = new Set(), css = new Set();
  const walk = (k) => {
    if (seen.has(k)) return;
    seen.add(k);
    const c = mf[k];
    js.add(c.file);
    (c.css ?? []).forEach((f) => css.add(f));
    (c.imports ?? []).forEach(walk);
  };
  entries.forEach(walk);
  return { js: [...js].reduce((a, f) => a + gz(f), 0), css: [...css].reduce((a, f) => a + gz(f), 0) };
}
const entries = [["index.html", "phone", 90, 25], ["host.html", "host", 250, 60]];
let bad = false;
for (const [k, name, jsMax, cssMax] of entries) {
  const r = initial(start(k));
  const ok = r.js <= jsMax * 1024 && r.css <= cssMax * 1024;
  if (!ok) bad = true;
  console.log(`${ok ? "ok  " : "FAIL"} ${name}: js ${(r.js / 1024).toFixed(1)} KB / ${jsMax}, css ${(r.css / 1024).toFixed(1)} KB / ${cssMax}`);
}
const line = (ok, text) => (console.log(`${ok ? "ok  " : "FAIL"} ${text}`), ok || (bad = true));
// everything the 3D scene adds on top of the host page
const seen = new Set();
const walk = (k, into) => mf[k] && !into.has(k) && (into.add(k), (mf[k].imports ?? []).forEach((i) => walk(i, into)));
start("host.html").forEach((k) => walk(k, seen));
const world = new Set();
walk("src/host/picker/world.ts", world);
const js3d = [...world].filter((k) => !seen.has(k)).reduce((a, k) => a + gz(mf[k].file), 0) / 1024;
line(js3d > 0 && js3d <= 260, `3D code: ${js3d.toFixed(1)} KB / 260`);
const files = readdirSync(join(dist, "3d"), { recursive: true }).map((f) => join(dist, "3d", String(f))).filter((f) => statSync(f).isFile());
const mb = (f) => statSync(f).size / 1048576;
line(files.reduce((a, f) => a + mb(f), 0) <= 10, `3D files: ${files.reduce((a, f) => a + mb(f), 0).toFixed(2)} MB / 10`);
for (const f of files.filter((f) => /[\\/]map[\\/].*\.glb$/.test(f))) line(mb(f) <= 3, `  ${f.slice(dist.length + 1)}: ${mb(f).toFixed(2)} MB / 3`);
for (const f of files.filter((f) => /[\\/]cine[\\/]/.test(f))) line(statSync(f).size <= 250 * 1024, `  ${f.slice(dist.length + 1)}: ${(statSync(f).size / 1024).toFixed(0)} KB / 250`);
process.exit(bad ? 1 : 0);
