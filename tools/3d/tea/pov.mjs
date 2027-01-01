#!/usr/bin/env node
/**
 * The look over a player's shoulder ("Góc nhìn người chơi", apps/web/src/host/tea/pov.ts, host/live/pov.ts) over recorded matches.
 *   node --experimental-transform-types tools/3d/tea/pov.mjs rules            when it comes and goes, without pictures: every rule of docs/spec/tea.md
 *   node --experimental-transform-types tools/3d/tea/pov.mjs look [OUTDIR]    on the stage, 16:9 and 4:3: nothing covered, no question, calls and ms; with OUTDIR pictures
 */
import { build } from "esbuild";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { browse } from "../page.mjs";
import { ROOT } from "../lib.mjs";

const [cmd = "rules", to] = process.argv.slice(2), dir = mkdtempSync(join(tmpdir(), "pov-")), out = join(dir, "pov.mjs");
await build({ entryPoints: [join(ROOT, "apps/web/src/host/tea/pov.ts")], bundle: true, format: "esm", platform: "node", outfile: out, logLevel: "error" });
const { Pov, pupilAt } = await import(pathToFileURL(out).href);
rmSync(dir, { recursive: true, force: true });
const { KINDS, record, stage } = await import("./stage.mjs");
let bad = 0;
const fail = (what) => { bad++; if (bad < 30) console.log("   BAD", what); };

if (cmd === "rules") {
  let total = 0;
  for (const kind of KINDS) {
    const rec = record(kind), len = (rec[0].length - 1) * 100, plan = new Pov(), times = new Map(); let sum = [];
    // a tournament of six matches with the same six people; now and then somebody is offline or a helper stands in
    for (let m = 0; m < 6; m++) {
      plan.match(m % 2);
      const shown = [], off = (id, t) => (m === 1 && id === "0.1" && t < 60_000) || (m === 2 && id === "1.2") || (m === 3 && id[0] === "0");
      let open = null, was = rec.map((l) => l[0]), quiet = 0;
      for (let t = 0; t <= len; t += 100) {
        const shops = rec.map((l) => l[t / 100]), people = [0, 1].map((s) => [0, 1, 2].map((k) => ({ id: `${s}.${k}`, on: !off(`${s}.${k}`, t) }))), busy = pupilAt(shops);
        if (busy) quiet = t;
        const say = plan.tick(t, len, was, shops, people, true, t % 700 < 300); was = shops;
        if (say === "in") {
          const w = plan.now; open = { ...w, from: t }; shown.push(open);
          if (t < 15_000) fail(`${kind} ${m}: at ${t}, in the first 15 s`);
          if (t - quiet < 3000) fail(`${kind} ${m}: at ${t}, a pupil was there ${t - quiet} ms ago`);
          if (off(w.id, t)) fail(`${kind} ${m}: ${w.id} is not there`);
          const b = shown.at(-2); if (b && t - b.to < 20_000) fail(`${kind} ${m}: only ${t - b.to} ms after the last one`);
          if (b && b.side === w.side && people[1 - w.side].some((p) => p.on)) fail(`${kind} ${m}: the same shop twice`);
          const n = times.get(w.id) ?? 0, least = Math.min(...people[w.side].filter((p) => p.on).map((p) => times.get(p.id) ?? 0)); if (n > least) fail(`${kind} ${m}: ${w.id} again before the others`);
          times.set(w.id, n + 1);
        }
        if (say === "out") { open.to = t; const d = t - open.from; if (d > 9000 || (d < 7000 && !busy && !off(open.id, t))) fail(`${kind} ${m}: it lasted ${d} ms`); if (t > len - 30_000) fail(`${kind} ${m}: still there at ${t}`); open = null; }
        else if (open && busy) fail(`${kind} ${m}: a pupil came at ${t} and it stayed`);
      }
      if (open) fail(`${kind} ${m}: never went`); if (shown.length > 3) fail(`${kind} ${m}: ${shown.length} times`);
      sum.push(shown.length); total += shown.length;
    }
    console.log(`${kind}: ${sum.join(" ")} looks in six matches, ${[...times].map(([k, n]) => `${k}×${n}`).join(" ")}`);
  }
  if (!total) fail("it never came");
} else {
  if (to) mkdirSync(to, { recursive: true });
  const b = await browse();
  const one = async ([kind, size, first]) => {
    const x = await stage(b, kind, size.split("x").map(Number)), log = []; let shots = 0, before = null;
    await x.page.evaluate(() => { window.seeBox = () => {
      const r = (e) => e.getBoundingClientRect(), box = document.querySelector("[data-pov]"), f = r(box), { scene, stage: st } = window.live, { w } = st.size, V = st.camera.position.constructor, cut = [];
      st.camera.updateMatrixWorld();
      for (const [n, q] of [["count", "[data-testid^=tea-sold]>*"], ["clock", "[data-testid=tea-clock]"], ["card", "li[data-guest]>div"]]) for (const e of document.querySelectorAll(q)) { const a = r(e); if (Math.min(a.right, f.right) - Math.max(a.left, f.left) > 1 && Math.min(a.bottom, f.bottom) - Math.max(a.top, f.top) > 1) cut.push(n); if (a.left < -1 || a.right > w + 1) cut.push(`${n} out of the picture`); }
      const at = (x, y, z) => (new V(x, y, z).project(st.camera).x / 2 + 0.5) * w;
      scene.probe().forEach((s, i) => { const m = i ? -1 : 1; for (const a of s.actors) if (a.state === "stand") { const l = at(a.x - 0.3, 1, a.z), q = at(a.x + 0.3, 1, a.z); if (Math.min(q, f.right) - Math.max(l, f.left) > 0) cut.push(`guest ${i}.${a.seat}`); } s.team.forEach(([tx], k) => { if (Math.min(at(tx + 0.3, 1, -0.6), f.right) > Math.max(at(tx - 0.3, 1, -0.6), f.left)) cut.push(`worker ${i}.${k}`); if (at(tx, 1, -0.6) < 10 || at(tx, 1, -0.6) > w - 10) cut.push(`worker ${i}.${k} out`); });
        const e = -m * (2.42 + 1.94 + scene.povProbe().out), ex = at(e, 1, 0.32); if (ex < 0 || ex > w) cut.push(`shop ${i} out by ${Math.round(ex < 0 ? -ex : ex - w)}`); });
      return { cut, text: box.textContent, ask: !!document.querySelector("[data-pad],[data-testid=ask]"), fonts: [...document.querySelectorAll("[data-testid^=tea-sold]>*")].map((e) => parseFloat(getComputedStyle(e).fontSize)) };
    }; });
    // so that all three rooms are seen: as if the others had had their turn
    if (first) await x.page.evaluate((k) => { const { scene } = window.live; for (const t of scene.s.teams) t.seats.forEach((p, i) => { if (i !== k) scene.look.plan.seen.set(p.id, 9); }); }, first);
    await x.go("open", 100_000, async (p, ms) => {
      if (p !== "open") return;
      await x.page.waitForFunction(() => !window.live.scene.look.building, null, { timeout: 30_000 });
      const q = await x.page.evaluate(() => window.live.scene.povProbe()); log.push({ ms, ...q });
      if (ms === 13_000) before = await x.page.evaluate(() => { window.live.stage.step(0); return window.live.stage.counters(); });
      if (q.asks) fail(`${kind} ${size}: a question at ${ms}`);
      const t = q.now ? ms - q.now.at : -1;
      if (q.k === 1 && t % 1000 < 200) { await x.page.waitForTimeout(30); const s = await x.page.evaluate(() => window.seeBox()); for (const c of s.cut) fail(`${kind} ${size} at ${ms}: ${c} is covered or cut`); if (s.ask) fail(`${kind} ${size}: letters of an answer`); if (!/^POV · \S/.test(s.text)) fail(`${kind} ${size}: no name (${s.text})`); }
      if (to && q.now && [300, 2400, 4200, 6400].some((a) => t >= a && t < a + 200) && shots < 12) { await x.draw(); await x.page.screenshot({ path: join(to, `pov-${kind}-${size}-${String(ms).padStart(6, "0")}.png`) }); shots++; }
    });
    const seen = log.filter((l, i) => l.now && !log[i - 1]?.now), ends = log.filter((l, i) => !l.now && log[i - 1]?.now), open = log.filter((l) => l.k === 1).map((l) => l.cost), mid = (f) => [...open].map(f).sort((a, c) => a - c)[open.length >> 1];
    for (const e of x.errors.filter((e) => !/GPU stall|parallel_shader|GL Driver/.test(e)).slice(0, 4)) fail(e);
    console.log(`${kind} ${size}: ${seen.map((l, i) => `${l.now.id.slice(0, 6)} ${l.now.side}.${l.now.k} at ${(l.ms / 1000).toFixed(1)} for ${((ends[i]?.ms ?? NaN) - l.ms) / 1000}`).join(" · ") || "never"}; stage ${before?.calls} calls ${before?.triangles} tris; small picture ${mid((c) => c.calls)} calls ${mid((c) => c.triangles)} tris ${mid((c) => c.ms)?.toFixed(0)} ms (drawn by the processor)`);
    await x.close();
  };
  try { await Promise.all([["busy", "1600x900"], ["busy", "1024x768"], ["bots", "1600x900", 2], ["jam", "1024x768"], ["pupils", "1600x900"]].map(one)); } finally { await b.close(); }
}
console.log(bad ? `${bad} problems` : "all good");
process.exit(bad ? 1 : 0);
