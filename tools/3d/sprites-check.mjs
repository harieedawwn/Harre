#!/usr/bin/env node
/** node tools/3d/sprites-check.mjs [sheet.png]: the flat picture of 12 random codes against the 3D avatar in the same pose.
 * Fails when the mean colour of an avatar is more than ΔE 6 off anywhere it matters or more than 1.5 % of the pixels show another part. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open } from "./page.mjs";
const N = 12, tmp = mkdtempSync(join(tmpdir(), "spc-"));
const p = await open({ width: 400, height: 300, log: false });
await p.page.goto("http://127.0.0.1:5199/src/three/dev/sprites.html");
await p.page.waitForFunction("window.ready", null, { timeout: 60000 });
const ms = [];
for (let i = 0; i < N; i++) {
  const code = await p.page.evaluate((i) => window.codeFor(`check${i}`), i);
  for (const k of ["whole", "flat"]) {
    const t = Date.now();
    const u = await p.page.evaluate(([k, c]) => window[k](c), [k, code]);
    if (k === "flat") ms.push(Date.now() - t);
    writeFileSync(join(tmp, `${String(i).padStart(2, "0")}-${code}-${k}.png`), Buffer.from(u.split(",")[1], "base64"));
  }
}
await p.close();
console.log(`flat picture: ${Math.round(ms.reduce((a, b) => a + b) / N)} ms on average`);
try {
  execFileSync("python3", ["-c", `
import sys, glob, os
from PIL import Image, ImageCms, ImageFilter
import numpy as np
d, out = sys.argv[1], sys.argv[2]
lab = ImageCms.buildTransform(ImageCms.createProfile("sRGB"), ImageCms.createProfile("LAB"), "RGB", "LAB")
def L(im): 
    a = np.asarray(ImageCms.applyTransform(im.convert("RGB"), lab)).astype(float)
    b = a[..., 1:].copy(); b[b > 127] -= 256
    return np.dstack([a[..., 0] * 100 / 255, b])
bad = 0; sheet = Image.new("RGB", (6 * 2 * 125 + 12, 2 * 250), (70, 74, 84))
for i, w in enumerate(sorted(glob.glob(d + "/*-whole.png"))):
    A = Image.open(w); B = Image.open(w.replace("whole", "flat"))
    a, b = np.asarray(A)[..., 3], np.asarray(B)[..., 3]
    solid = (a > 250) & (b > 250)
    soft = lambda im: im.filter(ImageFilter.GaussianBlur(1.2)); e = np.sqrt(((L(soft(A)) - L(soft(B))) ** 2).sum(-1))
    # parts: blocks of 60 px, compared by their mean colour
    la, lb = L(A), L(B); worst = 0; where = None
    for y in range(0, 720, 60):
        for x in range(0, 480, 60):
            m = solid[y:y+60, x:x+60]
            if m.sum() > 1500:
                v = np.linalg.norm(la[y:y+60, x:x+60][m].mean(0) - lb[y:y+60, x:x+60][m].mean(0))
                if v > worst: worst, where = v, (x, y)
    other = 100 * (e[solid] > 20).mean(); out_line = 100 * ((a > 128) != (b > 128)).sum() / (a > 128).sum()
    ok = worst <= 6 and other <= 1.5 and out_line < 1; bad += not ok
    print("ok  " if ok else "FAIL", os.path.basename(w)[:11], f"mean dE {e[solid].mean():.2f}, worst block {worst:.2f}, other part {other:.2f} %, outline {out_line:.2f} %", where)
    for k, im in enumerate((A, B)):
        t = im.crop((60, 0, 420, 720)).resize((125, 250)); sheet.paste(t, (i % 6 * 252 + k * 125, i // 6 * 250), t)
if out: sheet.save(out)
sys.exit(1 if bad else 0)
`, tmp, process.argv[2] ?? ""], { stdio: "inherit" });
} catch { process.exitCode = 1; }
rmSync(tmp, { recursive: true });
process.exit(process.exitCode ?? 0);
