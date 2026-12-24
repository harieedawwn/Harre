/** Geometry helpers for the repair of avatar.glb (fix-avatar.mjs) and its check (hair-check.mjs): parts in rig space, rays, and a small orthographic rasteriser. */
import { gltfIO } from "./lib.mjs";
export const two = (n) => String(n).padStart(2, "0");
const mul = (a, b) => { const o = new Array(16).fill(0); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) o[c * 4 + r] += a[k * 4 + r] * b[c * 4 + k]; return o; };

/** every mesh of the file as plain arrays: pos (rig space, metres), nor, uv, col (0…1), joints, weights, idx */
export async function readAvatar(file) {
  const doc = await (await gltfIO()).read(file), root = doc.getRoot(), skin = root.listSkins()[0], j0 = skin.listJoints()[0];
  const m = mul(j0.getWorldMatrix(), skin.getInverseBindMatrices().getElement(0, []));
  const rigScale = root.listNodes().find((n) => n.getName() === "Rig").getWorldMatrix()[0];
  const scale = m[0], parts = new Map();
  for (const n of root.listNodes()) {
    const p = n.getMesh()?.listPrimitives()[0];
    if (!p) continue;
    const get = (s) => { const a = p.getAttribute(s), z = a.getElementSize(), o = [], e = []; for (let i = 0; i < a.getCount(); i++) { a.getElement(i, e); for (let k = 0; k < z; k++) o.push(e[k]); } return o; };
    parts.set(n.getName(), { name: n.getName(), pos: get("POSITION").map((v) => v * scale), nor: get("NORMAL"), uv: get("TEXCOORD_0"), col: get("COLOR_0"), joints: get("JOINTS_0"), weights: get("WEIGHTS_0"), idx: [...p.getIndices().getArray()] });
  }
  return { doc, parts, scale, rigScale, joints: skin.listJoints().map((j) => j.getName()) };
}
export const KEYS = [["pos", 3], ["nor", 3], ["uv", 2], ["col", 4], ["joints", 4], ["weights", 4]];
export function join(list, name) {
  const o = { name, idx: [] };
  for (const [k] of KEYS) o[k] = [];
  for (const g of list) {
    const n = o.pos.length / 3;
    for (const [k] of KEYS) for (const v of g[k]) o[k].push(v);
    for (const i of g.idx) o.idx.push(i + n);
  }
  return o;
}
/** keeps the triangles `keep(t)` says yes to and forgets unused vertices */
export function filter(g, keep) {
  const map = new Map(), o = { name: g.name, idx: [] };
  for (const [k] of KEYS) o[k] = [];
  for (let t = 0; t < g.idx.length / 3; t++) if (keep(t)) for (let c = 0; c < 3; c++) {
    const v = g.idx[t * 3 + c];
    if (!map.has(v)) { map.set(v, map.size); for (const [k, z] of KEYS) for (let i = 0; i < z; i++) o[k].push(g[k][v * z + i]); }
    o.idx.push(map.get(v));
  }
  if (g.tail) o.tail = Uint8Array.from([...map.keys()], (v) => g.tail[v]);
  return o;
}
/** connected pieces (vertices closer than half a millimetre are one): piece number per triangle */
export function pieces(g) {
  const key = new Map(), w = [];
  for (let i = 0; i < g.pos.length; i += 3) { const k = [0, 1, 2].map((a) => Math.round(g.pos[i + a] * 2000)).join(); if (!key.has(k)) key.set(k, key.size); w.push(key.get(k)); }
  const par = [...Array(key.size).keys()], f = (a) => { while (par[a] !== a) a = par[a] = par[par[a]]; return a; };
  for (let i = 0; i < g.idx.length; i += 3) { par[f(w[g.idx[i]])] = f(w[g.idx[i + 1]]); par[f(w[g.idx[i + 1]])] = f(w[g.idx[i + 2]]); }
  const id = new Map(), of = [];
  for (let i = 0; i < g.idx.length; i += 3) { const r = f(w[g.idx[i]]); if (!id.has(r)) id.set(r, id.size); of.push(id.get(r)); }
  const list = [...id.values()].map(() => ({ n: 0, lo: [9, 9, 9], hi: [-9, -9, -9], hair: 0 }));
  of.forEach((c, t) => { const q = list[c]; q.n++; for (let k = 0; k < 3; k++) { const v = g.idx[t * 3 + k]; q.hair += g.col[v * 4 + 1] / 3; for (let a = 0; a < 3; a++) { q.lo[a] = Math.min(q.lo[a], g.pos[v * 3 + a]); q.hi[a] = Math.max(q.hi[a], g.pos[v * 3 + a]); } } });
  for (const q of list) q.hair /= q.n;
  return { of, list };
}
/** distances along a ray to the triangles of g, nearest first when `all`, otherwise the nearest (Infinity = none) */
export function ray(g, o, d) {
  let best = Infinity;
  const { pos: P, idx: I } = g;
  for (let i = 0; i < I.length; i += 3) {
    const a = I[i] * 3, b = I[i + 1] * 3, c = I[i + 2] * 3;
    const e1x = P[b] - P[a], e1y = P[b + 1] - P[a + 1], e1z = P[b + 2] - P[a + 2], e2x = P[c] - P[a], e2y = P[c + 1] - P[a + 1], e2z = P[c + 2] - P[a + 2];
    const px = d[1] * e2z - d[2] * e2y, py = d[2] * e2x - d[0] * e2z, pz = d[0] * e2y - d[1] * e2x, det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) continue;
    const tx = o[0] - P[a], ty = o[1] - P[a + 1], tz = o[2] - P[a + 2], u = (tx * px + ty * py + tz * pz) / det;
    if (u < -1e-6 || u > 1 + 1e-6) continue;
    const qx = ty * e1z - tz * e1y, qy = tz * e1x - tx * e1z, qz = tx * e1y - ty * e1x, v = (d[0] * qx + d[1] * qy + d[2] * qz) / det;
    if (v < -1e-6 || u + v > 1 + 1e-6) continue;
    const t = (e2x * qx + e2y * qy + e2z * qz) / det;
    if (t > 1e-6 && t < best) best = t;
  }
  return best;
}
/** views from all around: rings of azimuths at some heights, degrees */
export function views(rings = [[-25, 10], [0, 16], [25, 12], [50, 8], [80, 3]]) {
  const o = [];
  for (const [el, n] of rings) for (let i = 0; i < n; i++) {
    const e = (el * Math.PI) / 180, a = ((i + (el % 50 ? 0.5 : 0)) / n) * Math.PI * 2;
    const f = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], r = [Math.cos(a), 0, -Math.sin(a)];
    o.push({ f, r, u: [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], el, az: (a * 180) / Math.PI });
  }
  return o;
}
export const RES = 200, SIZE = 1.1, PX = SIZE / RES, MID = [0, 0.87, 0];
const depth = new Float32Array(RES * RES), ids = new Int32Array(RES * RES);
/** What a far camera in direction v.f sees: per pixel the triangle + 1 (negative = its back), and the distance towards the camera. Pixels are `PX` wide. */
export function look(pos, idx, v) {
  depth.fill(-9); ids.fill(0);
  const n = pos.length / 3, X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = pos[i * 3] - MID[0], y = pos[i * 3 + 1] - MID[1], z = pos[i * 3 + 2] - MID[2];
    X[i] = (x * v.r[0] + y * v.r[1] + z * v.r[2]) / PX + RES / 2; Y[i] = (x * v.u[0] + y * v.u[1] + z * v.u[2]) / PX + RES / 2; Z[i] = x * v.f[0] + y * v.f[1] + z * v.f[2];
  }
  for (let t = 0; t < idx.length; t += 3) {
    const a = idx[t], b = idx[t + 1], c = idx[t + 2], area = (X[b] - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (Y[b] - Y[a]);
    if (Math.abs(area) < 1e-9) continue;
    const x0 = Math.max(0, Math.ceil(Math.min(X[a], X[b], X[c]) - 0.5)), x1 = Math.min(RES - 1, Math.floor(Math.max(X[a], X[b], X[c]) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(Y[a], Y[b], Y[c]) - 0.5)), y1 = Math.min(RES - 1, Math.floor(Math.max(Y[a], Y[b], Y[c]) - 0.5));
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5, py = y + 0.5;
      const w1 = ((px - X[a]) * (Y[c] - Y[a]) - (X[c] - X[a]) * (py - Y[a])) / area, w2 = ((X[b] - X[a]) * (py - Y[a]) - (px - X[a]) * (Y[b] - Y[a])) / area;
      if (w1 < -1e-5 || w2 < -1e-5 || w1 + w2 > 1.00001) continue;
      const z = Z[a] + w1 * (Z[b] - Z[a]) + w2 * (Z[c] - Z[a]), i = y * RES + x;
      // a back and a front at the same place: the front is what gets drawn
      if (z > depth[i] + (area > 0 ? -2e-5 : 2e-5)) { depth[i] = z; ids[i] = area > 0 ? t / 3 + 1 : -(t / 3 + 1); }
    }
  }
  return { depth, ids };
}
/** the point behind a pixel */
export const pointAt = (v, i, z) => { const a = ((i % RES) + 0.5 - RES / 2) * PX, b = (Math.floor(i / RES) + 0.5 - RES / 2) * PX; return [0, 1, 2].map((k) => MID[k] + v.r[k] * a + v.u[k] * b + v.f[k] * z); };
/** pixels of `bad` that hang together, as counts */
export function clumps(bad) {
  const seen = new Set(), out = [];
  for (const s of bad) {
    if (seen.has(s)) continue;
    const q = [s]; seen.add(s);
    for (let h = 0; h < q.length; h++) for (const d of [1, -1, RES, -RES]) { const j = q[h] + d; if (bad.has(j) && !seen.has(j)) { seen.add(j); q.push(j); } }
    out.push(q);
  }
  return out;
}
/** hats that cover the hair; bands, bows, crowns and cones sit on it */
export const covers = (h) => ![0, 2, 5, 11, 12, 15, 18, 19].includes(h);
/** what of a hat hair has to stay inside of: for a covering hat its wide pieces, not a pom-pom or an ear */
export const shellOf = (g, h) => { if (!covers(h)) return g; const p = pieces(g); return filter(g, (t) => { const q = p.list[p.of[t]]; return q.hi[0] - q.lo[0] > 0.25; }); };
