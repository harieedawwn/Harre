#!/usr/bin/env node
/** node tools/3d/covers.mjs [mode…]: the picture of every mode (src/three/dev/covers.ts) → public/3d/cut/mode-<id>.webp, upright for the chooser, wide for the class tools. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.mjs";
import { open } from "./page.mjs";
const OUT = join(ROOT, "apps/web/public/3d/cut"), tmp = mkdtempSync(join(tmpdir(), "covers-")), MAX = 60;
const only = process.argv.slice(2), p = await open({ width: 300, height: 300 });
await p.page.goto("http://127.0.0.1:5199/src/three/dev/covers.html");
await p.page.waitForFunction("window.ready", null, { timeout: 60000 });
let sum = 0;
for (const [id, w, h] of [...["classic", "team", "tug", "race", "cup", "tea"].map((m) => [m, 400, 840]), ...["hall", "picker", "poll", "wall", "split"].map((m) => [m, 560, 350])]) {
  if (only.length && !only.includes(id)) continue;
  const png = join(tmp, `${id}.png`), out = join(OUT, `mode-${id}.webp`);
  const { url, heads } = await p.page.evaluate((a) => window.cover(...a), [id, w, h]);
  writeFileSync(png, Buffer.from(url.split(",")[1], "base64"));
  execFileSync(process.env.PYTHON ?? (process.platform === "win32" ? "python" : "python3"), ["-c", "import sys;from PIL import Image;Image.open(sys.argv[1]).save(sys.argv[2],quality=68,alpha_quality=70,method=6)", png, out]);
  const kb = statSync(out).size / 1024;
  sum += kb;
  // heads: inside the picture (a quarter may be cut), not more than half behind another, above the name of an upright one
  const bad = heads.flatMap((a, i) => [a.x - a.rx / 2 < 0 || a.x + a.rx / 2 > 100 || a.y - a.ry / 2 < 0 ? `head ${i} cut` : "", h > w && a.y + a.ry > 78 ? `head ${i} under the name` : "", heads.some((b) => b.d < a.d && Math.hypot((a.x - b.x) / a.rx, (a.y - b.y) / a.ry) < 1) ? `head ${i} hidden` : ""]).filter(Boolean);
  if (kb > MAX || bad.length) process.exitCode = 1;
  console.log(`${kb > MAX || bad.length ? "FAIL" : "ok  "} ${id} ${kb.toFixed(1)} KB ${bad.join(", ")} [${heads.map((a) => `${a.x},${a.y} r${a.rx}/${a.ry}`).join(" ")}]`);
}
console.log(`${sum.toFixed(0)} KB in all`);
rmSync(tmp, { recursive: true });
await p.close();
process.exit(process.exitCode ?? 0);
