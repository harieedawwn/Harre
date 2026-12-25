#!/usr/bin/env node
/** Pictures of a cutscene at given seconds, for one contact sheet.   node tools/3d/cine/shots.mjs <folder> <as[:person[:color[:4]]]> <seconds,…> [WxH] */
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { browse } from "../page.mjs";
import { openCine } from "../cine-cases.mjs";

const [dir, who, at, wh = "960x540"] = process.argv.slice(2), [as, p = 0, color, four] = who.split(":");
mkdirSync(dir, { recursive: true });
let size = wh.split("x").map(Number);
if (four) size = [Math.round((size[1] * 4) / 3), size[1]];
const b = await browse(), o = await openCine(b, { as, p, color: color || undefined, size, four: !!four });
for (const t of at.split(",").map(Number)) {
  await o.page.evaluate((x) => window.liveAt(x), t);
  await o.page.screenshot({ path: join(dir, `${as}-${p}${four ? "-43" : ""}-${t.toFixed(2).padStart(5, "0")}.png`) });
}
await b.close();
