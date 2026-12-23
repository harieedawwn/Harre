#!/usr/bin/env node
/** No-flicker test (art-kit.md): the world frozen, the camera drifting 1 mm per frame for 20 frames; pixels that change by more than 24/255 must stay under 0.05 %.
 * Frames are drawn at 3 × 3 pixels per pixel with 4 × MSAA and averaged, so an edge that really moves (0.06 px per mm in the
 * wide shot) counts by how far it moved and not by the 25 % steps of plain MSAA. What is left is z-fighting, shadow crawl and popping.
 * Close views see the same millimetre three times larger, so they drift 0.3 mm. The last run holds a planted z-fight and must fail. */
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { open } from "./page.mjs";

const N = 20;
const dir = mkdtempSync(join(tmpdir(), "flicker-"));
const views = [
  ["yard-wide", "view=wide&map=yard&n=45", 1], ["home-wide", "view=wide&map=home&n=45", 1],
  ["yard-close", "view=at&map=yard&n=45&at=0,0.6,0.5&d=7&el=26", 0.3], ["home-close", "view=at&map=home&n=45&at=1,0.6,-0.5&d=7&el=26", 0.3],
  ["planted z-fight", "view=wide&map=yard&zfight", 1, true],
];
let bad = 0;
await Promise.all([[views[0], views[3]], [views[1], views[2]], [views[4]]].map(async (vs) => {
  const p = await open({ width: 960, height: 540, log: false, scale: 3 });
  try {
    for (const [name, q, mm, broken] of vs) {
      if (process.argv[2] && !name.includes(process.argv[2])) continue;
      await p.go(`${q}&ss`);
      const files = [];
      for (let i = 0; i < N; i++) {
        files.push(join(dir, `${name}-${i}.png`));
        await p.page.screenshot({ path: files[i] });
        await p.page.evaluate((k) => window.nudge(k), mm);
      }
      const r = JSON.parse(execFileSync("python3", ["-c", `
import sys, json
from PIL import Image, ImageChops
f = [Image.open(x).convert("RGB").reduce(3) for x in sys.argv[1:]]
w = 0; t = 0
for a, b in zip(f, f[1:]):
    d = ImageChops.difference(a, b); m = ImageChops.lighter(ImageChops.lighter(*d.split()[:2]), d.split()[2])
    n = sum(m.histogram()[25:]); w = max(w, n); t += n
print(json.dumps([100 * w / (f[0].width * f[0].height), 100 * t / (len(f) - 1) / (f[0].width * f[0].height), f[0].tobytes() == f[-1].tobytes()]))
`, ...files]).toString());
      const ok = r[0] < 0.05 !== !!broken && !r[2];
      if (!ok) bad++;
      console.log(`${ok ? "ok  " : "FAIL"} ${name}: worst frame ${r[0].toFixed(4)} %, mean ${r[1].toFixed(4)} %${r[2] ? " (the camera did not move)" : ""}${broken ? " (must be over the limit)" : ""}`);
    }
  } finally {
    await p.close();
  }
}));
process.exit(bad ? 1 : 0);
