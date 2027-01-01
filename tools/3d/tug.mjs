#!/usr/bin/env node
/**
 * Whole matches in the real scene, stepped by hand, without pictures: is everybody the shot is about in it, is a name on a face, how long is
 * every shot and how different the next, has everybody been seen from near, is anybody inside anybody, are the hands on the rope and the bodies beside it, triangles and draw calls.
 *   node tools/3d/tug.mjs [6+6 3+9 21+21 25+17] [--sizes 16:9,4:3] [--shots <folder> --at 4,20,40,end+1]
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { browser as launch, openCase, HOST, pupils } from "./scenes-open.mjs";

const args = process.argv.slice(2), opt = (k, d) => { const i = args.indexOf(k); return i < 0 ? d : args.splice(i, 2)[1]; };
const SIZES = { "16:9": [1600, 900], "4:3": [1024, 768], "5:8": [820, 1180] };
const shots = opt("--shots", null), at = opt("--at", "").split(",").filter(Boolean), sizes = opt("--sizes", "16:9,4:3").split(",");
const teams = (args.length ? args : ["6+6", "3+9", "21+21", "25+17"]).map((x) => x.split("+").map(Number));
const SECS = 180;
// the rules of the room, worked out here as in class.mjs
const tugHead = (seen, t) => (seen === undefined ? (t < 30_000 ? 1 : 0) : t - seen < 45_000 ? 1 : 0.8), tugPull = (ok, n, miss, late) => ((14 * late) / n) * (ok ? 1 : -[0.6, 0.8, 1][Math.min(miss, 2)]);

/** a match answer by answer with the rules of the room: what the projector hears, five times a second */
function record([a, b]) {
  let s = a * 7919 + b * 31;
  const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  const all = Array.from({ length: a + b }, (_, i) => ({ side: i < a ? 0 : 1, skill: 0.55 + 0.35 * rnd(), every: 3 + 5 * rnd(), at: 1 + rnd() * 4, miss: 0 })), out = [], right = [0, 0];
  let pos = 0, end = SECS, told = 0;
  for (let t = 0; t < SECS && end === SECS; t += 0.1) {
    for (const p of all) {
      if (t < p.at) continue;
      p.at += p.every * (0.6 + 0.8 * rnd());
      p.seen = t * 1000;
      const ok = rnd() < p.skill + 0.12 * Math.sin(t / 17 + 3 * p.side), n = all.filter((x) => x.side === p.side).reduce((k, x) => k + tugHead(x.seen, t * 1000), 0);
      pos += (p.side ? 1 : -1) * tugPull(ok, n, p.miss, t < SECS - 30 ? 1 : 2 - (SECS - t) / 30);
      p.miss = ok ? 0 : p.miss + 1;
      if (ok) right[p.side]++;
    }
    if (Math.abs(pos) >= 100) (pos = 100 * Math.sign(pos)), (end = t);
    if (t - told >= 0.2) (told = t), out.push({ t, pos, right: [...right] });
  }
  return { list: out, end, pos, winner: pos < 0 ? 0 : 1 };
}
const browser = await launch();
let bad = 0;
async function run(n, size) {
  const r = record(n), all = pupils(n[0] + n[1]).map((p) => ({ ...p, connected: true })), members = [all.slice(0, n[0]), all.slice(n[0])];
  const view = () => { const openAt = Date.now() + 3_600_000, v = HOST.tugMatch(); return { ...v, phase: "intro", players: all, teams: v.teams.map((x, i) => ({ ...x, members: members[i] })), pos: 0, right: [0, 0], openAt, closesAt: openAt + SECS * 1000 }; };
  const o = await openCase(browser, { kind: "tug", view, size: SIZES[size] }), { page } = o;
  page.on("pageerror", (e) => { bad++; console.log("FAIL", String(e.stack ?? e).slice(0, 400)); });
  await page.addStyleTag({ content: "[data-live] *{transition:none !important}" });
  await page.evaluate(({ r, secs }) => {
    const l = window.live, st = l.stage, sc = l.scene, W = st.size.w, H = st.size.h, v = l.ctx.vec(0, 0, 0), b = l.ctx.vec(0, 0, 0), cam = st.camera, base = sc.s;
    const R = (window.rec = { n: 0, out: {}, worst: [], named: 0, tagN: 0, where: [], cuts: [], hidden: {}, looks: {}, hand: 0, trunk: 9, near: 9, who: "", tris: 0, calls: 0, seen: 0, unseen: [], back: 0, sizes: [], t: 0 });
    let clock = 0, next = 0, tick = 0, was = "", last = { pos: 0, right: [0, 0] }, based = 0;
    const heard = [], dt = 1 / 30, open = 4.1;
    /** seconds of the match at scene time `clock`: the match begins with the entrance over */
    window.go = (to) => {
      const stop = to === null ? open + r.end + 5.5 : to;
      for (; clock < stop && !sc.left; tick++) {
        clock += dt;
        const t = clock - open;
        while (next < r.list.length && r.list[next].t <= t) (last = r.list[next++]), heard.push(last);
        while (heard.length > 2 && heard[1].t < t - 5) heard.shift();
        if (tick % 6 === 0 && t > 0) {
          const first = heard[0] ?? last, force = [0, 1].map((i) => Math.min(1, (last.right[i] - first.right[i]) / (base.sides[i].members.length * 1.25))), over = t >= r.end;
          if (!over || sc.s.winner === null) sc.set({ ...base, ready: false, pos: over ? r.pos : last.pos, force: over ? [0, 0] : force, winner: over ? r.winner : null, tense: () => Math.max(0, Math.min(1, 1 - (secs - t) / 30)), onEnd: (p) => { window.prints = p.map((q) => q.img.toDataURL("image/png")); } });
        }
        st.time += dt;
        st.hooks.forEach((h) => h(dt, st.time));
        st.director.update(dt);
        cam.updateMatrixWorld();
        const run = sc.enter === null && sc.s.winner === null, D = sc.direct, P = D.plan;
        const at = (x, y, z) => (v.set(x, y, z).project(cam), [(v.x / 2 + 0.5) * W, (0.5 - v.y / 2) * H, v.z]);
        if (run && sc.long) {
          const tag = `${P.shot}:${D.since.toFixed(2)}`;
          if (tag !== was) (was = tag), R.cuts.push({ t, shot: P.shot, side: P.side, who: P.who.length, prio: P.prio, az: st.director.now.az, px: 0 });
          const c = R.cuts.at(-1), m0 = sc.men.find((m) => m.id === P.who[0]);
          if (!c.px && m0) { m0.av.bone("head").getWorldPosition(b); c.px = H / (2 * Math.tan((cam.fov * Math.PI) / 360) * cam.position.distanceTo(b)); }
          if (P.shot === "whole" || P.shot === "flag") based = clock; else R.back = Math.max(R.back, clock - based);
        }
        if (tick % 5) continue;
        R.n++;
        const men = sc.men.map((m) => {
          m.av.root.updateMatrixWorld(true);
          m.av.bone("head").getWorldPosition(b);
          const h = [b.x, b.y, b.z], d = cam.position.distanceTo(b), p = at(b.x, b.y + 0.14, b.z), top = at(b.x, b.y + 0.4, b.z);
          m.av.bone("hips").getWorldPosition(b);
          const hip = [b.x, b.y, b.z], q = at(b.x, b.y, b.z);
          return { m, h, hip, x: p[0], y: p[1], z: p[2], top: top[1], hx: q[0], feet: at(b.x, 0, b.z)[1], d, s: H / (2 * Math.tan((cam.fov * Math.PI) / 360) * d) };
        });
        // bodies as two balls: the head 0.24 m, the hips 0.16 m; while they pull (an act may throw somebody over another)
        if (run) for (let i = 0; i < men.length; i++) for (let j = i + 1; j < men.length; j++) {
          const A = men[i], B = men[j], g = (p, q, k) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - k;
          const e = Math.min(g([A.h[0], A.h[1] + 0.14, A.h[2]], [B.h[0], B.h[1] + 0.14, B.h[2]], 0.48), g(A.hip, B.hip, 0.3), g([A.h[0], A.h[1] + 0.14, A.h[2]], B.hip, 0.38), g(A.hip, [B.h[0], B.h[1] + 0.14, B.h[2]], 0.38));
          if (e < R.near) (R.near = e), (R.who = `${A.m.side}.${A.m.i}/${B.m.side}.${B.m.i} @${t.toFixed(0)}`);
        }
        // both palms on the rope, chest and neck beside it (the first second is the way there)
        if (run && t > 1) for (const m of sc.men) {
          if (m.walks) continue;
          for (const n of ["handslot.l", "handslot.r"]) { m.av.bone(n).getWorldPosition(b); const e = Math.hypot(b.y - sc.line.uL.value, b.z); if (e > R.hand) (R.hand = e), (R.handWho = `${m.side}.${m.i} @${t.toFixed(0)}`); }
          for (const n of ["chest", "head"]) { m.av.bone(n).getWorldPosition(b); const e = Math.abs(b.z); if (e < R.trunk) (R.trunk = e), (R.trunkWho = `${m.side}.${m.i} @${t.toFixed(0)}`); }
        }
        if (run && sc.long) {
          const key = P.shot, since = clock - open - R.cuts.at(-1).t, half = 1.15;
          // of a ride those who are in the middle of it now
          const who = P.shot === "row" ? men.filter((q) => q.m.side === P.side && Math.abs(q.m.at.x + sc.x - st.director.now.at.x) < half) : men.filter((q) => P.who.includes(q.m.id));
          R.looks[key] = (R.looks[key] ?? 0) + who.length;
          for (const q of who) {
            if (q.x < 0 || q.x > W || q.top < 0 || (P.shot !== "face" && (q.feet > H || q.hx < 0 || q.hx > W))) { R.out[key] = (R.out[key] ?? 0) + 1; if (R.worst.length < 6) R.worst.push(`${key}${P.side}@${t.toFixed(1)} +${since.toFixed(1)}s ${q.m.i} ${[q.x, q.top, q.feet].map(Math.round)}`); }
            if (key !== "whole" && men.some((o) => o !== q && o.d < q.d && Math.abs(o.x - q.x) < 0.2 * o.s && Math.abs(o.y - q.y) < 0.24 * o.s)) R.hidden[key] = (R.hidden[key] ?? 0) + 1;
          }
        } else if (run) for (const q of men) if (q.x < 0 || q.x > W || q.top < 0 || q.feet > H) { R.out.fixed = (R.out.fixed ?? 0) + 1; if (R.worst.length < 6) R.worst.push(`fixed@${t.toFixed(1)} ${q.m.side}.${q.m.i}`); }
        if (run) for (const e of document.querySelectorAll("[data-live=tug] [class*=tag]")) {
          if (e.style.opacity === "0") continue;
          const q = e.getBoundingClientRect();
          R.tagN++;
          if (men.some((h) => h.z < 1 && q.left < h.x + 0.14 * h.s && q.right > h.x - 0.14 * h.s && q.top < h.y + 0.15 * h.s && q.bottom > h.y - 0.13 * h.s)) { R.named++; if (R.where.length < 6) R.where.push(`${e.textContent}@${t.toFixed(1)} ${P.shot}`); }
        }
        if (tick % 150 === 0) { st.render(); const c = st.counters(); R.tris = Math.max(R.tris, c.triangles); R.calls = Math.max(R.calls, c.calls); }
      }
      R.seen = sc.men.filter((m) => m.near > 1.2).length;
      R.unseen = sc.men.filter((m) => m.near <= 1.2).map((m) => `${m.side}.${m.i}`);
      R.long = sc.long;
      R.men = sc.men.length;
      st.render();
      return sc.direct.shot;
    };
  }, { r, secs: SECS });
  for (const x of at) {
    const t = x.startsWith("end") ? 4.1 + r.end + Number(x.slice(4) || 0) : Number(x);
    console.log(n.join("+"), size, x, await page.evaluate((k) => window.go(k), t));
    await page.waitForTimeout(900); // the strip and the plates are the page's own
    if (shots) await page.screenshot({ path: join(shots, `tug${n.join("-")}-${size.replace(":", "x")}-${x.replace("+", "_").padStart(5, "0")}.png`) });
  }
  const prints = shots && at.length ? await page.evaluate(() => window.prints ?? []) : [];
  prints.forEach((p, i) => writeFileSync(join(shots, `tug${n.join("-")}-${size.replace(":", "x")}-print${i}.png`), Buffer.from(p.split(",")[1], "base64")));
  if (at.length) return o.close();
  await page.evaluate(() => window.go(null));
  const R = await page.evaluate(() => window.rec);
  await o.close();
  const sum = (x) => Object.values(x).reduce((a, b) => a + b, 0), cuts = R.cuts, lens = cuts.slice(1).map((c, i) => c.t - cuts[i].t);
  const alike = cuts.slice(1).filter((c, i) => { const p = cuts[i]; return Math.max(c.px / p.px, p.px / c.px) < 1.3 && Math.abs(c.az - p.az) < 28; }).map((c) => `${c.shot}${c.side}@${c.t.toFixed(0)}`);
  const hid = Object.fromEntries(Object.entries(R.hidden).map(([k, x]) => [k, Math.round((100 * x) / R.looks[k])]));
  const err = [sum(R.out) && `outside ${JSON.stringify(R.out)} ${R.worst.join(" | ")}`, R.named && `${R.named} of ${R.tagN} names on a face: ${R.where.join(" | ")}`, lens.some((x) => x < 2.95) && `short shots ${lens.filter((x) => x < 2.95).map((x) => x.toFixed(1))}`,
    R.long && R.unseen.length && `not seen: ${R.unseen}`, R.near < -0.05 && `inside each other ${(100 * R.near).toFixed(0)} cm ${R.who}`, alike.length && `cuts without a difference: ${alike}`, R.back > 20.1 && `${R.back.toFixed(0)} s without the flag`, R.hand > 0.08 && `a hand ${(100 * R.hand).toFixed(0)} cm off the rope ${R.handWho}`, R.trunk < 0.1 && `the rope in a body ${R.trunkWho}`, R.tris > 350_000 && "triangles", R.calls > 200 && "draw calls", hid.face > 10 && "face hidden"].filter(Boolean);
  if (err.length) bad++;
  console.log(`${err.length ? "FAIL" : "ok  "} ${n.join("+")} ${size}: ${r.end.toFixed(0)} s, ${R.men} on the rope, ${R.seen} seen; ${cuts.map((c) => `${c.shot}${c.shot === "whole" || c.shot === "flag" ? "" : c.side}·${c.t.toFixed(0)}`).join(" ")}; hands at most ${(100 * R.hand).toFixed(0)} cm off the rope, bodies ${(100 * R.trunk).toFixed(0)} cm beside it; closest ${(100 * R.near).toFixed(0)} cm ${R.who}, faces hidden % ${JSON.stringify(hid)}, names ${R.tagN}, ${(R.tris / 1000).toFixed(0)}k tris, ${R.calls} calls ${err.join("; ")}`);
}
const queue = teams.flatMap((n) => sizes.map((z) => [n, z]));
await Promise.all(Array.from({ length: 3 }, async () => { for (let x; (x = queue.shift()); ) await run(...x).catch((e) => { bad++; console.log("FAIL", x.join(" "), String(e).slice(0, 300)); }); }));
await browser.close();
process.exit(bad ? 1 : 0);
