#!/usr/bin/env node
/** node tools/3d/sprites.mjs: every avatar part as a flat picture with depth and tint masks (public/3d/sprite), rendered from avatar.glb
 * with the projector's own material and light, plus one sheet of buttons per wardrobe tab. Rerun after avatar.glb or look.ts changes;
 * `node tools/3d/sprites-check.mjs` compares the result with the 3D avatars. */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.mjs";
import { open } from "./page.mjs";

const OUT = join(ROOT, "apps/web/public/3d/sprite");
rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
const tmp = mkdtempSync(join(tmpdir(), "sprites-"));
const two = (n) => String(n).padStart(2, "0");
const p = await open({ width: 400, height: 300 });
const { page } = p;
await page.goto("http://127.0.0.1:5199/src/three/dev/sprites.html");
await page.waitForFunction("window.ready", null, { timeout: 60000 });
const png = (name, url) => writeFileSync(join(tmp, `${name}.png`), Buffer.from(url.split(",")[1], "base64"));

const parts = { ...Object.fromEntries([0, 1].map((b) => [`body_${b}`, [`body_${b}`]])) };
// two faces a body: the calm smile and the one after a right answer
for (const b of [0, 1]) for (const [n, eyes, brows, mouth] of [["smile", "open", "up", "smile"], ["laugh", "happy", "up", "laugh"]]) parts[`mood_${n}_${b}`] = [b ? `eyes_${eyes}_f` : `eyes_${eyes}`, `brows_${brows}`, `mouth_${mouth}`];
for (let i = 0; i < 20; i++) { for (let h = 0; h < 20; h++) parts[`hair_${two(i)}${h ? `-${two(h)}` : ""}`] = [i, h]; }
for (const [slot, n] of [["outfit", 36], ["hat", 20], ["face", 10], ["back", 12]]) for (let i = slot === "outfit" ? 0 : 1; i < n; i++) parts[`${slot}_${two(i)}`] = [`${slot}_${two(i)}`];

const meta = {}, same = {};
for (const [name, list] of Object.entries(parts)) {
  if (typeof list[0] === "number" && list[1]) {
    const h = await page.evaluate((l) => window.twin(...l), list);
    if (h >= 0) { same[name] = `hair_${two(list[0])}${h ? `-${two(h)}` : ""}`; continue; }
  }
  const x = await page.evaluate((l) => window.part(l), list);
  if (!x) { console.log("nothing to see:", name); continue; }
  png(name, x.url);
  meta[name] = x.m;
}
// the buttons: on a plain figure, so a hat is seen worn
const SIZE = 104;

const at = { body: 0, hair: 2, outfit: 4, hat: 5, face: 6, back: 7 };
const n = { body: 2, hair: 20, outfit: 36, hat: 20, face: 10, back: 12 };
for (const slot of Object.keys(n)) for (let i = 0; i < n[slot]; i++) {
  const c = [..."01000000"];
  c[at[slot]] = i.toString(36);
  if (slot === "hair") c[0] = i >= 10 ? "1" : "0";
  if (slot === "body") c[2] = i ? "a" : "0";
  png(`t-${slot}-${two(i)}`, await page.evaluate(([s, code, z]) => window.thumb(s, code, z), [slot, c.join(""), SIZE]));
}
const info = await page.evaluate(() => window.info);
await p.close();
execFileSync("python3", ["-c", `
import sys, glob, os
from PIL import Image
tmp, out = sys.argv[1:3]
for f in sorted(glob.glob(tmp + "/*.png")):
    n = os.path.basename(f)[:-4]
    if n.startswith("t-"): continue
    Image.open(f).save(f"{out}/{n}.webp", quality=95 if n.startswith("back") else 85 if n.startswith("outfit") else 58 if "-" in n else 80, method=6, alpha_quality=80)
for slot in "body hair outfit hat face back".split():
    fs = sorted(glob.glob(f"{tmp}/t-{slot}-*.png"))
    ims = [Image.open(f) for f in fs]; s = ims[0].width
    sheet = Image.new("RGBA", (s * 6, s * -(-len(ims) // 6)))
    for i, im in enumerate(ims): sheet.paste(im, (i % 6 * s, i // 6 * s))
    sheet.save(f"{out}/tab-{slot}.webp", quality=72, method=6, alpha_quality=70)
`, tmp, OUT], { stdio: "inherit" });
// places of the parts, small enough to live in the bundle
const lines = [...Object.entries(meta).map(([k, m]) => `${k}:${m.join()}`), ...Object.entries(same).map(([k, m]) => `${k}:${m}`)].join(";");
writeFileSync(join(ROOT, "apps/web/src/ui/look-data.ts"), `/** Made by tools/3d/sprites.mjs: x, y, width, height, skin and hair mask (0 none, 1 all, 2 panel), nearest and farthest depth in mm of each part. hair_XX-HH = hairstyle XX as it sits under hat HH; a name instead of numbers = the same picture. */
export const VIEW = ${JSON.stringify(info)};
export const PARTS = "${lines}";
`);
rmSync(tmp, { recursive: true });
const size = (re) => readdirSync(OUT).filter((f) => re.test(f)).map((f) => statSync(join(OUT, f)).size);
const sum = (a) => a.reduce((x, y) => x + y, 0);
console.log(`${Object.keys(meta).length} parts (${Object.keys(same).length} shared) ${(sum(size(/^(?!tab)/)) / 1024).toFixed(0)} KB, largest ${(Math.max(...size(/^(?!tab)/)) / 1024).toFixed(1)} KB, tabs ${readdirSync(OUT).filter((f) => f.startsWith("tab")).map((f) => `${f} ${(statSync(join(OUT, f)).size / 1024).toFixed(0)}`).join(", ")}`);
process.exit(0);
