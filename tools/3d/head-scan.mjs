/** Looks at one hairstyle under every hat from all around, on all cores. `scan(data)` → per hairstyle which hair triangles are seen, and per hat which cells and hat triangles. */
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { availableParallelism } from "node:os";
import { fileURLToPath } from "node:url";
import { clumps, covers, look, pointAt, ray, shellOf, views } from "./head-lib.mjs";
const { cellAt, press, CENTRE, AZ, EL } = await import("../../apps/web/src/three/press.ts");

/** jobs shared out over the cores; `run(job)` lives in the worker file */
export async function share(file, data, jobs) {
  const n = Math.min(jobs.length, availableParallelism()), out = [];
  let next = 0;
  await Promise.all(Array.from({ length: n }, () => new Promise((yes, no) => {
    const w = new Worker(file, { workerData: data });
    const give = () => { if (next < jobs.length) w.postMessage([next, jobs[next++]]); else { w.postMessage(null); yes(); } };
    w.on("message", (m) => { if (m !== "up") out[m[0]] = m[1]; give(); });
    w.on("error", no);
  })));
  return out;
}
export const worker = (run) => { parentPort.on("message", (m) => { if (!m) process.exit(0); parentPort.postMessage([m[0], run(m[1])]); }); parentPort.postMessage("up"); };
/** a part as it is worn under hat `fit` */
export function worn(g, i, fit, skull) {
  const pos = Float32Array.from(g.pos), nor = Float32Array.from(g.nor);
  return { pos, idx: fit ? press(pos, nor, g.tail, g.idx, fit, skull, fit.slides[i] ?? fit.slides[String(i).padStart(2, "0")]) : g.idx };
}
export function scene(list) {
  const pos = [], idx = [], from = [];
  for (const q of list) { from.push(idx.length / 3); const n = pos.length / 3; for (const v of q.pos) pos.push(v); for (const v of q.idx) idx.push(v + n); }
  return { pos, idx, from, part: (t) => { let p = from.length - 1; while (from[p] > t) p--; return p; } };
}
export const VIEWS = views([[-25, 10], [0, 14], [25, 10], [50, 7], [80, 2]]);
export const fromC = (p) => { const d = p.map((v, k) => v - CENTRE[k]), r = Math.hypot(...d); return [d.map((v) => v / r), r]; };
/** distance to a part by direction, 1.5° apart, the last few kept: a pixel that looks wrong is then measured exactly */
const grids = new Map(), NA = 240, NE = 100, LOW = -60;
export function gridOf(key, g) {
  let o = grids.get(key);
  if (!o) {
    if (grids.size > 21) grids.delete(grids.keys().next().value);
    o = new Float32Array(NA * NE);
    for (let e = 0; e < NE; e++) for (let a = 0; a < NA; a++) { const x = (a / NA) * Math.PI * 2, y = ((LOW + e * 1.5) * Math.PI) / 180; o[e * NA + a] = ray(g, CENTRE, [Math.sin(x) * Math.cos(y), Math.sin(y), Math.cos(x) * Math.cos(y)]); }
    grids.set(key, o);
  }
  return (d) => o[Math.max(0, Math.min(NE - 1, Math.round(((Math.asin(d[1]) * 180) / Math.PI - LOW) / 1.5))) * NA + (Math.round((Math.atan2(d[0], d[2]) / (Math.PI * 2) + 1) * NA) % NA)];
}
/** Pixels of view `v` (as drawn by `look`) where hair is outside the hat. `seen` = the triangle of the hairstyle behind a pixel, or -1. */
export function pierced(shell, at, h, g, h1, seen, img, v) {
  const bad = new Set();
  for (let i = 0; i < img.ids.length; i++) {
    const k = seen(img.ids[i]);
    if (k < 0 || (!covers(h) && g.tail[h1.idx[k * 3]])) continue; // a tail may hang over a band
    const [d, r] = fromC(pointAt(v, i, img.depth[i]));
    if (at(d) < r + 0.004 && ray(shell, CENTRE, d) < r - 0.002) bad.add(i);
  }
  return clumps(bad).filter((c) => c.length >= 4);
}
export const pierce = (data, jobs) => share(fileURLToPath(import.meta.url), { pierce: data }, jobs);
export const scan = (data) => share(fileURLToPath(import.meta.url), { scan: data }, Array.from({ length: 20 }, (_, i) => i));

if (!isMainThread && workerData?.scan) {
  const { body, scalp, hair, hats, fits, skull } = workerData.scan;
  worker((i) => {
    const g = hair[i], seen = new Set(), hat = [], open = [];
    for (let h = 0; h < 20; h++) {
      const cells = (open[h] = new Uint8Array(AZ * EL)), mine = (hat[h] = new Set());
      const s = scene([body, worn(scalp, i, fits[h], skull), worn(g, i, fits[h], skull), ...(h ? [hats[h]] : [])]);
      const all = new Set();
      for (const v of VIEWS) for (const id of look(s.pos, s.idx, v).ids) if (id) all.add(Math.abs(id) - 1);
      for (const t of all) {
        const p = s.part(t), k = t - s.from[p];
        if (p === 2) seen.add(k);
        if (p === 3) mine.add(k);
        if (p === 1 || p === 2) { const src = p === 1 ? scalp : g; for (let c = 0; c < 3; c++) { const q = src.idx[k * 3 + c] * 3; cells[cellAt(src.pos[q] - CENTRE[0], src.pos[q + 1] - CENTRE[1], src.pos[q + 2] - CENTRE[2])] = 1; } }
      }
    }
    return { seen, hat, open };
  });
}

/** job [hair, hat] → the cells (of the hair before it was pressed) whose hair comes through */
if (!isMainThread && workerData?.pierce) {
  const { body, scalp, hair, hats, fits, skull } = workerData.pierce, shells = hats.map((g, h) => h && shellOf(g, h));
  worker(([i, h]) => {
    const g = hair[i], h1 = worn(g, i, fits[h], skull), s = scene([body, worn(scalp, i, fits[h], skull), h1, hats[h]]), at = gridOf(h, shells[h]), cells = new Set();
    let n = 0;
    for (const v of VIEWS) {
      const img = look(s.pos, s.idx, v), tri = (id) => (id && s.part(Math.abs(id) - 1) === 2 ? Math.abs(id) - 1 - s.from[2] : -1);
      for (const c of pierced(shells[h], at, h, g, h1, tri, img, v)) for (const px of c) { n++; const k = tri(img.ids[px]); for (let q = 0; q < 3; q++) { const a = h1.idx[k * 3 + q]; if (!g.tail[a]) cells.add(cellAt(g.pos[a * 3] - CENTRE[0], g.pos[a * 3 + 1] - CENTRE[1], g.pos[a * 3 + 2] - CENTRE[2])); } }
    }
    return { n, cells: [...cells] };
  });
}
