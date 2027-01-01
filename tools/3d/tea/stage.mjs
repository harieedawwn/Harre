#!/usr/bin/env node
/**
 * The stage of the two tea shops over recorded matches, on a clock that is moved by hand.
 *   node --experimental-transform-types tools/3d/tea/stage.mjs check [kind …] [--size 1600x900]   nobody cut, hidden or inside another, all matches
 *   node --experimental-transform-types tools/3d/tea/stage.mjs shot OUTDIR kind@phase:ms[@1024x768] …   pictures (phase: enter open closing count)
 * A match is played by the helpers of the room itself (core modes/tea/shop.ts): busy, empty, jam, pupils (six with long names), bots.
 */
import { build } from "esbuild";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { browse, serve } from "../page.mjs";
import { ROOT } from "../lib.mjs";

const dir = mkdtempSync(join(tmpdir(), "tea-")), out = join(dir, "shop.mjs");
await build({ stdin: { contents: `export * from "./packages/core/src/modes/tea/shop.ts"; export * from "./packages/core/src/modes/tea/rules.ts";`, resolveDir: ROOT, loader: "ts" }, bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const S = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });
process.env.BASE_URL = new URL(await serve()).origin; process.env.HOST_PAGE = "/host.html";
const { context, open, people } = await import("../../../apps/web/e2e/states.ts");

const SKILL = { busy: { think: [500, 1100], right: 0.97, hand: 0.55 }, empty: { think: [20000, 26000], right: 0.9, hand: 2.5 }, jam: { think: [700, 1500], right: 0.3, hand: 0.8 }, pupils: { think: [1800, 3600], right: 0.85, hand: 1 }, bots: { think: [1800, 3600], right: 0.85, hand: 1 } };
export const KINDS = Object.keys(SKILL);
/** shops every 100 ms of a match */
export function record(kind, len = S.TEA_LEN_MS) {
  const m = { seed: `rec-${kind}`, row: S.orderRow(`rec-${kind}`), len, decider: false }, crowd = people(45);
  return [0, 1].map((side) => {
    const s = S.newShop(m, side), list = [], who = kind === "pupils" ? crowd.slice(10 + side * 3, 13 + side * 3) : [];
    S.setHelp(s, [true, true, true], 0, 700);
    for (let t = 0; t <= len; t += 100) {
      S.advanceShop(s, m, t, SKILL[kind]);
      who.forEach((p, i) => { if (t % 1500 === 0 && !S.guests(s).some((g) => g.who === p.id) && S.freePlaces(s, m, t)) S.placeOrder(s, m, t, p, { tea: (i + side) % 4, top: (i * 3 + 1) % 4, cov: i % 3 }); });
      const { hands, next, id, made, packs, dice, side: _, tips, soldAt, money, ...x } = structuredClone(s);
      list.push({ ...x, help: [false, false, false], money: null, sold: t >= len - S.TEA_LAST_MS ? null : x.sold, real: x.sold, cash: money });
    }
    return list;
  });
}
const NAMES = [["Trà sữa Góc Phố", "Tiệm Hẻm 12"], ["Trà sữa Giờ Ra Chơi 52", "Ngọt Vừa"]];
export function views(kind, T0) {
  const rec = record(kind), crowd = people(45), long = kind === "pupils", sign = NAMES[long ? 1 : 0], team = (i) => ({ seats: crowd.slice(i * 3, i * 3 + 3).map((p) => p.id), ids: crowd.slice(i * 3, i * 3 + 3).map((p) => p.id), name: sign[i], fixed: false });
  const side = (i, score = 0) => ({ id: String(i), name: sign[i], score, time: 0 }), openAt = T0 + 8000, closesAt = openAt + S.TEA_LEN_MS, at = (t) => Math.max(0, Math.min(rec[0].length - 1, Math.floor(t / 100)));
  const shops = (t, count) => rec.map((l) => { const { real, cash, ...x } = l[at(t)]; return { ...x, sold: count ? real : x.sold, money: count ? cash : null }; });
  const base = { role: "host", mode: "tea", code: "482951", title: "Ôn tập giữa kì", theme: { color: "brick", ground: "silk" }, pack: null, locked: false, players: crowd, cfg: { clear: kind === "busy", names: true }, fit: 24, teams: [team(0), team(1)], until: null, pausedAt: null, openAt, closesAt, rounds: [{ matches: [{ a: side(0), b: side(1), winner: null, by: null }] }], cur: 0, last: null, decider: false, pair: [0, 1], shops: null, winner: null, champion: null };
  const end = shops(S.TEA_LEN_MS, true), w = end[0].sold === end[1].sold ? (end[0].money >= end[1].money ? 0 : 1) : end[0].sold > end[1].sold ? 0 : 1;
  return {
    rec, shops, T0, openAt, closesAt, base,
    view: (phase, t = 0) => ({ ...base, phase, at: { tree: T0 - 3000, enter: T0, open: openAt, closing: closesAt, count: closesAt + 4500 }[phase], shops: phase === "tree" ? null : shops(phase === "open" ? t : phase === "enter" ? 0 : S.TEA_LEN_MS, phase === "count"), winner: phase === "count" ? w : null }),
  };
}
export async function stage(b, kind, [width, height], { scale = 1, motion = "high", flat = false } = {}) {
  const ctx = await context(b, { width, height, dpr: scale, motion, theme: "dark" }, true), T0 = Date.now() + 60_000, v = views(kind, T0);
  await ctx.addInitScript(() => { let at = null; const real = Date.now.bind(Date); Date.now = () => at ?? real(); window.setClock = (t) => { at = t; }; const parse = JSON.parse; JSON.parse = (x, f) => { const o = parse(x, f); if (at && o?.t === "sync") o.s = o.c; return o; }; });
  const { page, push } = await open(ctx, "host", () => v.view("tree"), flat ? "" : "?gl"), errors = [];
  page.on("pageerror", (e) => errors.push(String(e.stack ?? e).slice(0, 600)));
  page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errors.push(m.text().slice(0, 300)); });
  await page.evaluate(async (t) => { window.setClock(t); const { teaBus } = await import("/src/net/shops.ts"); window.teaPush = (l) => l.forEach((shop, side) => teaBus.push({ t: "shop", side, shop })); }, T0 - 2900);
  if (!flat) {
    await page.waitForFunction(() => window.live?.kind === "tea", null, { timeout: 90_000 }).catch((e) => { console.log(errors.join("\n")); throw e; });
    await page.evaluate(() => {
      const { stage: st } = window.live; st.run(false); window.seq = Promise.resolve();
      window.liveStep = (dt, draw) => { for (let i = 0, n = Math.max(1, Math.round(dt * 20)); i < n; i++) { window.setClock(Date.now() + 50); st.time += 0.05; st.hooks.forEach((f) => f(0.05, st.time)); st.director.update(0.05); } if (draw) st.step(0); };
    });
  }
  let phase = "tree", ms = 0, last = -1;
  const tell = async (p, t) => { push(v.view(p, t)); await page.waitForFunction((p) => document.querySelector("[data-testid=tea-street],main[data-testid=tea-count]")?.dataset.phase === p && (!window.live || window.live.scene.s?.phase === p), p, { timeout: 20_000 }); };
  /** runs on to `to` ms of a phase, the shops told as the room tells them */
  const go = async (p, to, each) => {
    const order = ["tree", "enter", "open", "closing", "count"];
    while (phase !== p || ms < to) {
      const [end, start] = { tree: [0, T0], enter: [8000, T0], open: [S.TEA_LEN_MS, v.openAt], closing: [4500, v.closesAt], count: [1e9, v.closesAt + 4500] }[phase];
      const stop = phase === p ? to : end;
      if (ms >= stop) { phase = order[order.indexOf(phase) + 1]; ms = 0; last = -1; await page.evaluate((t) => window.setClock(t), { enter: T0, open: v.openAt, closing: v.closesAt, count: v.closesAt + 4500 }[phase]); await tell(phase, 0); continue; }
      const d = Math.min(200, stop - ms); ms += d;
      if (phase === "open") { const i = Math.floor(ms / 100); if (i !== last) { const now = v.shops(ms), key = JSON.stringify(now); if (key !== go.key) { go.key = key; await page.evaluate((s) => window.teaPush(s), now); } last = i; } }
      if (flat) await page.evaluate((t) => window.setClock(t), start + ms); else await page.evaluate((s) => window.liveStep(s, false), d / 1000);
      if (each) await each(phase, ms);
    }
  };
  const draw = () => (flat ? page.waitForTimeout(700) : page.evaluate(() => window.live.stage.step(0)).then(() => page.waitForTimeout(450)));
  return { page, v, go, draw, errors, push, tell, close: () => ctx.close() };
}

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === "shot") {
  const [to, ...jobs] = rest; mkdirSync(to, { recursive: true });
  const b = await browse();
  try {
    const plan = new Map();
    for (const j of jobs) { const [kind, when, size = "1600x900", look = ""] = j.split("@"), k = `${kind}@${size}@${look}`; plan.set(k, [...(plan.get(k) ?? []), when]); }
    await Promise.all([...plan].map(async ([k, list]) => {
      const [kind, size, look] = k.split("@"), x = await stage(b, kind, size.split("x").map(Number), { flat: look === "flat" }), order = ["enter", "open", "closing", "count"];
      for (const w of list.sort((p, q) => order.indexOf(p.split(":")[0]) - order.indexOf(q.split(":")[0]) || p.split(":")[1] - q.split(":")[1])) {
        const [p, ms] = w.split(":"); await x.go(p, Number(ms)); await x.draw(); await x.page.screenshot({ path: join(to, `${kind}-${p}-${ms}-${size}${look}.png`) });
      }
      console.log(k, "ok", look ? "" : JSON.stringify(await x.page.evaluate(() => { const { stage: s } = window.live; s.step(0); return s.counters(); })), x.errors.slice(0, 6).join("\n")); await x.close();
    }));
  } finally { await b.close(); }
  process.exit(0);
}

if (cmd === "check") {
  const size = (rest.includes("--size") ? [rest[rest.indexOf("--size") + 1]] : ["1600x900", "1024x768"]), kinds = rest.filter((x) => KINDS.includes(x)), jobs = (kinds.length ? kinds : KINDS).flatMap((k) => size.map((z) => [k, z]));
  const b = await browse(); let bad = 0;
  const one = async ([kind, z]) => {
    const wh = z.split("x").map(Number), x = await stage(b, kind, wh), seen = new Map(), told = (what, when) => seen.set(what, [...(seen.get(what) ?? []), when]);
    let worst = { tris: 0, calls: 0, near: 9, name: 99 }, n = 0;
    await x.page.evaluate(() => {
      const V = window.live.stage.camera.position.constructor;
      window.look = () => {
        const { stage: st, scene } = window.live, { w, h } = st.size, cam = st.camera, out = { cut: [], inside: [], team: [], near: 9, late: [] }, v = new V();
        cam.updateMatrixWorld();
        const at = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x / 2 + 0.5) * w, (0.5 - v.y / 2) * h]; };
        const p = scene.probe(), all = p.flatMap((s, i) => s.actors.map((a) => ({ ...a, side: i })));
        all.forEach((a, i) => { for (const b of all.slice(i + 1)) { const d = Math.hypot(a.x - b.x, a.z - b.z); out.near = Math.min(out.near, d); if (d < 0.4) out.inside.push(`${a.side}.${a.seat}${a.state}/${b.side}.${b.seat}${b.state}`); } });
        for (const a of all) if (a.state === "stand") { const [x0, y0] = at(a.x, 1.42, a.z), [, y1] = at(a.x, 0, a.z); if (x0 < 20 || x0 > w - 20 || y0 < 0 || y1 > h) out.cut.push(`guest ${a.side}.${a.seat}`); }
        p.forEach((s, i) => { s.team.forEach(([x, y, z], k) => { const [x0] = at(x, y + 1.3, z); if (window.live.scene.s.phase !== "enter" && (x0 < 20 || x0 > w - 20)) out.cut.push(`worker ${i}.${k}`); }); const e = (i ? 1 : -1) * (2.42 + 2.02), [ex] = at(e, 2.6, 0.45); if (ex < 0 || ex > w) out.cut.push(`shop ${i}`); });
        return out;
      };
      window.words = () => {
        const q = (s) => [...document.querySelectorAll(s)], r = (e) => e.getBoundingClientRect(), main = r(document.querySelector("[data-live]")), bad = [], box = (e) => { const a = r(e); return { l: a.left, t: a.top, r: a.right, b: a.bottom }; };
        const cards = q("[data-testid^=tea-shop] li[data-guest]>div").map((e) => [e.textContent || "drink", box(e), e]), nums = q("[data-testid^=tea-sold]").map((e) => ["count", box(e.firstElementChild ?? e), e]), all = [...cards, ...nums, ...q("[data-testid=tea-clock]").map((e) => ["clock", box(e), e])];
        all.forEach(([n, a], i) => { if (a.l < main.left - 1 || a.r > main.right + 1 || a.t < main.top - 1 || a.b > main.bottom + 1) bad.push(`${n} out of the picture`); for (const [m, b] of all.slice(i + 1)) if (Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2) bad.push(`${n} on ${m}`); });
        const top = parseFloat(getComputedStyle(document.querySelector("[data-look]")).getPropertyValue("--over")); nums.forEach(([, a]) => { if (a.b > main.top + top + 3) bad.push(`count on the sign by ${(a.b - main.top - top).toFixed(0)}`); });
        let name = 99; for (const [, , e] of cards) { const s = e.querySelector("span:last-child:not([role])"); if (s && e.parentElement.dataset.named) { name = Math.min(name, parseFloat(getComputedStyle(s).fontSize)); if (s.getBoundingClientRect().width > e.parentElement.getBoundingClientRect().width + 2) bad.push(`name cut: ${s.textContent}`); } }
        return { bad, name, count: Math.min(...nums.map(([, , e]) => parseFloat(getComputedStyle(e).fontSize))), drink: Math.min(99, ...q("li[data-guest] [role=img]").map((e) => r(e.firstElementChild).height)) };
      };
    });
    await x.go("count", 3000, async (p, ms) => {
      if (p === "tree") return;
      const l = await x.page.evaluate(() => window.look()), when = `${p}:${ms}`; n++;
      worst.near = Math.min(worst.near, l.near); for (const k of ["cut", "inside"]) for (const y of l[k]) told(`${k} ${y}`, when);
      if (ms % 8000 === 0 && p === "open") {
        await x.page.waitForTimeout(430);
        const w = await x.page.evaluate(() => window.words()), c = await x.page.evaluate(() => { const s = window.live.stage; s.step(0); return s.counters(); });
        for (const y of w.bad) told(y, when); worst = { ...worst, tris: Math.max(worst.tris, c.triangles), calls: Math.max(worst.calls, c.calls), name: Math.min(worst.name, w.name), count: w.count, drink: Math.min(worst.drink ?? 999, w.drink) };
      }
    });
    bad += seen.size + x.errors.filter((e) => !/GPU stall|parallel_shader/.test(e)).length;
    console.log(`${kind} ${z}: ${seen.size ? "BAD" : "ok"} ${n} pictures, sold ${x.v.rec.map((l) => l.at(-1).real).join(":")}, nearest ${worst.near.toFixed(2)} m, name ${worst.name}px, count ${worst.count}px, drink ${worst.drink}px, ${worst.tris} tris, ${worst.calls} calls`);
    for (const [k, l] of [...seen].slice(0, 12)) console.log(`   ${k}  ×${l.length} from ${l[0]}`);
    for (const e of x.errors.filter((e) => !/GPU stall|parallel_shader/.test(e)).slice(0, 4)) console.log("   ", e);
    await x.close();
  };
  try { const q = [...jobs]; await Promise.all(Array.from({ length: 5 }, async () => { while (q.length) await one(q.shift()); })); } finally { await b.close(); }
  console.log(bad ? `${bad} problems` : "all good");
  process.exit(bad ? 1 : 0);
}
