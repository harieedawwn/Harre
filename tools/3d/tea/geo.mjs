/**
 * Small modelling kit for the tea shop: everything is a `Kit` (triangles with position, normal, colour, matter). Shapes are lathes,
 * rounded boxes, tubes and, for soft organic things, distance fields meshed with surface nets. `bake` adds ambient occlusion.
 * Matter of a vertex: kind, gloss 0..1, how much light goes through 0..1, occlusion 0..1 (1 = open).
 */
import { load } from "../lib.mjs";
const T = await load("three");
const { MeshBVH } = await load("three-mesh-bvh");
const { MeshoptSimplifier } = await load("meshoptimizer");
await MeshoptSimplifier.ready;

/** kinds the shader knows (three/tea/look.ts) */
export const KIND = { plain: 0, wall: 1, top: 2, theme: 3, pop: 4, lamp: 5 };
const hex = (c) => (typeof c === "string" ? [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) : c);
const norm = (v) => { const l = Math.hypot(...v) || 1; return v.map((x) => x / l); };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];

export class Kit {
  p = []; n = []; c = []; m = []; i = [];
  get tris() { return this.i.length / 3; }
  vert(p, n, o = {}) {
    const c = hex(typeof o.color === "function" ? o.color(p, n) : (o.color ?? "#ffffff"));
    this.p.push(...p); this.n.push(...n); this.c.push(...c); this.m.push(o.kind ?? 0, o.gloss ?? 0.5, o.sss ?? 0, 1);
    return this.p.length / 3 - 1;
  }
  tri(a, b, c) { this.i.push(a, b, c); return this; }
  /** joins another kit, moved by a THREE.Matrix4 or {at, turn, scale} */
  add(k, t) {
    const M = !t ? new T.Matrix4() : t.isMatrix4 ? t : new T.Matrix4().compose(new T.Vector3(...(t.at ?? [0, 0, 0])), new T.Quaternion().setFromEuler(new T.Euler(...(t.turn ?? [0, 0, 0]))), new T.Vector3(...(Array.isArray(t.scale) ? t.scale : [t.scale ?? 1, t.scale ?? 1, t.scale ?? 1])));
    const N = new T.Matrix3().getNormalMatrix(M), v = new T.Vector3(), base = this.p.length / 3, flip = M.determinant() < 0;
    for (let j = 0; j < k.p.length; j += 3) {
      v.set(k.p[j], k.p[j + 1], k.p[j + 2]).applyMatrix4(M); this.p.push(v.x, v.y, v.z);
      v.set(k.n[j], k.n[j + 1], k.n[j + 2]).applyMatrix3(N).normalize(); this.n.push(v.x, v.y, v.z);
    }
    for (const x of k.c) this.c.push(x);
    for (const x of k.m) this.m.push(x);
    for (let j = 0; j < k.i.length; j += 3) flip ? this.i.push(base + k.i[j], base + k.i[j + 2], base + k.i[j + 1]) : this.i.push(base + k.i[j], base + k.i[j + 1], base + k.i[j + 2]);
    return this;
  }
  /** changes the matter or colour of what is there */
  paint(o) { for (let j = 0; j < this.p.length / 3; j++) { if (o.color) hex(typeof o.color === "function" ? o.color(this.p.slice(j * 3, j * 3 + 3), this.n.slice(j * 3, j * 3 + 3)) : o.color).forEach((x, k) => (this.c[j * 3 + k] = x)); if (o.kind !== undefined) this.m[j * 4] = o.kind; if (o.gloss !== undefined) this.m[j * 4 + 1] = o.gloss; if (o.sss !== undefined) this.m[j * 4 + 2] = o.sss; } return this; }
  geometry() { const g = new T.BufferGeometry(); g.setAttribute("position", new T.Float32BufferAttribute(this.p, 3)); g.setAttribute("normal", new T.Float32BufferAttribute(this.n, 3)); g.setIndex([...this.i]); return g; }
  box() { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let j = 0; j < this.p.length; j++) { lo[j % 3] = Math.min(lo[j % 3], this.p[j]); hi[j % 3] = Math.max(hi[j % 3], this.p[j]); } return { lo, hi }; }
}

/** Surface of revolution round y. profile = [r, y, opts?]…, a point given twice makes a crease. */
export function lathe(profile, seg = 32, o = {}) {
  const k = new Kit(), n = profile.length, wave = o.wave ?? (() => 1);
  const nor = profile.map((_, i) => {
    const same = (a, b) => a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 1e-6;
    let a = profile[i - 1], b = profile[i + 1]; const q = profile[i];
    if (!a || same(a, q)) a = q; if (!b || same(b, q)) b = q;
    const dr = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dr, dy) || 1;
    return [dy / l, -dr / l];
  });
  const cols = seg + 1, from = o.from ?? 0, to = o.to ?? Math.PI * 2;
  for (let i = 0; i < n; i++) for (let j = 0; j < cols; j++) {
    const a = from + (j / seg) * (to - from), w = wave(a, profile[i][1], i), s = Math.sin(a), c = Math.cos(a);
    k.vert([s * profile[i][0] * w, profile[i][1], c * profile[i][0] * w], [s * nor[i][0], nor[i][1], c * nor[i][0]], { ...o, ...(profile[i][2] ?? {}) });
  }
  for (let i = 0; i < n - 1; i++) {
    if (Math.hypot(profile[i][0] - profile[i + 1][0], profile[i][1] - profile[i + 1][1]) < 1e-6) continue;
    for (let j = 0; j < seg; j++) {
      const a = i * cols + j, b = a + 1, c = a + cols, d = c + 1;
      if (profile[i][0] > 1e-6) k.tri(a, b, c);
      if (profile[i + 1][0] > 1e-6) k.tri(b, d, c);
    }
  }
  return o.smooth ? weld(k) : k;
}
/** normals worked out again from the triangles (for lathes with a wave) */
export function weld(k) {
  const key = (j) => `${k.p[j * 3].toFixed(4)},${k.p[j * 3 + 1].toFixed(4)},${k.p[j * 3 + 2].toFixed(4)}`, sum = new Map();
  for (let j = 0; j < k.i.length; j += 3) {
    const [a, b, c] = [k.i[j], k.i[j + 1], k.i[j + 2]], P = (x) => k.p.slice(x * 3, x * 3 + 3), f = cross(sub(P(b), P(a)), sub(P(c), P(a)));
    for (const x of [a, b, c]) { const s = sum.get(key(x)) ?? [0, 0, 0]; sum.set(key(x), s.map((v, q) => v + f[q])); }
  }
  for (let j = 0; j < k.p.length / 3; j++) norm(sum.get(key(j)) ?? [0, 1, 0]).forEach((v, q) => (k.n[j * 3 + q] = v));
  return k;
}
/** a disc or pillar with rounded edges, standing on y = 0 */
export function pill(r, h, e = 0.03, seg = 28, o = {}) {
  const pr = [[0, 0], [r - e, 0]], N = o.round ?? 3;
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI / 2; pr.push([r - e + Math.sin(a) * e, e - Math.cos(a) * e]); }
  for (let i = 0; i <= N; i++) { const a = (i / N) * Math.PI / 2; pr.push([r - e + Math.cos(a) * e, h - e + Math.sin(a) * e]); }
  pr.push([0, h]);
  // the flat faces keep a flat normal
  const k = lathe(pr, seg, o), cols = seg + 1, last = pr.length - 1;
  for (let j = 0; j < cols; j++) for (const [row, y] of [[0, -1], [1, -1], [last, 1], [last - 1, 1]]) { const q = (row * cols + j) * 3; k.n[q] = 0; k.n[q + 1] = y; k.n[q + 2] = 0; }
  return k;
}
/** box with round edges, middle at 0; `cut` splits the big faces so that occlusion has vertices to lie on */
export function rbox(w, h, d, e = 0.05, o = {}) {
  const k = new Kit(), N = o.round ?? 2, half = [w / 2, h / 2, d / 2].map((x) => Math.max(0, x - e)), cut = o.cut ?? 0;
  const steps = (ax) => { const r = [], len = half[ax] * 2, c = cut ? Math.max(1, Math.round(len / cut)) : 1; for (let i = 0; i <= N; i++) r.push([-half[ax], -Math.cos((i / N) * (Math.PI / 4)) * 1, i / N]); return { c, len }; };
  // six faces, each a grid that bends round at its border
  const axes = [[0, 1, 2], [0, 2, 1], [1, 2, 0]];
  for (const [u, v, w0] of axes) for (const s of [1, -1]) {
    if (o.skip?.includes(`${s > 0 ? "+" : "-"}${"xyz"[w0]}`)) continue;
    const line = (ax) => {
      const r = [], c = steps(ax).c;
      for (let i = 0; i <= N; i++) r.push([-half[ax], -Math.tan((1 - i / N) * Math.PI / 4)]);
      for (let i = 1; i < c; i++) r.push([-half[ax] + (i / c) * half[ax] * 2, 0]);
      for (let i = 0; i <= N; i++) r.push([half[ax], Math.tan((i / N) * Math.PI / 4)]);
      return r;
    };
    const U = line(u), V = line(v), base = k.p.length / 3;
    for (const [pv, nv] of V) for (const [pu, nu] of U) {
      const n = [0, 0, 0]; n[u] = nu; n[v] = nv; n[w0] = s; const q = norm(n), p = [0, 0, 0];
      p[u] = pu + q[u] * e; p[v] = pv + q[v] * e; p[w0] = s * half[w0] + q[w0] * e;
      k.vert(p, q, o);
    }
    const right = cross([+(u === 0), +(u === 1), +(u === 2)], [+(v === 0), +(v === 1), +(v === 2)])[w0] * s > 0;
    for (let y = 0; y < V.length - 1; y++) for (let x = 0; x < U.length - 1; x++) { const a = base + y * U.length + x, b = a + 1, c = a + U.length, e2 = c + 1; right ? k.tri(a, b, c).tri(b, e2, c) : k.tri(a, c, b).tri(b, c, e2); }
  }
  return k;
}
/** round bar through points, r a number or a function of 0..1, ends rounded */
export function tube(points, r, seg = 10, o = {}) {
  const k = new Kit(), R = typeof r === "function" ? r : () => r, curve = points.length > 2 ? new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))) : new T.LineCurve3(...points.map((p) => new T.Vector3(...p))), n = o.rows ?? (points.length > 2 ? points.length * 4 : 1);
  const rows = []; const cap = o.cap ?? 2, L = curve.getLength();
  for (let i = cap; i > 0; i--) { const a = (i / cap) * Math.PI / 2; rows.push([0, Math.cos(a), -Math.sin(a)]); }
  for (let i = 0; i <= n; i++) rows.push([i / n, 1, 0]);
  for (let i = 1; i <= cap; i++) { const a = (i / cap) * Math.PI / 2; rows.push([1, Math.cos(a), Math.sin(a)]); }
  let side = null;
  for (const [t, s, out] of rows) {
    const c = curve.getPointAt(t), d = curve.getTangentAt(t); side ??= Math.abs(d.y) > 0.9 ? new T.Vector3(1, 0, 0) : new T.Vector3(0, 1, 0);
    const a = new T.Vector3().crossVectors(d, side).normalize(), b = new T.Vector3().crossVectors(a, d).normalize(); side = b.clone();
    const q = R(t, L);
    for (let j = 0; j <= seg; j++) {
      const w = (j / seg) * Math.PI * 2, e = a.clone().multiplyScalar(Math.cos(w)).addScaledVector(b, Math.sin(w)), N = e.clone().multiplyScalar(s).addScaledVector(d, out).normalize(), P = c.clone().addScaledVector(e, q * s).addScaledVector(d, out * q * (o.flat ?? 1));
      k.vert(P.toArray(), N.toArray(), { ...o, color: typeof o.color === "function" ? o.color(t, w / (2 * Math.PI)) : o.color });
    }
  }
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, e = c + 1; k.tri(a, b, c).tri(b, e, c); }
  return k;
}
export const ball = (r, seg = 16, o = {}) => { const rows = o.rows ?? Math.ceil(seg * 0.6), pr = []; for (let i = 0; i <= rows; i++) { const a = -Math.PI / 2 + (i / rows) * Math.PI; pr.push([Math.max(0, Math.cos(a)) * r, Math.sin(a) * r]); } return lathe(pr, seg, o); };
export const ring = (R, r, seg = 32, side = 8, o = {}) => { const k = new Kit(); for (let i = 0; i <= side; i++) for (let j = 0; j <= seg; j++) { const a = (i / side) * Math.PI * 2, b = (j / seg) * Math.PI * 2, q = R + Math.cos(a) * r; k.vert([Math.sin(b) * q, Math.sin(a) * r, Math.cos(b) * q], [Math.sin(b) * Math.cos(a), Math.sin(a), Math.cos(b) * Math.cos(a)], o); } for (let i = 0; i < side; i++) for (let j = 0; j < seg; j++) { const a = i * (seg + 1) + j, b = a + 1, c = a + seg + 1, d = c + 1; k.tri(a, b, c).tri(b, d, c); } return k; };

// ---------- distance fields
export const S = {
  sphere: (p, c, r) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]) - r,
  capsule: (p, a, b, ra, rb = ra) => { const ab = sub(b, a), ap = sub(p, a), h = Math.min(1, Math.max(0, (ap[0] * ab[0] + ap[1] * ab[1] + ap[2] * ab[2]) / (ab[0] ** 2 + ab[1] ** 2 + ab[2] ** 2))); return Math.hypot(ap[0] - ab[0] * h, ap[1] - ab[1] * h, ap[2] - ab[2] * h) - (ra + (rb - ra) * h); },
  box: (p, b, r) => { const q = [Math.abs(p[0]) - b[0] + r, Math.abs(p[1]) - b[1] + r, Math.abs(p[2]) - b[2] + r]; return Math.hypot(Math.max(q[0], 0), Math.max(q[1], 0), Math.max(q[2], 0)) + Math.min(Math.max(q[0], q[1], q[2]), 0) - r; },
  ell: (p, c, r) => { const q = [(p[0] - c[0]) / r[0], (p[1] - c[1]) / r[1], (p[2] - c[2]) / r[2]], k0 = Math.hypot(...q), k1 = Math.hypot(q[0] / r[0], q[1] / r[1], q[2] / r[2]); return k1 ? (k0 * (k0 - 1)) / k1 : -Math.min(...r); },
  /** rounded polygon in x, y */
  poly: (x, y, v) => { let d = (x - v[0][0]) ** 2 + (y - v[0][1]) ** 2, s = 1; for (let i = 0, j = v.length - 1; i < v.length; j = i++) { const e = [v[j][0] - v[i][0], v[j][1] - v[i][1]], w = [x - v[i][0], y - v[i][1]], t = Math.min(1, Math.max(0, (w[0] * e[0] + w[1] * e[1]) / (e[0] ** 2 + e[1] ** 2))), b = [w[0] - e[0] * t, w[1] - e[1] * t]; d = Math.min(d, b[0] ** 2 + b[1] ** 2); const c = [y >= v[i][1], y < v[j][1], e[0] * w[1] > e[1] * w[0]]; if (c.every(Boolean) || c.every((q) => !q)) s = -s; } return s * Math.sqrt(d); },
  join: (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; },
  cut: (a, b, k) => -S.join(-a, b, k),
  /** a flat outline pushed through a thickness, edges rounded by r */
  slab: (d2, z, half, r) => { const a = d2 + r, b = Math.abs(z) - half + r; return Math.min(Math.max(a, b), 0) + Math.hypot(Math.max(a, 0), Math.max(b, 0)) - r; },
};
export const grad = (f, p, e = 1e-3) => norm([f([p[0] + e, p[1], p[2]]) - f([p[0] - e, p[1], p[2]]), f([p[0], p[1] + e, p[2]]) - f([p[0], p[1] - e, p[2]]), f([p[0], p[1], p[2] + e]) - f([p[0], p[1], p[2] - e])]);
/** Surface nets of a distance field between lo and hi, cells of `cell`, thinned to about `tris`; every vertex lies on the field. */
export function blob(f, lo, hi, cell, tris, o = {}) {
  const n = [0, 1, 2].map((a) => Math.ceil((hi[a] - lo[a]) / cell) + 1), at = (x, y, z) => x + n[0] * (y + n[1] * z), v = new Float32Array(n[0] * n[1] * n[2]);
  for (let z = 0; z < n[2]; z++) for (let y = 0; y < n[1]; y++) for (let x = 0; x < n[0]; x++) v[at(x, y, z)] = f([lo[0] + x * cell, lo[1] + y * cell, lo[2] + z * cell]);
  const id = new Map(), P = [], idx = [];
  const E = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) E.push([a, a | b]);
  for (let z = 0; z < n[2] - 1; z++) for (let y = 0; y < n[1] - 1; y++) for (let x = 0; x < n[0] - 1; x++) {
    const c = [0, 1, 2, 3, 4, 5, 6, 7].map((q) => v[at(x + (q & 1), y + ((q >> 1) & 1), z + (q >> 2))]), neg = c.filter((q) => q < 0).length;
    if (!neg || neg === 8) continue;
    let s = [0, 0, 0], m = 0;
    for (const [a, b] of E) if (c[a] < 0 !== c[b] < 0) { const t = c[a] / (c[a] - c[b]); for (let q = 0; q < 3; q++) { const A = (a >> q) & 1, B = (b >> q) & 1; s[q] += A + (B - A) * t; } m++; }
    id.set(at(x, y, z), P.length); P.push([lo[0] + (x + s[0] / m) * cell, lo[1] + (y + s[1] / m) * cell, lo[2] + (z + s[2] / m) * cell]);
  }
  const quad = (a, b, c, d, flip) => { if ([a, b, c, d].some((q) => q === undefined)) return; flip ? idx.push(a, c, b, b, c, d) : idx.push(a, b, c, b, d, c); };
  for (let z = 1; z < n[2] - 1; z++) for (let y = 1; y < n[1] - 1; y++) for (let x = 1; x < n[0] - 1; x++) {
    const a = v[at(x, y, z)] < 0, g = (i, j, k) => id.get(at(i, j, k));
    if (a !== v[at(x + 1, y, z)] < 0) quad(g(x, y - 1, z - 1), g(x, y, z - 1), g(x, y - 1, z), g(x, y, z), !a);
    if (a !== v[at(x, y + 1, z)] < 0) quad(g(x - 1, y, z - 1), g(x - 1, y, z), g(x, y, z - 1), g(x, y, z), !a);
    if (a !== v[at(x, y, z + 1)] < 0) quad(g(x - 1, y - 1, z), g(x, y - 1, z), g(x - 1, y, z), g(x, y, z), !a);
  }
  const settle = (p) => { for (let q = 0; q < 4; q++) { const d = f(p), g = grad(f, p); p = [p[0] - g[0] * d * 0.9, p[1] - g[1] * d * 0.9, p[2] - g[2] * d * 0.9]; } return p; };
  const flat = new Float32Array(P.flatMap(settle));
  let I = new Uint32Array(idx);
  if (tris && I.length / 3 > tris) [I] = MeshoptSimplifier.simplify(I, flat, 3, tris * 3, 1, []);
  const k = new Kit(), map = new Map();
  for (const a of I) { if (!map.has(a)) { const p = [...flat.subarray(a * 3, a * 3 + 3)]; map.set(a, k.vert(p, grad(f, p), o)); } k.i.push(map.get(a)); }
  // winding follows the field
  let out = 0; for (let j = 0; j < k.i.length; j += 3) { const q = [0, 1, 2].map((x) => k.p.slice(k.i[j + x] * 3, k.i[j + x] * 3 + 3)), w = cross(sub(q[1], q[0]), sub(q[2], q[0])), N = k.n.slice(k.i[j] * 3, k.i[j] * 3 + 3); out += Math.sign(w[0] * N[0] + w[1] * N[1] + w[2] * N[2]); }
  if (out < 0) for (let j = 0; j < k.i.length; j += 3) [k.i[j + 1], k.i[j + 2]] = [k.i[j + 2], k.i[j + 1]];
  return k;
}

// ---------- occlusion
/** Rays over the half sphere of every vertex. `others` shade too but are not baked. `reach`: how far something counts. */
export function bake(k, { others = [], reach = 0.5, rays = 96, power = 1 } = {}) {
  const all = new Kit(); all.add(k); for (const x of others) all.add(x);
  const bvh = new MeshBVH(all.geometry()), ray = new T.Ray(), nn = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3();
  const dirs = Array.from({ length: rays }, (_, i) => { const r = Math.sqrt((i + 0.5) / rays), t = i * 2.399963; return [Math.cos(t) * r, Math.sin(t) * r, Math.sqrt(1 - r * r)]; });
  for (let j = 0; j < k.p.length / 3; j++) {
    nn.set(k.n[j * 3], k.n[j * 3 + 1], k.n[j * 3 + 2]); a.set(Math.abs(nn.y) > 0.9 ? 1 : 0, Math.abs(nn.y) > 0.9 ? 0 : 1, 0).cross(nn).normalize(); b.crossVectors(nn, a);
    ray.origin.set(k.p[j * 3], k.p[j * 3 + 1], k.p[j * 3 + 2]).addScaledVector(nn, 0.004);
    let o = 0;
    for (const d of dirs) { ray.direction.copy(a).multiplyScalar(d[0]).addScaledVector(b, d[1]).addScaledVector(nn, d[2]); const h = bvh.raycastFirst(ray, T.DoubleSide, 0, reach); if (h) o += (1 - h.distance / reach) ** 0.7; }
    k.m[j * 4 + 3] = (1 - o / rays) ** power;
  }
  return k;
}
/** Fewer triangles where neither shape, colour nor occlusion need them; after `bake`. No vertex moves, so matter stays what it is. */
export function thin(k, tris, error = 0.004) {
  const n = k.p.length / 3, a = new Float32Array(n * 7);
  for (let j = 0; j < n; j++) { for (let q = 0; q < 3; q++) { a[j * 7 + q] = k.n[j * 3 + q]; a[j * 7 + 3 + q] = k.c[j * 3 + q]; } a[j * 7 + 6] = k.m[j * 4 + 3]; }
  const [I] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(k.i), new Float32Array(k.p), 3, a, 7, [0.25, 0.25, 0.25, 0.5, 0.5, 0.5, 0.6], null, Math.round(tris) * 3, error, ["ErrorAbsolute"]);
  const out = new Kit(), map = new Map();
  for (const x of I) { if (!map.has(x)) { map.set(x, out.p.length / 3); for (let q = 0; q < 3; q++) { out.p.push(k.p[x * 3 + q]); out.n.push(k.n[x * 3 + q]); out.c.push(k.c[x * 3 + q]); } for (let q = 0; q < 4; q++) out.m.push(k.m[x * 4 + q]); } out.i.push(map.get(x)); }
  return out;
}
export { T };
