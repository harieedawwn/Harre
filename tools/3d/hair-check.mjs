#!/usr/bin/env node
/**
 * node tools/3d/hair-check.mjs [-v]: every hat (0 = none) on every hairstyle on both bodies, 800 pairs, put together by the code the app runs
 * (three/press.ts) and looked at from 43 sides, 5.5 mm a pixel. A fault is a patch of at least 4 pixels (about 1 cm²).
 *  skin   skin, or the inside of the head, shows inside the hairline
 *  hat    hair comes through a hat, or shows above the brim of one that covers the head
 *  loose  a piece of hair or hat thinner than 6 mm that hangs free of head, hair and hat
 *  tris   a dressed avatar with the largest outfit, glasses, back item and face would pass 5,000 triangles
 */
import { readFileSync } from "node:fs";
import { join as path } from "node:path";
import { fileURLToPath } from "node:url";
import { isMainThread, workerData } from "node:worker_threads";
import { ROOT } from "./lib.mjs";
import { clumps, look, pieces, pointAt, ray, readAvatar, shellOf, two } from "./head-lib.mjs";
import { open } from "./page.mjs";
import { VIEWS, fromC, gridOf, pierced, scene, share, worker, worn } from "./head-scan.mjs";
const { CENTRE, readFits } = await import("../../apps/web/src/three/press.ts");

const tailsOf = (g) => Uint8Array.from({ length: g.pos.length / 3 }, (_, i) => Math.round(g.col[i * 4 + 2] * 4));

if (isMainThread) {
  const dir = path(ROOT, "apps/web/public/3d/avatar"), { parts } = await readAvatar(path(dir, "avatar.glb"));
  const j = JSON.parse(readFileSync(path(dir, "hats.json"), "utf8")), n = (g) => g.idx.length / 3, most = (re) => Math.max(...[...parts].filter(([k]) => re.test(k)).map(([, g]) => n(g)));
  const rest = most(/^outfit/) + most(/^face/) + most(/^back/) + most(/^eyes/) + most(/^brows/) + most(/^mouth/) + most(/^extra/);
  // the app itself: a sample of the same pairs, vertex by vertex
  const app = (async () => {
    const p = await open({ width: 64, height: 64, log: false }), fits = readFits(j);
    await p.page.goto("http://127.0.0.1:5199/src/three/dev/cut.html");
    await p.page.waitForFunction("window.ready", null, { timeout: 60000 });
    let far = 0, off = 0;
    for (const [i, h] of [[0, 1], [2, 0], [5, 7], [9, 12], [11, 4], [12, 10], [14, 14], [15, 11], [16, 3], [17, 17], [19, 18]]) {
      const got = await p.page.evaluate(([a, b]) => window.hair(a, b), [i, h]);
      ["scalp", `hair_${two(i)}`].forEach((n, q) => { const g = parts.get(n), w = worn({ ...g, tail: tailsOf(g) }, i, fits.hats[two(h)], fits.skull); off += Math.abs(w.idx.length / 3 - got[q].n); w.pos.forEach((v, k) => (far = Math.max(far, Math.abs(v - got[q].pos[k])))); });
    }
    await p.close();
    return { far, off };
  })();
  const out = await share(fileURLToPath(import.meta.url), { check: { parts, j, rest } }, Array.from({ length: 400 }, (_, i) => [i % 20, Math.floor(i / 20)]));
  const bad = { skin: 0, hat: 0, loose: 0, tris: 0 }, by = {};
  let max = 0;
  for (const r of out) { max = Math.max(max, r.tris); for (const b of r.bodies) for (const k of Object.keys(bad)) if (b[k]) { bad[k]++; ((by[k] ??= {})[r.hat] ??= []).push(`${r.hair}:${b[k]}${b.at?.[k] ? `@${b.at[k]}` : ""}`); } }
  if (process.argv.includes("-v")) for (const [k, hs] of Object.entries(by)) for (const [h, l] of Object.entries(hs)) console.log(`${k} hat ${h}: ${[...new Set(l)].join(" ")}`);
  const pairs = out.reduce((s, r) => s + r.bodies.filter((b) => b.skin || b.hat || b.loose || b.tris).length, 0);
  const { far, off } = await app;
  console.log(`${far > 0.002 || off ? "FAIL" : "ok  "} the app builds the same hair: ${(far * 1000).toFixed(1)} mm apart, ${off} triangles differ`);
  console.log(`${pairs ? "FAIL" : "ok  "} ${pairs} of 800 pairs with a fault (${Object.entries(bad).map(([k, v]) => `${k} ${v}`).join(", ")}); largest avatar ${max} triangles`);
  process.exit(pairs || far > 0.002 || off ? 1 : 0);
} else if (workerData?.check) {
  const { parts, j, rest } = workerData.check, fits = readFits(j), scalp = parts.get("scalp"), scalpAt = gridOf("scalp", scalp);
  for (const [k, g] of parts) if (/^hair|^scalp/.test(k)) g.tail = tailsOf(g);
  /** the scalp comes out of the skin over the first 2° of the hairline */
  const inHair = ([x, y, z]) => { const e = Math.asin(y) - 0.036, k = Math.cos(e) / Math.hypot(x, z), d = [x * k, Math.sin(e), z * k]; return scalpAt(d) < 1 && ray(scalp, CENTRE, d) < 1; };
  worker(([hair, hat]) => {
    const fit = fits.hats[two(hat)], H = hat ? parts.get(`hat_${two(hat)}`) : null, shell = H && shellOf(H, hat), g = parts.get(`hair_${two(hair)}`), s1 = worn(scalp, hair, fit, fits.skull), h1 = worn(g, hair, fit, fits.skull);
    const tris = rest + (s1.idx.length + h1.idx.length + (H?.idx.length ?? 0) + parts.get("body_0").idx.length) / 3, bodies = [];
    for (const b of [0, 1]) {
      const s = scene([parts.get(`body_${b}`), s1, h1, ...(H ? [H] : [])]), at = {}, sum = { skin: 0, hat: 0 };
      for (const v of VIEWS) {
        const img = look(s.pos, s.idx, v), badSkin = new Set();
        for (let i = 0; i < img.ids.length; i++) {
          const id = img.ids[i], p = id ? s.part(Math.abs(id) - 1) : 9;
          if (p > 1) continue;
          if (id < 0) { badSkin.add(i); continue; } // looking into the head
          if (p === 0) { const [d, r] = fromC(pointAt(v, i, img.depth[i])); if (Math.abs(d[0] * r) < 0.274 && inHair(d)) badSkin.add(i); }
        }
        const found = { skin: clumps(badSkin).filter((c) => c.length >= 4), hat: H ? pierced(shell, gridOf(hat, shell), hat, g, h1, (id) => (id && s.part(Math.abs(id) - 1) === 2 ? Math.abs(id) - 1 - s.from[2] : -1), img, v) : [] };
        for (const k of ["skin", "hat"]) for (const c of found[k]) { sum[k] += c.length; at[k] ??= pointAt(v, c[0], img.depth[c[0]]).map((x) => x.toFixed(2)).join(); }
      }
      // thin pieces: every connected piece has to be thick or touch what is under it
      let loose = 0;
      for (const [q, near] of [[{ ...h1, col: g.col }, 0.02], ...(H ? [[H, 0.035]] : [])]) {
        const pc = pieces(q), gap = pc.list.map(() => 9);
        q.idx.forEach((v, k) => { const n = pc.of[Math.floor(k / 3)], [d, r] = fromC([0, 1, 2].map((a) => q.pos[v * 3 + a])), u = scalpAt(d); gap[n] = Math.min(gap[n], u < 1 ? Math.max(0, r - u) : 1); });
        pc.list.forEach((c, n) => { if (Math.min(...[0, 1, 2].map((k) => c.hi[k] - c.lo[k])) < 0.006 && gap[n] > near) { loose++; at.loose ??= c.lo.map((x) => x.toFixed(2)).join(); } });
      }
      bodies.push({ ...sum, loose, tris: tris > 5000 ? tris : 0, at });
    }
    return { hair, hat, tris, bodies };
  });
}
