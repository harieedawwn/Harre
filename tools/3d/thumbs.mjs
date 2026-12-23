#!/usr/bin/env node
/** Pictures of the real places for phones, the 2D fallback and the map choice: <id>-spots.webp (4 × 3 cells) and <id>-cover.webp. */
import { execFileSync } from "node:child_process";
import { mkdtempSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.mjs";
import { open } from "./page.mjs";

const dir = mkdtempSync(join(tmpdir(), "thumbs-"));
const out = join(ROOT, "apps/web/public/3d/map");
await Promise.all(["yard", "home"].map(async (id) => {
  const p = await open({ width: 480, height: 360, log: false });
  try {
    await p.go(`view=spots&map=${id}`);
    for (let i = 0; i < 12; i++) {
      await p.page.evaluate((k) => window.spot(k), i);
      await p.page.screenshot({ path: join(dir, `${id}-${String(i).padStart(2, "0")}.png`) });
    }
    await p.page.setViewportSize({ width: 640, height: 360 });
    await p.page.evaluate(() => window.spot(-1));
    await p.page.waitForTimeout(200);
    await p.page.evaluate(() => window.spot(-1));
    await p.page.screenshot({ path: join(dir, `${id}-cover.png`) });
  } finally {
    await p.close();
  }
  execFileSync("python3", ["-c", `
import sys
from PIL import Image
d, id, out = sys.argv[1:]
W, H = 260, 195
s = Image.new("RGB", (W * 4, H * 3))
for i in range(12):
    s.paste(Image.open(f"{d}/{id}-{i:02d}.png").convert("RGB").resize((W, H), Image.LANCZOS), (i % 4 * W, i // 4 * H))
s.save(f"{out}/{id}-spots.webp", quality=80, method=6)
Image.open(f"{d}/{id}-cover.png").convert("RGB").resize((400, 225), Image.LANCZOS).save(f"{out}/{id}-cover.webp", quality=80, method=6)
`, dir, id, out]);
  console.log(id, ["spots", "cover"].map((k) => `${k} ${(statSync(join(out, `${id}-${k}.webp`)).size / 1024).toFixed(0)} KB`).join(", "));
}));
