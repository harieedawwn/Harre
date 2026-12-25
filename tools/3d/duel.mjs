#!/usr/bin/env node
/**
 * One duel on the built app with a made-up socket: node tools/3d/duel.mjs <outdir> <WxH> [--flat] [frame,frame…]
 * Pictures of every step (tile them with tools/contact_sheet.py) and a check that nothing readable meets a figure or leaves the screen.
 * Needs `npm run build` and the server on :8787.
 */
import { createRequire } from "node:module";
import { mkdirSync } from "node:fs";
const { HOST, context, open } = await import("../../apps/web/e2e/states.ts");
const { chromium } = createRequire(new URL("../../apps/web/package.json", import.meta.url))("@playwright/test");
const args = process.argv.slice(2).filter((a) => !a.startsWith("--")), flat = process.argv.includes("--flat");
const [out, size, only] = args, [width, height] = size.split("x").map(Number);
mkdirSync(out, { recursive: true });
/** name, state, ms after it was sent */
const FRAMES = [["bracket", "cupBracket", 400], ["enterA", "cupEnter", 1000], ["enterB", "cupEnter", 2150], ["both", "cupEnter", 2900], ["read", "cupRead", 700], ["answer", "cupAnswer", 900], ["result", "cupResult", 700], ["late", "cupLate", 700], ["turn", "cupTurn", 700], ["tie", "cupTie", 700], ["wait", "cupWait", 500], ["advance", "cupAdvance", 3900], ["champion", "cupEnd", 3200], ["winners", "cupWinners", 700], ["paused", "cupPaused", 500], ["six", "cupAnswer6", 700]];
const b = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ["--no-sandbox", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
const ctx = await context(b, { width, height, motion: "high" }, true);
const theme = { color: "plum", ground: "silk" }, make = (k) => () => ({ ...HOST[k](), theme });
const { page, push } = await open(ctx, "host", make("cupBracket"), flat ? "" : "?gl");
page.on("pageerror", (e) => console.log("ERROR", e.message));
await page.getByTestId("bracket").waitFor();
if (!flat) await page.locator("[data-live=duel][data-on]").waitFor({ timeout: 60_000 });
let bad = 0;
for (const [name, state, ms] of FRAMES) {
  if (only && !only.split(",").includes(name)) continue;
  push(make("cupBracket")());
  await page.waitForTimeout(150);
  const v = make(state)();
  push(v);
  await page.waitForTimeout(ms);
  await page.screenshot({ path: `${out}/${name}.png` });
  const hits = await page.evaluate(() => {
    const vis = (e) => e.checkVisibility({ opacityProperty: true }) && e.getBoundingClientRect().width > 2, box = (e) => e.getBoundingClientRect(), W = innerWidth, H = innerHeight;
    const text = [...document.querySelectorAll("[data-testid=duel] :is(h1,h2,p,b,span,figcaption)")].filter((e) => vis(e) && e.textContent.trim() && !e.closest("[data-quiet]"));
    const out = text.filter((e) => { const r = box(e); return r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1; }).map((e) => `off screen: ${e.textContent.slice(0, 30)}`);
    const l = window.live?.scene;
    if (!l) return out;
    const cv = box(document.querySelector("[data-live=duel] canvas"));
    for (const o of l.pair ?? []) {
      if (!o.av.root.visible || document.querySelector("[data-testid=bracket]")) continue;
      const head = o.av.bone("head"); head.updateWorldMatrix(true, false);
      const p = window.live.ctx.vec(0, 0, 0).setFromMatrixPosition(head.matrixWorld), q = p.clone(); p.y += 0.12; q.y -= 0.2;
      p.project(window.live.stage.camera); q.project(window.live.stage.camera);
      const x = cv.left + (p.x / 2 + 0.5) * cv.width, y = cv.top + (0.5 - p.y / 2) * cv.height, r = Math.abs(p.y - q.y) * cv.height * 0.55;
      if (o.on > 0.3 && (x - r < 0 || x + r > W || y - r < 0)) out.push(`head cut: ${o.av.name}`);
      for (const e of text) { const g = document.createRange(); g.selectNodeContents(e); for (const t of g.getClientRects()) if (o.on > 0.3 && x > t.left - r * 0.8 && x < t.right + r * 0.8 && y > t.top - r * 0.8 && y < t.bottom + r * 0.8) { out.push(`"${e.textContent.slice(0, 24)}" on the face of ${o.av.name}`); break; } }
    }
    return [...new Set(out)];
  });
  for (const h of hits) (bad++, console.log(name, h));
}
await b.close();
console.log(bad ? `${bad} problems` : "ok");
