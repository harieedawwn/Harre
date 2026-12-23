#!/usr/bin/env node
/** node tools/3d/shot.mjs <width>x<height> out.png "view=avatars&cols=6" [out2.png "query" …]: pictures of the 3D dev page. */
import { open } from "./page.mjs";
const [size, ...jobs] = process.argv.slice(2);
const [width, height] = size.split("x").map(Number);
const p = await open({ width, height });
try {
  for (let i = 0; i < jobs.length; i += 2) {
    await p.go(jobs[i + 1]);
    await p.page.screenshot({ path: jobs[i] });
  }
} finally {
  await p.close();
}
