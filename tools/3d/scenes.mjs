#!/usr/bin/env node
/**
 * The 3D quiz screens (host/live) in the real app with mock rooms: numbers first, pictures only when asked.
 * Checks: everybody inside the picture, no two bodies closer than allowed, names clear of each other and of faces,
 * ≤ 350k triangles and ≤ 200 draw calls. The world is stepped by hand, so every run shows the same moments.
 *   node tools/3d/scenes.mjs [name filter] [--shots <folder>]
 */
import { join } from "node:path";
import { browse, serve } from "./page.mjs";

process.env.BASE_URL = new URL(await serve()).origin;
process.env.HOST_PAGE = "/host.html";
const { HOST, context, open, people } = await import("../../apps/web/e2e/states.ts");
const args = process.argv.slice(2);
const si = args.indexOf("--shots");
const shots = si >= 0 ? args.splice(si, 2)[1] : null;
const only = args[0] ?? "";
const W = [1600, 900], N = [1024, 768], P = [820, 1180];
/** a real class list: family name, middle, given name; two pairs share the last word */
const GIVEN = "Bảo An,Quỳnh Anh,Minh Châu,Đức Duy,Thuỳ Dương,Tiến Đạt,Hương Giang,Gia Hân,Trung Hiếu,Khánh Hoà,Gia Huy,Quốc Khánh,Đăng Khoa,Tuấn Kiệt,Thanh Lam,Khánh Linh,Phương Linh,Hoàng Long,Xuân Mai,Nhật Minh,Trà My,Hoài Nam,Kim Ngân,Bảo Ngọc,Thảo Nguyên,Yến Nhi,Tâm Như,Tấn Phát,Hồng Phúc,Minh Quân,Diễm Quỳnh,Thái Sơn,Anh Tài,Phương Thảo,Thu Thảo,Minh Thư,Cẩm Tiên,Quang Trí,Bảo Trân,Thanh Trúc,Anh Tuấn,Phương Uyên,Quang Vinh,Tường Vy,Như Ý".split(",");
const FAMILY = "Nguyễn,Trần,Lê,Phạm,Huỳnh,Võ,Đặng,Bùi".split(",");
const pupils = (n) => people(n).map((p, i) => ({ ...p, name: `${FAMILY[i % 8]} ${GIVEN[i % 45]}` }));
const crowd = (n) => () => ({ ...HOST.lobby(), players: pupils(n) });
const { CASES } = await import("./scenes-cases.mjs");
const list = CASES({ HOST, people, pupils, crowd, W, N, P }).filter((c) => c.name.includes(only));
const browser = await browse();
let bad = 0;
async function one(c) {
  const [w, h] = c.size ?? W;
  const ctx = await context(browser, { width: w, height: h, motion: c.motion ?? "high", theme: c.theme ?? "dark" }, true);
  try {
    const { page, push } = await open(ctx, "host", c.from ?? c.view, "?gl");
    page.on("pageerror", (e) => { bad++; console.log("FAIL", c.name, String(e.stack ?? e).slice(0, 400)); });
    if (c.from) {
      await page.waitForTimeout(c.settle ?? 900);
      push(c.view());
    }
    await page.waitForFunction((k) => window.live?.kind === k, c.kind, { timeout: 60_000 });
    await page.evaluate(() => window.live.stage.run(false));
    await page.waitForTimeout(c.dom ?? 500);
    let t = 0;
    for (const at of c.at) {
      await page.evaluate((dt) => {
        const l = window.live, st = l.stage;
        for (let i = 0, n = Math.round(dt * 30); i < n; i++) st.time += 1 / 30, st.hooks.forEach((f) => f(1 / 30, st.time)), st.director.update(1 / 30);
        st.step(0); // draw once
      }, at - t);
      await page.evaluate(() => document.querySelectorAll("[data-live] [class*=tag]").forEach((e) => (e.style.transition = "none"))); // names fade in real time
      const r = await page.evaluate(() => {
        const l = window.live, st = l.stage;
        const W = innerWidth, H = innerHeight, v = l.ctx.vec(0, 0, 0), cam = st.camera;
        const at = (x, y, z) => (v.set(x, y, z).project(cam), [(v.x / 2 + 0.5) * st.size.w, (0.5 - v.y / 2) * st.size.h]);
        const men = l.scene.people().filter((a) => a.root.visible).map((a) => { const p = a.root.position, s = a.root.scale.x; return { n: a.name, x: p.x, y: p.y, z: p.z, s, feet: at(p.x, p.y, p.z), top: at(p.x, p.y + 1.25 * s, p.z), l: at(p.x - 0.25 * s, p.y + 0.8 * s, p.z)[0], r: at(p.x + 0.25 * s, p.y + 0.8 * s, p.z)[0], chin: at(p.x, p.y + 0.62 * s, p.z), brow: at(p.x, p.y + 0.98 * s, p.z) }; });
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
      const err = [
        out.length > (lim.out ?? 0) && `outside: ${out.map((m) => m.n || "?").slice(0, 4)}`, gap < (lim.gap ?? -0.05) && `overlap ${who}`, clash > 0 && `${clash} names collide`, face > (lim.face ?? 0) && `${face} faces under a name`,
        r.c.triangles > 350_000 && "triangles", r.c.calls > 200 && "draw calls",
      ].filter(Boolean);
      if (err.length) bad++;
      console.log(`${err.length ? "FAIL" : "ok  "} ${c.name} ${w}x${h} t=${at}: ${r.men.length} people ${Math.round(Math.min(...px))}-${Math.round(Math.max(...px))} px, closest ${(gap * 100).toFixed(0)} cm, names ${r.tags.length ? `${((q) => `${q[0].toFixed(0)}/${q[q.length >> 1].toFixed(0)}`)(r.tags.map((x) => x.f).sort((a, b) => a - b))} px "${r.tags.map((x) => x.t).sort((a, b) => b.length - a.length)[0]}"` : "-"}, ${(r.c.triangles / 1000).toFixed(0)}k tris, ${r.c.calls} calls ${err.join("; ")}`);
      if (shots) await page.screenshot({ path: join(shots, `${c.name}-${w}x${h}-${at}.png`) });
    }
  } catch (e) {
    bad++;
    console.log("FAIL", c.name, String(e).slice(0, 300));
  } finally {
    await ctx.close();
  }
}
const queue = [...list];
await Promise.all([0, 1, 2].map(async () => { for (let c; (c = queue.shift()); ) await one(c); }));
await browser.close();
process.exit(bad ? 1 : 0);
