#!/usr/bin/env node
/** node tools/3d/boost-cards.mjs: the ×N card's pictures from src/three/dev/boost-card.ts → public/3d/cut/xN.webp, xN-b.webp (players, 600 px) and xN-l.webp, xN-bl.webp (projector, 1000 px). */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "./lib.mjs";
import { open } from "./page.mjs";

const OUT = join(ROOT, "apps/web/public/3d/cut"), tmp = mkdtempSync(join(tmpdir(), "cards-"));
const p = await open({ width: 1400, height: 1400 });
await p.page.goto("http://127.0.0.1:5199/src/three/dev/boost-cards.html");
for (const n of [2, 3, 4]) for (const [ry, tag] of [[0, ""], [Math.PI, "-b"]]) {
  const f = join(tmp, `${n}${tag}.png`);
  const url = await p.page.evaluate(async ([n, ry]) => {
    const { createCard } = await import("/src/three/dev/boost-card.ts");
    const c = document.createElement("canvas");
    c.style.cssText = "width:1400px;height:1400px;display:block";
    document.body.replaceChildren(c);
    const k = await createCard(c, n);
    k.render({ x: 0, y: 0, z: 0, rx: 0, ry, rz: 0 });
    const u = c.toDataURL();
    k.dispose();
    return u;
  }, [n, ry]);
  writeFileSync(f, Buffer.from(url.split(",")[1], "base64"));
  execFileSync("python3", ["-c", `import sys
from PIL import Image
i=Image.open(sys.argv[1]);i=i.crop(i.getchannel('A').point(lambda v:255*(v>40)).getbbox())
for w,o,q in ((600,sys.argv[2],70),(1000,sys.argv[3],80)):
    j=i.copy();j.thumbnail((w,w),Image.LANCZOS);j.save(o,quality=q,alpha_quality=85,method=6);print(o.split('/')[-1],j.size)`, f, join(OUT, `x${n}${tag}.webp`), join(OUT, `x${n}${tag || "-"}l.webp`)]);
}
await p.close?.();
process.exit(0);
