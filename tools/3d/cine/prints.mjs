#!/usr/bin/env node
/** The prints of a film as the table gets them.   node tools/3d/cine/prints.mjs <folder> <scene[:as[:person]]> … [--size WxH] */
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { browse } from "../page.mjs";
import { openCine } from "../cine-cases.mjs";

const args = process.argv.slice(2), i = args.indexOf("--size"), size = (i < 0 ? "1400x800" : args.splice(i, 2)[1]).split("x").map(Number), [dir, ...cases] = args;
mkdirSync(dir, { recursive: true });
const b = await browse();
for (const x of cases) {
  const [scene, as = "shy", p = 0] = x.split(":"), o = await openCine(b, { scene, as, p, size });
  const urls = await o.page.evaluate(async () => (await window.live.scene.prints({ breathe: async () => {} })).map((q) => q.img.toDataURL("image/jpeg", 0.8)));
  urls.forEach((u, k) => writeFileSync(join(dir, `${x.replaceAll(":", "-")}-${k + 1}.jpg`), Buffer.from(u.split(",")[1], "base64")));
  await o.close();
}
await b.close();
