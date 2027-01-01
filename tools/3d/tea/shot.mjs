#!/usr/bin/env node
/** node tools/3d/tea/shot.mjs <width>x<height> out.png "view=cups" [out2.png "query" …]: pictures of three/tea/dev.html */
import { open } from "../page.mjs";
const [size, ...jobs] = process.argv.slice(2), [width, height] = size.split("x").map(Number), p = await open({ width, height });
try {
  for (let i = 0; i < jobs.length; i += 2) {
    await p.page.goto(`http://127.0.0.1:${process.env.VITE_PORT ?? 5199}/src/three/tea/dev.html?${jobs[i + 1]}`);
    await p.page.waitForFunction(() => window.ready === true, null, { timeout: 60_000 });
    console.log(jobs[i], JSON.stringify(await p.page.evaluate(() => window.info)));
    await p.page.screenshot({ path: jobs[i] });
  }
} finally { await p.close(); }
process.exit(0);
