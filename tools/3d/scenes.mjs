#!/usr/bin/env node
/**
 * The 3D quiz screens (host/live) in the real app with mock rooms: numbers first, pictures only when asked.
 * Checks: everybody inside the picture, no two bodies closer than allowed, names clear of each other and of faces,
 * ≤ 350k triangles and ≤ 200 draw calls. The world is stepped by hand, so every run shows the same moments.
 *   node tools/3d/scenes.mjs [name filter] [--shots <folder>]
 */
import { join } from "node:path";
import { browser as launch, cases, openCase } from "./scenes-open.mjs";

const args = process.argv.slice(2);
const si = args.indexOf("--shots");
const shots = si >= 0 ? args.splice(si, 2)[1] : null;
const only = args[0] ?? "";
const list = cases.filter((c) => c.name.includes(only));
const browser = await launch();
let bad = 0;
async function one(c) {
  let close = () => {};
  try {
    const o = await openCase(browser, c), { page, width: w, height: h } = o;
    close = o.close;
    page.on("pageerror", (e) => { bad++; console.log("FAIL", c.name, String(e.stack ?? e).slice(0, 400)); });
    let t = 0;
    for (const at of c.at) {
      await page.evaluate((dt) => window.liveStep(dt), at - t);
      await page.evaluate(() => document.querySelectorAll("[data-live] [class*=tag]").forEach((e) => (e.style.transition = "none"))); // names fade in real time
      const r = await page.evaluate(() => {
        const l = window.live, st = l.stage;
        const W = innerWidth, H = innerHeight, v = l.ctx.vec(0, 0, 0), cam = st.camera;
        const at = (x, y, z) => (v.set(x, y, z).project(cam), [(v.x / 2 + 0.5) * st.size.w, (0.5 - v.y / 2) * st.size.h]);
        const men = l.scene.people().filter((a) => a.root.visible).map((a) => { const p = a.root.position, s = a.root.scale.x; return { n: a.name, run: !!l.scene.men?.some((m) => m.av === a), x: p.x, y: p.y, z: p.z, s, feet: at(p.x, p.y, p.z), top: at(p.x, p.y + 1.25 * s, p.z), l: at(p.x - 0.25 * s, p.y + 0.8 * s, p.z)[0], r: at(p.x + 0.25 * s, p.y + 0.8 * s, p.z)[0], ...(() => { const b = l.ctx.vec(0, 0, 0); a.root.updateWorldMatrix(true, true); a.bone('head').getWorldPosition(b); return { chin: at(b.x, b.y + 0.05 * s, b.z), brow: at(b.x, b.y + 0.2 * s, b.z) }; })() }; });
        const tags = [...document.querySelectorAll("[data-live] [class*=tag]")].filter((e) => getComputedStyle(e).opacity !== "0").map((e) => { const b = e.getBoundingClientRect(); return { t: e.textContent, x: b.left, y: b.top, r: b.right, b: b.bottom, f: parseFloat(getComputedStyle(e).fontSize) }; });
        return { men, tags, c: st.counters(), W, H };
      });
      t = at;
      const out = r.men.filter((m) => m.top[1] < -4 || m.feet[1] > r.H + 4 || m.l < -4 || m.r > r.W + 4);
      let gap = 9, who = "";
      r.men.forEach((a, i) => r.men.slice(i + 1).forEach((b) => { const d = Math.hypot(a.x - b.x, a.z - b.z, (a.y - b.y) * 0.6) - 0.26 * (a.s + b.s); if (d < gap) (gap = d), (who = `${a.n}/${b.n}`); }));
      let clash = 0, face = 0;
      r.tags.forEach((a, i) => {
        r.tags.slice(i + 1).forEach((b) => { if (Math.min(a.r, b.r) - Math.max(a.x, b.x) > 2 && Math.min(a.b, b.b) - Math.max(a.y, b.y) > 2) clash++; });
        r.men.forEach((m) => { const q = (m.r - m.l) * 0.3; if (a.x < m.chin[0] + q && a.r > m.chin[0] - q && a.y < m.chin[1] && a.b > m.brow[1]) face++; });
      });
      const px = r.men.map((m) => m.feet[1] - m.top[1]);
      const lim = c.lim ?? {};
      const lost = lim.runners ? out.filter((m) => m.run) : [];
      const err = [
        lost.length > 0 && `runners outside: ${lost.map((m) => m.n).slice(0, 4)}`,
        out.length > (lim.out ?? 0) && `outside: ${out.map((m) => m.n || "?").slice(0, 4)}`, gap < (lim.gap ?? -0.05) && `overlap ${who}`, clash > 0 && `${clash} names collide`, face > (lim.face ?? 0) && `${face} faces under a name`,
        r.c.triangles > 350_000 && "triangles", r.c.calls > 200 && "draw calls",
      ].filter(Boolean);
      if (err.length) bad++;
      console.log(`${err.length ? "FAIL" : "ok  "} ${c.name} ${w}x${h} t=${at}: ${r.men.length} people ${Math.round(Math.min(...px))}-${Math.round(Math.max(...px))} px, closest ${(gap * 100).toFixed(0)} cm, names ${r.tags.length ? `${((q) => `${q[0].toFixed(0)}/${q[q.length >> 1].toFixed(0)}`)(r.tags.map((x) => x.f).sort((a, b) => a - b))} px "${r.tags.map((x) => x.t).sort((a, b) => b.length - a.length)[0]}"` : "-"}, ${(r.c.triangles / 1000).toFixed(0)}k tris, ${r.c.calls} calls ${err.join("; ")}`);
      await page.evaluate(() => document.getAnimations().forEach((a) => { try { a.finish(); } catch {} }));
      const say = await page.evaluate(() => { const r = document.querySelector("[data-testid=rare]"); if (!r) return ""; const l = r.querySelector("h1"), b = l.getBoundingClientRect(), n = [...r.querySelectorAll("[data-big]")].map((e) => parseInt(getComputedStyle(e).fontSize)); return `  "${l.textContent}" ${getComputedStyle(l).opacity === "1" ? "" : "HIDDEN "}${Math.round(b.top)}-${Math.round(b.bottom)}, name ${n} px, feet ${window.live.scene.people().map((a) => { const p = a.root.position, v = window.live.ctx.vec(p.x, p.y, p.z).project(window.live.stage.camera); return Math.round((0.5 - v.y / 2) * window.live.stage.size.h); }).slice(0, 5)}`; });
      if (say) console.log(say);
      if (shots) await page.screenshot({ path: join(shots, `${c.name}-${w}x${h}-${at}.png`) });
    }
  } catch (e) {
    bad++;
    console.log("FAIL", c.name, String(e).slice(0, 300));
  } finally {
    await close();
  }
}
const queue = [...list];
await Promise.all([0, 1, 2].map(async () => { for (let c; (c = queue.shift()); ) await one(c); }));
await browser.close();
process.exit(bad ? 1 : 0);
