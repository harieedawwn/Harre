#!/usr/bin/env node
/**
 * Whole races in the real scene, stepped by hand, without pictures: is everybody the shot is about in it, is a face hidden or under a name,
 * how long is every shot, do feet slide, triangles and draw calls.
 *   node tools/3d/race.mjs [seed …] [--sizes 16:9,4:3] [--shots <folder> --at 1,12,30]
 */
import { join } from "node:path";
import { browser as launch, openCase, HOST, pupils } from "./scenes-open.mjs";
import { answered, crossing, LENGTHS, setOff } from "../../packages/core/src/modes/race/pace.ts";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const SIZES = { "16:9": [1600, 900], "4:3": [1024, 768] };
const shots = opt("--shots", null), at = opt("--at", "").split(",").filter(Boolean).map(Number), sizes = opt("--sizes", "16:9,4:3").split(",");
const seeds = args.length ? args.map(Number) : [1, 2, 3];

/** eight runners, some good, some not, all their strides in ms from the start */
function record(seed) {
  let s = seed * 7919;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const len = seed % 3 === 2 ? "mid" : "short", m = LENGTHS[len].m, list = [];
  const start = [];
  for (let i = 0; i < 8; i++) {
    const share = 0.45 + 0.5 * rnd(), from = 2.6 + 2.5 * rnd();
    let k = setOff(0, 40), t = 0;
    start.push(k);
    for (;;) {
      const wait = 1000 * (from + rnd() * 3.5);
      if (crossing(k, m) <= t + wait || t > 200_000) break;
      t += wait;
      k = answered(k, t, rnd() < share, wait, 40, 40);
      list.push({ t, i, k });
    }
  }
  return { len, m, start, list: list.sort((a, b) => a.t - b.t) };
}
const browser = await launch();
let bad = 0;
async function run(seed, size) {
  const r = record(seed), all = pupils(40);
  const view = () => { const openAt = Date.now() + 3_600_000; return { ...HOST.race(), players: all, line: all.slice(0, 8).map((p) => p.id), track: r.m, openAt, closesAt: openAt + 1e6, runners: all.slice(0, 8).map((p, i) => ({ id: p.id, name: p.name, k: { ...r.start[i], at: openAt, idle: openAt + r.start[i].idle }, done: null, place: 0, x: 0, low: 0, right: 0, n: 0 })) }; };
  const o = await openCase(browser, { kind: "race", view, size: SIZES[size] }), { page } = o;
  page.on("pageerror", (e) => { bad++; console.log("FAIL", String(e.stack ?? e).slice(0, 300)); });
  await page.addStyleTag({ content: "[data-live] *{transition:none !important}" });
  await page.evaluate((list) => {
    const l = window.live, st = l.stage, sc = l.scene, f = sc.s.field, W = st.size.w, H = st.size.h, v = l.ctx.vec(0, 0, 0), b = l.ctx.vec(0, 0, 0), cam = st.camera;
    sc.free = true;
    sc.t = -3.6;
    const R = (window.rec = { out: {}, n: 0, hidden: 0, faces: 0, named: 0, tagN: 0, cuts: [], slide: [], tris: 0, calls: 0, worst: [], where: [] });
    const foot = new Map();
    let next = 0, was = "", tick = 0;
    window.go = (to) => {
      const dt = 1 / 40;
      for (; sc.t < to && sc.men.some((m) => m.act !== "home" || sc.t - m.actAt < 2.5); tick++) {
        for (; next < list.length && list[next].t / 1000 <= sc.t; next++) { const { i, k } = list[next]; f.stride({ id: f.list[i].id, k: { ...k, at: k.at + f.openAt, idle: k.idle + f.openAt } }); }
        st.time += dt;
        st.hooks.forEach((h) => h(dt, st.time));
        st.director.update(dt);
        cam.updateMatrixWorld();
        const D = sc.direct, tag = `${D.shot}:${D.since.toFixed(2)}`;
        if (tag !== was) (was = tag), R.cuts.push({ t: sc.t, shot: D.shot, who: D.who.length, prio: D.prio });
        const at = (x, y, z) => (v.set(x, y, z).project(cam), [(v.x / 2 + 0.5) * W, (0.5 - v.y / 2) * H, v.z]);
        for (const m of sc.men) {
          // a foot that stands must not move over the ground
          if (m.act !== "run" || m.over !== null || sc.t < 1 || sc.t - m.trip < 1.2) { foot.delete(m.id); continue; }
          m.av.root.updateMatrixWorld(true);
          const w = foot.get(m.id) ?? {}; foot.set(m.id, w);
          for (const s of ["l", "r"]) {
            m.av.bone(`toes.${s}`).getWorldPosition(b);
            const q = (w[s] ??= { low: 1, a: 0, z: 0, on: false });
            q.low = Math.min(q.low + 0.0004, b.y);
            if (b.y < q.low + 0.012) { if (!q.on) (q.on = true), (q.a = q.z = b.x); q.a = Math.min(q.a, b.x), q.z = Math.max(q.z, b.x); }
            else if (q.on) (q.on = false), R.slide.push(q.z - q.a);
          }
        }
        if (tick % 4) continue;
        R.n++;
        const heads = sc.men.map((m) => { m.av.root.updateMatrixWorld(true); m.av.bone("head").getWorldPosition(b); const p = at(b.x, b.y + 0.13, b.z), ft = m.act === "home" ? [p[0], p[1]] : at(m.x, 0, m.z), top = at(b.x, b.y + 0.42, b.z); return { id: m.id, x: p[0], y: p[1], z: p[2], m: H / (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(b)), d: cam.position.distanceTo(b), ft, top }; });
        const who = sc.t < 0 ? sc.men.map((m) => m.id) : D.who;
        for (const id of who) {
          const h = heads.find((x) => x.id === id);
          if (h.x < 0 || h.x > W || h.top[1] < 0 || h.ft[1] > H || h.ft[0] < 0 || h.ft[0] > W) { const k = D.shot; R.out[k] = (R.out[k] ?? 0) + 1; if (R.worst.length < 8) R.worst.push(`${k}@${sc.t.toFixed(1)} +${(sc.t - D.since).toFixed(1)}s ${[h.x, h.top[1], h.ft[1]].map(Math.round)}`); }
        }
        if (who.length && sc.t >= 0) { R.faces++; const h = heads.find((x) => x.id === who[0]); if (heads.some((o) => o !== h && o.d < h.d && Math.abs(o.x - h.x) < 0.24 * o.m && h.y > o.y - 0.22 * o.m && h.y < o.y + 0.95 * o.m)) R.hidden++; }
        for (const e of document.querySelectorAll("[data-live=race] [class*=tag]")) {
          if (e.style.opacity === "0") continue;
          const r = e.getBoundingClientRect(); R.tagN++;
          if (heads.some((h) => h.z < 1 && r.left < h.x + 0.16 * h.m && r.right > h.x - 0.16 * h.m && r.top < h.y + 0.16 * h.m && r.bottom > h.y - 0.16 * h.m)) { R.named++; if (R.where.length < 6) R.where.push(`${e.textContent}@${sc.t.toFixed(1)} ${D.shot} +${(sc.t - D.since).toFixed(1)}s`); }
        }
        if (tick % 80 === 0) { st.render(); const c = st.counters(); R.tris = Math.max(R.tris, c.triangles); R.calls = Math.max(R.calls, c.calls); }
      }
      st.render();
      return sc.t;
    };
  }, r.list.map((x) => ({ ...x })));
  for (const t of at) { await page.evaluate((x) => window.go(x), t); if (shots) await page.screenshot({ path: join(shots, `race${seed}-${size.replace(":", "x")}-${String(t).padStart(3, "0")}.png`) }); }
  if (!at.length) for (let t = 10; ; t += 10) if ((await page.evaluate((x) => window.go(x), t)) < t) break;
  const R = await page.evaluate(() => window.rec);
  await o.close();
  if (at.length) return;
  const lens = R.cuts.slice(1).map((c, i) => ({ s: c.t - R.cuts[i].t, shot: R.cuts[i].shot })).filter((_, i) => R.cuts[i].t >= 0);
  const short = lens.filter((x) => x.s < 2.95), slide = R.slide.sort((a, b) => a - b), p95 = slide[Math.floor(slide.length * 0.95)] ?? 0, out = Object.values(R.out).reduce((a, b) => a + b, 0);
  const err = [out && `outside ${JSON.stringify(R.out)} ${R.worst.join(" | ")}`, short.length && `short shots ${JSON.stringify(short)}`, R.named && `${R.named} of ${R.tagN} names on a face: ${R.where.join(" | ")}`, R.hidden / R.faces > 0.1 && "face hidden", p95 > 0.03 && "feet slide", R.tris > 350_000 && "triangles", R.calls > 200 && "draw calls"].filter(Boolean);
  if (err.length) bad++;
  console.log(`${err.length ? "FAIL" : "ok  "} race ${seed} (${r.len}) ${size}: ${R.n} looks, shots ${R.cuts.map((c) => `${c.shot}${c.t.toFixed(0)}`).join(" ")}; first face hidden ${(100 * R.hidden / R.faces).toFixed(0)} %, names ${R.tagN}, foot ${(100 * (slide[slide.length >> 1] ?? 0)).toFixed(1)} / ${(100 * p95).toFixed(1)} cm, ${(R.tris / 1000).toFixed(0)}k tris, ${R.calls} calls ${err.join("; ")}`);
}
await Promise.all(seeds.flatMap((s) => sizes.map((z) => run(s, z))));
await browser.close();
process.exit(bad ? 1 : 0);
