#!/usr/bin/env node
/**
 * Pictures of the tree of the duels, for one contact sheet: node tools/tree_shots.mjs <outdir> still | advance [n,done[,third]]
 * still = 2, 5, 8, 16 and 32 people; advance = moments of the change after duel `done` of n (motion high). Needs `npm run build` and the server on :8787.
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { context, open, cup, cupTree } = await import("../apps/web/e2e/states.ts");
const { chromium } = createRequire(new URL("../apps/web/package.json", import.meta.url))("@playwright/test");
const [out, what, arg = "16,10"] = process.argv.slice(2), theme = { color: "plum", ground: "silk" };
mkdirSync(out, { recursive: true });
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox"] });
const make = (phase, n, done, cur, third) => ({ ...cup(phase, { ...cupTree(n, done, { third }), ...(cur === undefined ? {} : { cur }) }), theme });
const ready = (page) => page.waitForFunction(() => { const l = [...document.querySelectorAll("[data-spot] canvas")]; return l.length && l.every((x) => x.dataset.ready); });
if (what === "still") {
  const ctx = await context(b, { width: 1280, height: 720, motion: "off" }, true), { page, push } = await open(ctx, "host", () => make("bracket", 2, 0));
  for (const [name, ...v] of [["2", "bracket", 2, 0], ["5", "bracket", 5, 1], ["8", "bracket", 8, 4, undefined, true], ["16", "bracket", 16, 3], ["32", "bracket", 32, 5], ["32-final", "bracket", 32, 31, undefined, true], ["8-champion", "advance", 8, 8, 7, true], ["32-second", "bracket", 32, 20]]) {
    push(make(...v));
    await page.waitForTimeout(250);
    await ready(page);
    await page.screenshot({ path: `${out}/${name}.png` });
  }
} else {
  const [n, done, third] = arg.split(",").map(Number), ctx = await context(b, { width: 1280, height: 720, motion: "high" }, true);
  const { page, push } = await open(ctx, "host", () => make("bracket", n, done - 1, undefined, !!third));
  await ready(page);
  await page.waitForTimeout(600);
  // the clock of the page is held for each picture: a screenshot takes longer than a moment
  const v = make("advance", n, done, done - 1, !!third);
  await page.clock.install();
  await page.clock.pauseAt(Date.now() + 1000);
  push({ ...v, at: await page.evaluate(() => Date.now()) });
  let t = 0;
  const shot = async (to, name) => { while (t < to) { const d = Math.min(16, to - t); await page.clock.runFor(d); t += d; } await page.screenshot({ path: `${out}/${name}.png`, animations: "allow" }); };
  for (const ms of [350, 850, 1350, 1700, 1950, 3000]) await shot(ms, `a${String(ms).padStart(4, "0")}`);
  await shot(4000, "a4000");
  push({ ...make("bracket", n, done, undefined, !!third), at: await page.evaluate(() => Date.now()) });
  for (const ms of [4450, 5400]) await shot(ms, `b${ms}`);
}
await b.close();
