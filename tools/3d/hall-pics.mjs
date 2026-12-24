#!/usr/bin/env node
/** Pictures made from the hall itself: hall-map.webp (phones and flat screens; grey, the page paints it) and emotes.webp (12 figures in a row). */
import { execFileSync } from "node:child_process";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.mjs";
import { open } from "./page.mjs";
const { PICTURE } = await import("../../packages/core/src/modes/hall/map.ts");

const dir = mkdtempSync(join(tmpdir(), "hall-")), out = join(ROOT, "apps/web/public/3d/map");
const W = 1200, H = Math.round((W * PICTURE.h) / PICTURE.w);
const shoot = async (width, height, query, file) => {
  const p = await open({ width, height, log: true });
  try { await p.go(query); await p.page.screenshot({ path: join(dir, file), omitBackground: true }); } finally { await p.close(); }
};
await Promise.all([shoot(W, H, "view=hall&what=map", "map.png"), shoot(144 * 12, 164, "view=hall&what=emotes&at=.3,.25,.12,.3,.55,.3,.45,.3", "emotes.png")]);
execFileSync("python3", ["-c", `
import sys
from PIL import Image
d, o = sys.argv[1:]
Image.open(d + "/map.png").convert("RGB").save(o + "/hall-map.webp", quality=72, method=6)
Image.open(d + "/emotes.png").convert("RGBA").save(o + "/emotes.webp", quality=76, method=6, alpha_quality=80)
`, dir, out]);
for (const n of ["hall-map", "emotes"]) console.log(n, (statSync(join(out, `${n}.webp`)).size / 1024).toFixed(0), "KB", n === "hall-map" ? `${W}×${H}` : "");
