#!/usr/bin/env node
/**
 * node tools/3d/fix-avatar.mjs: assets/3d/src/avatar-p11.glb (as it came out of Blender, never edited) → public/3d/avatar/avatar.glb + hats.json.
 *  scalp      a hair-coloured shell on the skull down to a natural hairline; the skin under it goes, so it can never show
 *  hair       one mesh per style (`hair_XX`), tails and buns marked in COLOR_0.b, what nobody sees removed
 *  hats       the painted-on caps go; hats.json: how far hair may reach under each hat, where tails go
 *  clips.glb  assets/3d/src/clips-p11.glb without the clips moves.glb replaces
 *  dizzy      spiral eyes and a crooked mouth
 * Then: hair-check.mjs, hats.mjs, wear.mjs, sprites.mjs, sprites-check.mjs, cut.mjs. Runs again from the original every time.
 */
import { writeFileSync } from "node:fs";
import { join as path } from "node:path";
import { ROOT, gltfIO, load, slim } from "./lib.mjs";
import { KEYS, covers, filter, join, pieces, ray, readAvatar, shellOf, two } from "./head-lib.mjs";
import { pierce, scan } from "./head-scan.mjs";
import { dizzyEyes, dazedMouth } from "./dizzy.mjs";
const { AZ, EL, CENTRE, cellOf, direction, reachOf } = await import("../../apps/web/src/three/press.ts");

const OUT = path(ROOT, "apps/web/public/3d/avatar");
const { doc, parts, scale, joints } = await readAvatar(path(ROOT, "assets/3d/src/avatar-p11.glb"));
const HEAD = joints.indexOf("head"), rad = Math.PI / 180;
/** the frog hood closes round the neck: tails and everything below it stay inside */
const HOOD = 17;
const sub = (g, i) => [0, 1, 2].map((k) => g.pos[i * 3 + k] - CENTRE[k]);

// ---------- scalp
const head = parts.get("body_0");
/** hairline height by angle from the face: forehead, temple, sideburn, over the ear, behind it, nape */
const LINE = [[0, 0.957], [30, 0.952], [50, 0.94], [66, 0.918], [73, 0.882], [80, 0.876], [86, 0.897], [100, 0.893], [112, 0.846], [126, 0.785], [150, 0.742], [180, 0.73]];
const lineY = (az) => { const a = Math.abs(((az + 540) % 360) - 180); const i = Math.max(1, LINE.findIndex(([x]) => x >= a)); const [x0, y0] = LINE[i - 1], [x1, y1] = LINE[i]; const k = (a - x0) / (x1 - x0); return y0 + (y1 - y0) * k * k * (3 - 2 * k); };
const inner = (() => { const g = join([parts.get("hair_05"), parts.get("hair_05_top")]), p = pieces(g); const c = p.list.findIndex((q) => q.n === 138); return filter(g, (t) => p.of[t] === c); })();
const headOnly = filter(head, (t) => [0, 1, 2].every((k) => Math.abs(head.pos[head.idx[t * 3 + k] * 3]) < 0.274));
const dirOf = (az, el) => [Math.sin(az * rad) * Math.cos(el * rad), Math.sin(el * rad), Math.cos(az * rad) * Math.cos(el * rad)];
const skinR = (d) => { const r = ray(headOnly, CENTRE, d); return r < 1 ? r : 0.21; };
/** elevation on the skull at which the skin is `y` high */
const elOf = (az, y) => { let a = -60, b = 88; for (let i = 0; i < 22; i++) { const m = (a + b) / 2, d = dirOf(az, m); if (CENTRE[1] + d[1] * skinR(d) < y) a = m; else b = m; } return a; };
const HAIRLINE = Array.from({ length: 360 }, (_, a) => elOf(a, lineY(a)));
const lineEl = (az) => { const a = ((az % 360) + 360) % 360, i = Math.floor(a); return HAIRLINE[i] + (HAIRLINE[(i + 1) % 360] - HAIRLINE[i]) * (a - i); };
/** distance from the middle of the head to the scalp */
const scalpR = (az, el) => {
  const d = dirOf(az, el), s = skinR(d), over = el - lineEl(az);
  if (over <= 0) return s - 0.003;
  if (over < 1.6) return s - 0.003 + (0.0065 * over) / 1.6;
  const cap = ray(inner, CENTRE, d), low = s + 0.0035 + 0.0035 * Math.min(1, (over - 1.6) / 9);
  return cap < 1 ? Math.max(low - 0.001, Math.min(cap - 0.0015, low + Math.max(0, el - 25) * 0.003)) : low;
};
const uvHair = [0.008, 0.008];
function build(rows, r) { // rows of rings from the hairline up, last = pole
  const g = { name: "scalp", idx: [] };
  for (const [k] of KEYS) g[k] = [];
  const at = [], v = (az, el) => { const d = dirOf(az, el), q = r(az, el); g.pos.push(...d.map((x, k) => CENTRE[k] + x * q)); return g.pos.length / 3 - 1; };
  for (const { n, over, el } of rows) at.push(Array.from({ length: n }, (_, i) => { const az = (i / n) * 360, l = lineEl(az); return v(az, el === undefined ? l + over : l + (90 - l) * el); }));
  const pole = v(0, 89.9);
  for (let j = 0; j < rows.length; j++) {
    const a = at[j], b = at[j + 1] ?? [pole];
    for (let i = 0; i < a.length; i++) {
      const i2 = (i + 1) % a.length;
      if (b.length === a.length) g.idx.push(a[i], a[i2], b[i2], a[i], b[i2], b[i]);
      else if (b.length === 1) g.idx.push(a[i], a[i2], b[0]);
      else { const m = i >> 1, m2 = (m + 1) % b.length; if (i % 2 === 0) g.idx.push(a[i], a[i2], b[m]); else g.idx.push(a[i], a[i2], b[m2], a[i], b[m2], b[m]); }
    }
  }
  const N = new Float64Array(g.pos.length);
  for (let i = 0; i < g.idx.length; i += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => g.idx[i + k] * 3), P = g.pos, e = [0, 1, 2].map((k) => P[b + k] - P[a + k]), f = [0, 1, 2].map((k) => P[c + k] - P[a + k]);
    const n = [e[1] * f[2] - e[2] * f[1], e[2] * f[0] - e[0] * f[2], e[0] * f[1] - e[1] * f[0]];
    for (const q of [a, b, c]) for (let k = 0; k < 3; k++) N[q + k] += n[k];
  }
  for (let i = 0; i < N.length; i += 3) { const l = Math.hypot(N[i], N[i + 1], N[i + 2]) || 1; g.nor.push(N[i] / l, N[i + 1] / l, N[i + 2] / l); g.uv.push(...uvHair); g.col.push(0, 1, 0, 1); g.joints.push(HEAD, 0, 0, 0); g.weights.push(1, 0, 0, 0); }
  return g;
}
const scalp = build([{ n: 28, over: 0 }, { n: 28, over: 1.6 }, { n: 28, over: 11 }, { n: 14, el: 0.5 }], scalpR);
// skin far enough inside the hairline goes
for (const b of ["body_0", "body_1"]) {
  const g = parts.get(b);
  // and the rest of it dips under the scalp
  for (let i = 0; i < g.pos.length / 3; i++) { const d = sub(g, i), r = Math.hypot(...d), over = Math.asin(d[1] / r) / rad - lineEl(Math.atan2(d[0], d[2]) / rad); if (Math.abs(d[0]) < 0.274 && over > 0.8) for (let k = 0; k < 3; k++) g.pos[i * 3 + k] = CENTRE[k] + d[k] * (1 - Math.min(0.012, (over - 0.8) * 0.006) / r); }
  parts.set(b, filter(g, (t) => ![0, 1, 2].every((k) => { const d = sub(g, g.idx[t * 3 + k]); return Math.abs(d[0]) < 0.274 && Math.asin(d[1] / Math.hypot(...d)) / rad > lineEl(Math.atan2(d[0], d[2]) / rad) + 3.5; })));
}
const skull = new Uint8Array(AZ * EL);
for (let e = 0; e < EL; e++) for (let a = 0; a < AZ; a++) { const d = direction(a, e); skull[e * AZ + a] = cellOf(scalpR((a / AZ) * 360, Math.asin(d[1]) / rad) + 0.0029, false); }

/** a dent that lies in the scalp comes out */
const clear = (g) => { for (let i = 0; i < g.pos.length / 3; i++) { const d = sub(g, i), r = Math.hypot(...d), az = Math.atan2(d[0], d[2]) / rad, el = Math.asin(d[1] / r) / rad; if (el < lineEl(az)) continue; const s = scalpR(az, el) + 0.012; if (r < s) for (let k = 0; k < 3; k++) g.pos[i * 3 + k] = CENTRE[k] + (d[k] * s) / r; } return g; };

// ---------- hats: no painted cap, clear of the scalp
const hats = [null];
for (let h = 1; h < 20; h++) {
  let g = parts.get(`hat_${two(h)}`);
  const p = pieces(g);
  g = filter(g, (t) => p.list[p.of[t]].hair < 0.3);
  let grow = 1;
  const shell = shellOf(g, h);
  for (let a = 0; a < 360; a += 5) for (let el = -20; el < 90; el += 5) {
    if (el < lineEl(a)) continue;
    const r = ray(shell, CENTRE, dirOf(a, el)), s = scalpR(a, el);
    if (r < 1 && r > s - 0.03) grow = Math.max(grow, (s + (covers(h) ? 0.008 : 0.012)) / r);
  }
  grow = h === 15 ? 1 : Math.min(grow, 1.03);
  g.pos = g.pos.map((v, i) => CENTRE[i % 3] + (v - CENTRE[i % 3]) * grow + (h === 15 && i % 3 === 1 ? 0.028 : 0)); // the cone stands on the hair
  clear(g);
  hats[h] = g;
  console.log(`hat ${h}: ${g.idx.length / 3} triangles, ×${grow.toFixed(3)}`);
}

// ---------- how far hair may reach
const fits = [null];
for (let h = 1; h < 20; h++) {
  const hit = new Float32Array(AZ * EL).fill(9), shell = shellOf(hats[h], h);
  const da = 360 / AZ, de = Math.asin(direction(0, 1)[1]) / rad - Math.asin(direction(0, 0)[1]) / rad;
  for (let e = 0; e < EL; e++) for (let a = 0; a < AZ; a++) {
    const el = Math.asin(direction(a, e)[1]) / rad;
    for (const [x, y] of [[0, 0], [-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) {
      const d = dirOf((a + x) * da, Math.min(89.9, el + y * de)), r = ray(shell, CENTRE, d);
      if (r < 1) hit[e * AZ + a] = Math.min(hit[e * AZ + a], r - 0.005);
    }
  }
  // beside the edge hair swells out again at about 50°
  const cells = new Uint8Array(AZ * EL), src = [];
  for (let i = 0; i < hit.length; i++) if (hit[i] < 1) src.push([i, direction(i % AZ, Math.floor(i / AZ)), hit[i]]);
  for (let i = 0; i < hit.length; i++) {
    const d = direction(i % AZ, Math.floor(i / AZ));
    let l = 0.65;
    for (const [, s, r] of src) if (r < l) { const c = d[0] * s[0] + d[1] * s[1] + d[2] * s[2]; if (c > 0.6) l = Math.min(l, r + 0.36 * Math.acos(Math.min(1, c))); }
    cells[i] = cellOf(l, false);
  }
  fits[h] = { cells, slides: {}, ...(h === HOOD && { floor: 0.73 }) };
}

// ---------- hair: whole, tails marked
const hair = [], TAIL = {
  11: (q) => (q.lo[2] < -0.33 || q.hair < 0.5 ? 1 : 0),
  12: (q) => (q.hi[0] > 0.35 || (q.hair < 0.5 && q.lo[0] > 0) ? 1 : q.lo[0] < -0.35 || q.hair < 0.5 ? 2 : 0),
  14: (q) => (q.lo[1] > 1.09 ? 1 : 0),
  15: (q) => (q.lo[1] > 1.06 && q.hi[1] > 1.12 && Math.abs(q.lo[0] + q.hi[0]) > 0.1 ? (q.lo[0] > 0 ? 1 : 2) : 0),
  16: (q) => (q.lo[0] > 0.14 && q.n < 60 ? 1 : 0),
  19: (q) => (q.hair < 0.5 || (q.hi[2] < -0.15 && q.lo[1] < 0.8 && q.hi[1] > 1.05) ? 1 : 0),
};
for (let i = 0; i < 20; i++) {
  let g = join([parts.get(`hair_${two(i)}`), parts.get(`hair_${two(i)}_top`)], `hair_${two(i)}`);
  // the thin inner cap of the old file is what the scalp is now
  let p = pieces(g);
  const cap = p.list.map((q, c) => { if (q.hair < 0.5 || q.n > 180 || q.hi[1] - q.lo[1] < 0.1) return false; let far = 0; g.idx.forEach((v, k) => { if (p.of[Math.floor(k / 3)] === c) { const d = sub(g, v), r = Math.hypot(...d), az = Math.atan2(d[0], d[2]) / rad, el = Math.asin(d[1] / r) / rad; far = Math.max(far, r - scalpR(az, el)); } }); return far < 0.014; });
  g = filter(g, (t) => !cap[p.of[t]]);
  p = pieces(g);
  const tail = new Uint8Array(g.pos.length / 3);
  if (TAIL[i]) g.idx.forEach((v, k) => { tail[v] = TAIL[i](p.list[p.of[Math.floor(k / 3)]]); });
  g.tail = tail;
  hair.push(g);
  console.log(`hair ${i}: ${g.idx.length / 3} triangles, tails ${[1, 2].map((k) => g.idx.filter((v) => tail[v] === k).length / 3)}, caps dropped ${cap.filter(Boolean).length}`);
}

// ---------- where tails go
const tris = (g, keep = () => true) => { const o = []; for (let i = 0; i < g.idx.length; i += 3) if (keep(g.idx[i])) o.push([0, 1, 2].map((k) => { const v = g.idx[i + k] * 3; return [g.pos[v], g.pos[v + 1], g.pos[v + 2]]; })); return o; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cut = (p, q, [a, b, c]) => { const d = minus(q, p), e = minus(b, a), f = minus(c, a), h = cross(d, f), k = dot(e, h); if (Math.abs(k) < 1e-12) return false; const s = minus(p, a), u = dot(s, h) / k; if (u < 0 || u > 1) return false; const w = cross(s, e), v = dot(d, w) / k; if (v < 0 || u + v > 1) return false; const t = dot(f, w) / k; return t > 0 && t < 1; };
const box = (t) => [0, 1, 2].map((k) => [Math.min(t[0][k], t[1][k], t[2][k]), Math.max(t[0][k], t[1][k], t[2][k])]);
function touches(A, B) { let n = 0; const bb = B.map(box); for (const a of A) { const x = box(a); for (let j = 0; j < B.length; j++) { const y = bb[j]; if (x[0][0] > y[0][1] || x[0][1] < y[0][0] || x[1][0] > y[1][1] || x[1][1] < y[1][0] || x[2][0] > y[2][1] || x[2][1] < y[2][0]) continue; const b = B[j]; for (let k = 0; k < 3; k++) if (cut(a[k], a[(k + 1) % 3], b) || cut(b[k], b[(k + 1) % 3], a)) { n++; break; } } } return n; }
const rotX = (t) => [1, 0, 0, 0, Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t)], rotY = (t) => [Math.cos(t), 0, Math.sin(t), 0, 1, 0, -Math.sin(t), 0, Math.cos(t)], rotZ = (t) => [Math.cos(t), -Math.sin(t), 0, Math.sin(t), Math.cos(t), 0, 0, 0, 1];
const mm = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o.push(a[r * 3] * b[c] + a[r * 3 + 1] * b[c + 3] + a[r * 3 + 2] * b[c + 6]); return o; };
const app = (m, p) => [0, 1, 2].map((r) => m[r * 4] * p[0] + m[r * 4 + 1] * p[1] + m[r * 4 + 2] * p[2] + m[r * 4 + 3]);
/** turned round the head with everything on it (a bun) */
const turn = (R, out) => { const o = []; for (let r = 0; r < 3; r++) o.push(R[r * 3], R[r * 3 + 1], R[r * 3 + 2], CENTRE[r] - R[r * 3] * CENTRE[0] - R[r * 3 + 1] * CENTRE[1] - R[r * 3 + 2] * CENTRE[2] + (out?.[r] ?? 0)); return o; };
/** only its root travels round the head, it keeps hanging down (a tail) */
const hang = (R, root, out) => { const d = minus(root, CENTRE), q = [0, 1, 2].map((r) => R[r * 3] * d[0] + R[r * 3 + 1] * d[1] + R[r * 3 + 2] * d[2] + CENTRE[r] - root[r] + (out?.[r] ?? 0)); return [1, 0, 0, q[0], 0, 1, 0, q[1], 0, 0, 1, q[2]]; };
const steps = (a, b, s) => Array.from({ length: Math.floor((b - a) / s) + 1 }, (_, i) => a + i * s);
const MOVES = {
  11: () => steps(0, 104, 8).flatMap((t) => [0, 0.02, 0.045].map((d) => hang(rotX(-t * rad), [0, 1.1, -0.19], [0, 0, -d]))),
  12: (k) => steps(0, 120, 8).flatMap((t) => [0, 0.025, 0.05, 0.08].map((d) => hang(rotZ((k === 1 ? -t : t) * rad), [k === 1 ? 0.25 : -0.25, 1.05, -0.05], [k === 1 ? d : -d, 0, -d / 2]))),
  14: (k, h) => steps(h === 12 || h === 15 ? 48 : 0, 136, 8).flatMap((t) => [-0.03, -0.015, 0, 0.02, 0.04].filter((d) => t > 60 || d >= 0).map((d) => turn(rotX(-t * rad), [0, d * Math.cos(t * rad), -d * Math.sin(t * rad)]))),
  15: (k) => steps(0, 112, 8).flatMap((t) => [0, 30, 60].flatMap((y) => [0, 0.02, 0.04].map((d) => { const s = k === 1 ? 1 : -1; return turn(mm(rotY(s * y * rad), rotZ(-s * t * rad)), [s * d * Math.cos(y * rad), 0, -d * Math.sin(y * rad)]); }))),
  16: () => steps(0, 0.16, 0.02).flatMap((y) => [0, 0.02, 0.04].map((d) => [1, 0, 0, d, 0, 1, 0, -y, 0, 0, 1, -d])),
  19: () => steps(0, 104, 8).flatMap((t) => [0, 0.02, 0.045].map((d) => hang(rotX(-t * rad), [0, 1.08, -0.18], [0, 0, -d]))),
};
for (const i of Object.keys(TAIL)) for (const k of [1, 2]) {
  const T = tris(hair[i], (v) => hair[i].tail[v] === k);
  if (!T.length) continue;
  for (let h = 1; h < 20; h++) {
    if (h === HOOD) { (fits[h].slides[i] ??= {})[k] = []; continue; }
    const H = tris(hats[h]), shell = shellOf(hats[h], h), P = T.flatMap((t) => [...t, [0, 1, 2].map((a) => (t[0][a] + t[1][a] + t[2][a]) / 3)]);
    let best = null;
    for (const m of MOVES[i](k, h)) {
      let n = touches(T.map((t) => t.map((p) => app(m, p))), H);
      // under a hat that covers, a tail comes out below the brim, never through or above it
      if (covers(h) && (!best || n < best.n)) for (const p of P) { const d = minus(app(m, p), CENTRE), r = Math.hypot(...d); if (ray(shell, CENTRE, d.map((v) => v / r)) < r) n++; }
      if (!best || n < best.n) best = { n, m };
      if (!n) break;
    }
    if (best.n) console.log(`  hair ${i} tail ${k} still meets hat ${h} in ${best.n} places`);
    if (best.m.some((v, j) => Math.abs(v - (j % 5 ? 0 : 1)) > 1e-6)) ((fits[h].slides[i] ??= {})[k] = best.m.map((v) => +v.toFixed(4)));
  }
}

// ---------- what can be seen: the rest goes (the material draws both sides, so one layer is enough)
const body = parts.get("body_0");
scalp.tail = new Uint8Array(scalp.pos.length / 3);
const count = (g) => g.idx.length / 3, before = [hair, hats].map((l) => l.map((g) => g && count(g)));
let views = await scan({ body, scalp, hair, hats, fits, skull });
hair.forEach((g, i) => (hair[i] = filter(g, (k) => views[i].seen.has(k))));
for (let h = 1; h < 20; h++) hats[h] = filter(hats[h], (k) => views.some((v) => v.hat[h].has(k)));
// and the budget: 5,000 triangles for the largest outfit with everything on
const { MeshoptSimplifier } = await load("meshoptimizer");
await MeshoptSimplifier.ready;
function simplify(g, max) {
  if (count(g) <= max) return g;
  const n = g.pos.length / 3, attr = new Float32Array(n * 6);
  for (let i = 0; i < n; i++) attr.set([...g.nor.slice(i * 3, i * 3 + 3), g.uv[i * 2] * 50, g.col[i * 4 + 1], g.tail?.[i] ?? 0], i * 6);
  const [idx, err] = MeshoptSimplifier.simplifyWithAttributes(Uint32Array.from(g.idx), Float32Array.from(g.pos), 3, attr, 6, [0.3, 0.3, 0.3, 1, 1, 1], null, max * 3, 0.08, []);
  if (idx.length > max * 3) console.log(`  ${g.name} stops at ${idx.length / 3}`);
  worst = Math.max(worst, err);
  return filter({ ...g, idx: [...idx] }, () => true);
}
let worst = 0;
/** to the grid of the file, a third of a millimetre: what is checked is what is written */
const snap = (g) => { const k = (8 * scale) / 32767; g.pos = g.pos.map((v) => Math.round(v / k) * k); return g; };
for (const g of [scalp, parts.get("body_0"), parts.get("body_1")]) snap(g);
hair.forEach((g, i) => (hair[i] = snap(simplify(g, 745))));
for (let h = 1; h < 20; h++) {
  // the vine of the garland is as thin as it can be: only its flowers give
  const p = pieces(hats[h]), thin = (t) => h === 19 && p.list[p.of[t]].hi[0] - p.list[p.of[t]].lo[0] > 0.4, vine = filter(hats[h], thin);
  hats[h] = snap(clear(join([vine, simplify(filter(hats[h], (t) => !thin(t)), (covers(h) ? 440 : 400) - count(vine))], hats[h].name)));
}
console.log(`simplified, at most ${(worst * 100).toFixed(1)} % of the size off`);

// ---------- long flat triangles cut the corner at a brim: pull the hair around them in until nothing comes through
let jobs = Array.from({ length: 380 }, (_, n) => [n % 20, 1 + Math.floor(n / 20)]);
for (let round = 0; round < 8 && jobs.length; round++) {
  const res = await pierce({ body, scalp, hair, hats, fits, skull }, jobs), pull = new Map();
  res.forEach((r, n) => { for (const c of r.cells) (pull.get(jobs[n][1]) ?? pull.set(jobs[n][1], new Set()).get(jobs[n][1])).add(c); });
  console.log(`round ${round}: ${res.filter((r) => r.n).length} pairs come through, ${res.reduce((s, r) => s + r.n, 0)} pixels`);
  for (const [h, set] of pull) {
    const cells = fits[h].cells, less = new Map();
    for (const c of set) for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const e = Math.floor(c / AZ) + y; if (e < 0 || e >= EL) continue; const k = e * AZ + (((c % AZ) + x + AZ) % AZ); less.set(k, Math.max(less.get(k) ?? 0, x || y ? 0.004 : 0.007)); }
    for (const [k, d] of less) { const now = reachOf(cells[k]); cells[k] = cellOf(Math.max(reachOf(skull[k]) + 0.002, Math.min(now, 0.4) - d), false); }
  }
  jobs = jobs.filter((_, n) => res[n].cells.length);
}
views = await scan({ body, scalp, hair, hats, fits, skull });
console.log(before[0].map((n, i) => `hair ${i}: ${n} → ${count(hair[i])}`).join(", "));
console.log(before[1].map((n, i) => n && `hat ${i}: ${n} → ${count(hats[i])}`).join(", "));
hair.forEach((g) => g.tail.forEach((t, v) => (g.col[v * 4 + 2] = t / 4)));
const open = Array.from({ length: 20 }, (_, h) => Uint8Array.from({ length: AZ * EL }, (_, i) => (views.some((v) => v.open[h][i]) ? 1 : 0)));
for (let h = 1; h < 20; h++) {
  for (let i = 0; i < AZ * EL; i++) {
    const a = i % AZ, e = Math.floor(i / AZ);
    let clear = true;
    for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) { const f = e + y; if (f >= 0 && f < EL && open[h][f * AZ + ((a + x + AZ) % AZ)]) clear = false; }
    if (clear && e > EL / 3) fits[h].cells[i] |= 128;
  }
}

// ---------- write
const buffer = doc.getRoot().listBuffers()[0], root = doc.getRoot(), nodes = new Map(root.listNodes().map((n) => [n.getName(), n]));
const TYPES = { pos: ["POSITION", "VEC3", Int16Array, 32767], nor: ["NORMAL", "VEC3", Int8Array, 127], uv: ["TEXCOORD_0", "VEC2", Uint16Array, 65535], col: ["COLOR_0", "VEC4", Uint8Array, 255], joints: ["JOINTS_0", "VEC4", Uint8Array, 0], weights: ["WEIGHTS_0", "VEC4", Uint8Array, 255] };
const prim = (g, like) => {
  const p = doc.createPrimitive().setMaterial(like.getMaterial());
  for (const [k] of KEYS) { const [name, type, T, z] = TYPES[k]; if (k === "pos" && g.pos.some((v) => Math.abs(v) > scale)) throw new Error(`${g.name} is larger than the file can hold`); const a = T.from(g[k], (v) => (z ? Math.round((k === "pos" ? v / scale : v) * z) : v)); p.setAttribute(name, doc.createAccessor().setType(type).setArray(a).setNormalized(z > 0).setBuffer(buffer)); }
  return p.setIndices(doc.createAccessor().setType("SCALAR").setArray(Uint16Array.from(g.idx)).setBuffer(buffer));
};
const put = (name, g) => { const n = nodes.get(name), m = n.getMesh(), old = m.listPrimitives()[0]; m.addPrimitive(prim(g, old)); m.removePrimitive(old); old.dispose(); };
for (const b of ["body_0", "body_1"]) put(b, parts.get(b));
hair.forEach((g, i) => { put(`hair_${two(i)}`, g); const n = nodes.get(`hair_${two(i)}_top`); n.getMesh().dispose(); n.dispose(); });
for (let h = 1; h < 20; h++) { put(`hat_${two(h)}`, hats[h]); nodes.get(`hat_${two(h)}`).setExtras({ covers: covers(h) }); }
const like = nodes.get("body_0");
{ const m = doc.createMesh("scalp").addPrimitive(prim(scalp, like.getMesh().listPrimitives()[0])); nodes.get("Rig").addChild(doc.createNode("scalp").setMesh(m).setSkin(like.getSkin())); }
for (const s of ["", "_f"]) put(`eyes_dizzy${s}`, dizzyEyes(parts, headOnly, HEAD, s));
put("mouth_dazed", dazedMouth(parts, headOnly, HEAD));

const { prune, dedup, reorder } = await load("@gltf-transform/functions"), { MeshoptEncoder } = await load("meshoptimizer");
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) { const a = p.getAttribute("POSITION"); a.setArray(a.getArray().map((v) => Math.max(-32760, Math.min(32760, Math.round(v / 8) * 8)))); }
await doc.transform(dedup(), prune({ keepLeaves: true, keepAttributes: true }), reorder({ encoder: MeshoptEncoder, target: "size" }));
await (await gltfIO()).write(path(OUT, "avatar.glb"), doc);
slim(path(OUT, "avatar.glb"));
// moves.glb wins over clips.glb: what it replaces need not be downloaded
{
  const io = await gltfIO(), clips = await io.read(path(ROOT, "assets/3d/src/clips-p11.glb")), moves = new Set((await io.read(path(OUT, "moves.glb"))).getRoot().listAnimations().map((a) => a.getName()));
  for (const a of clips.getRoot().listAnimations()) if (moves.has(a.getName())) { for (const x of [...a.listSamplers(), ...a.listChannels()]) x.dispose(); a.dispose(); }
  await clips.transform(prune({ keepLeaves: true }));
  await io.write(path(OUT, "clips.glb"), clips);
  slim(path(OUT, "clips.glb"));
}
const b64 = (a) => Buffer.from(a).toString("base64");
writeFileSync(path(OUT, "hats.json"), JSON.stringify({ skull: b64(skull), hats: Object.fromEntries(fits.flatMap((f, h) => (f ? [[two(h), { cells: b64(f.cells), ...(f.floor && { floor: f.floor }), slides: Object.fromEntries(Object.entries(f.slides).map(([i, s]) => [two(i), s])) }]] : []))) }));
console.log(`scalp ${scalp.idx.length / 3}, body ${body.idx.length / 3} triangles`);
