/**
 * What one sees through the wall of a cup, as relief on the unrolled wall: rays go straight in from every point of the wall, hit a
 * topping or get lost in the tea. Two atlases, one strip per topping: colour + how clearly it is seen (a), and normal + gloss.
 * A topping touches the wall from within by construction, so it can neither stick out nor leave a gap.
 * A third picture holds the line where each cream meets the tea (signed distance, r g b) and the crumbs of the cookie (a).
 */
import { S } from "./geo.mjs";
import { DENSE, EDGE, REP, SPAN, TEX } from "../../../apps/web/src/three/tea/shape.ts";
const rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
const rgb = (c) => [1, 3, 5].map((i) => (parseInt(c.slice(i, i + 2), 16) / 255) ** 2.2);
const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), st = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const PX = SPAN / TEX.w;
const turn = (a, b, c) => { const [ca, sa, cb, sb, cc, sc] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]; const m = [[cb * cc, -cb * sc, sb], [ca * sc + sa * sb * cc, ca * cc - sa * sb * sc, -sa * cb], [sa * sc - ca * sb * cc, sa * cc + ca * sb * sc, ca * cb]]; return (p) => [0, 1, 2].map((j) => m[0][j] * p[0] + m[1][j] * p[1] + m[2][j] * p[2]); };
/** moves a piece until its nearest point lies just behind the wall */
const press = (o, gap) => { let near = 1; for (let x = -o.rad; x <= o.rad; x += o.rad / 9) for (let y = -o.rad; y <= o.rad; y += o.rad / 9) { let z = -o.rad * 1.5, d = 1; for (let i = 0; i < 40 && z < o.rad; i++) { d = o.f([x, y, z]); if (d < 1e-3) break; z += d; } if (d < 1e-3) near = Math.min(near, z); } o.c[2] = gap - near; return o; };

/** pieces of one topping for heights 0 … REP; they are repeated upwards */
export const CELLS = [
  function pearls() {
    const R = rnd(11), out = [], n = 16, r = 0.073, dark = rgb("#1b0c08"), warm = rgb("#6b301a");
    for (let row = 0; row < 4; row++) for (let k = 0; k < n; k++) {
      const q = r * (0.95 + R() * 0.07);
      out.push(press({ c: [((k + (row % 2) * 0.5 + (R() - 0.5) * 0.08) / n) * SPAN, (row + 0.5) * REP / 4 + (R() - 0.5) * 0.012, 0], rad: q, gloss: 1, f: (p) => Math.hypot(...p) - q, col: (p, N) => mix(dark, warm, st(0.35, 1, 1 + N[2]) * 0.5 + st(0.2, -0.9, N[1]) * 0.35) }, 0.002 + R() * 0.008));
    }
    return out;
  },
  function pudding() {
    const R = rnd(5), out = [], body = rgb("#ffbf2e"), light = rgb("#ffdc74"), car = rgb("#7c3208"), car2 = rgb("#b65c14");
    for (let row = 0; row < 2; row++) for (let k = 0; k < 8; k++) {
      const m = turn((R() - 0.5) * 0.3, (R() - 0.5) * 0.5, (R() - 0.5) * 0.42), b = [0.131, 0.1, 0.08], w = R() * 6;
      out.push(press({ c: [((k + row * 0.5 + (R() - 0.5) * 0.12) / 8) * SPAN, (row + 0.5) * REP / 2 + (R() - 0.5) * 0.02, 0], rad: 0.17, gloss: 0.85, f: (p) => S.box(m(p), b, 0.036),
        col: (p) => { const q = m(p), e = 0.042 + Math.sin(q[0] * 30 + w) * 0.01; return mix(mix(body, light, st(-0.1, 0.04, q[1])), mix(car2, car, st(e, e + 0.03, q[1])), st(e - 0.004, e + 0.004, q[1])); } }, 0.002 + R() * 0.01));
    }
    return out;
  },
  function jelly() {
    const R = rnd(23), out = [], C = ["#19b4e6", "#ff4f9a", "#86d62c"].map(rgb), L = ["#a8efff", "#ffc0dc", "#e0ff9a"].map(rgb);
    for (let row = 0; row < 3; row++) for (let k = 0; k < 12; k++) {
      const m = turn(R() * 0.9 - 0.45, R() * 0.9 - 0.45, R() * 1.5), h = 0.061, i = (k + row * 2) % 3;
      out.push(press({ c: [((k + (row % 2) * 0.5 + (R() - 0.5) * 0.14) / 12) * SPAN, (row + 0.5) * REP / 3 + (R() - 0.5) * 0.02, 0], rad: 0.125, gloss: 1, f: (p) => S.box(m(p), [h, h, h], 0.017),
        // light comes in at the upper left and leaves at the lower right: that side glows, and so do the edges
        col: (p) => { const q = m(p).map((x) => Math.abs(x) / h).sort(), edge = st(0.72, 0.98, q[1]), glow = st(-0.1, 0.13, p[0] - p[1]); return mix(C[i], L[i], Math.min(1, edge * 0.55 + glow * 0.6)); } }, 0.002 + R() * 0.01));
    }
    return out;
  },
  function berries() {
    const R = rnd(41), out = [], red = rgb("#d3121f"), flesh = rgb("#f2525a"), pale = rgb("#ffc9c2"), core = rgb("#fff3ea");
    const two = (x, y) => S.capsule([x, y, 0], [0.04, 0.038, 0], [0, -0.084, 0], 0.08, 0.034), out2 = (q) => S.join(two(q[0], q[1]), two(-q[0], q[1]), 0.02);
    for (let row = 0; row < 2; row++) for (let k = 0; k < 8; k++) {
      const m = turn((R() - 0.5) * 0.22, (R() - 0.5) * 0.3, (R() < 0.5 ? 0 : Math.PI) + (R() - 0.5) * 1), o2 = out2;
      out.push(press({ c: [((k + row * 0.5 + (R() - 0.5) * 0.1) / 8) * SPAN, (row + 0.5) * REP / 2 + (R() - 0.5) * 0.02, 0], rad: 0.19, gloss: 0.8, f: (p) => { const q = m(p); return S.slab(o2(q), q[2], 0.03, 0.02); },
        col: (p) => { const q = m(p), d = -o2(q), ray = Math.sin(Math.atan2(q[0], q[1] + 0.01) * 18), h = S.capsule([q[0], q[1], 0], [0, 0.028, 0], [0, -0.045, 0], 0.03, 0.012); let c = mix(red, flesh, st(0.012, 0.03, d)); c = mix(c, pale, st(0.028, 0.07, d + ray * 0.003)); return mix(c, core, st(0.014, -0.004, h)); } }, 0.002 + R() * 0.006));
    }
    return out;
  },
];
/** how high a heap reaches, by place round the cup */
const HEAP = [(x) => 0.4 + 0.05 * Math.sin(x * 2.6) + 0.03 * Math.sin(x * 7.8 + 1), () => 0.56, (x) => 0.5 + 0.05 * Math.sin(x * 2.6 + 2), () => 0.58];

export function strips() {
  const W = TEX.w, H = TEX.h, color = new Uint8Array(W * H * TOPS() * 4), relief = new Uint8Array(W * H * TOPS() * 3);
  CELLS.forEach((cell, s) => {
    const base = cell(), all = [];
    for (let up = -1; up < 3; up++) for (const o of base) { const y = o.c[1] + up * REP; if (y < 0 && up < 0 && y < -0.14) continue; if (up >= 0 && y > HEAP[s](o.c[0]) ) continue; if (up < 0 && s % 2) continue; all.push({ ...o, c: [o.c[0], y, o.c[2]] }); }
    const sorted = all;
    for (let x = 0; x < W; x++) {
      const wx = (x + 0.5) * PX, near = [];
      for (const o of sorted) { let dx = wx - o.c[0]; dx -= Math.round(dx / SPAN) * SPAN; if (Math.abs(dx) < o.rad + 0.03) near.push([o, dx]); }
      for (let y = 0; y < H; y++) {
        const wy = (y + 0.5) * PX, here = near.filter(([o]) => Math.abs(wy - o.c[1]) < o.rad + 0.03);
        const field = (px, py, pz) => { let d = 1, w = null; for (const [o, dx] of here) { const v = o.f([dx + px, wy + py - o.c[1], pz - o.c[2]]); if (v < d) { d = v; w = o; } } return [d, w]; };
        let z = 0, d = 1, who = null;
        for (let i = 0; i < 60 && z < 0.2; i++) { [d, who] = field(0, 0, z); if (d < 4e-4) break; z += d * 0.95; }
        const at = ((H - 1 - y) + H * s) * W + x; // pictures are stored top down
        let c = [0, 0, 0], a = 0, n = [0, 0, -1], g = 0;
        if (d < 4e-4) {
          const e = 1e-3, q = [field(e, 0, z)[0] - field(-e, 0, z)[0], field(0, e, z)[0] - field(0, -e, z)[0], field(0, 0, z + e)[0] - field(0, 0, z - e)[0]], l = Math.hypot(...q) || 1;
          n = q.map((v) => v / l);
          let ao = 1; for (const t of [0.015, 0.035, 0.06]) ao -= Math.max(0, t - field(n[0] * t, n[1] * t, z + n[2] * t)[0]) * (0.28 / t) * 0.9;
          const dx = near.find(([o]) => o === who)[1];
          c = who.col([dx, wy - who.c[1], z - who.c[2]], n).map((v) => v * (0.45 + 0.55 * Math.max(0, ao)));
          a = (1 - st(0.012, 0.1, z)) * 0.985 + 0.015; g = who.gloss;
        }
        color.set([...c.map((v) => Math.round(255 * Math.min(1, v) ** (1 / 2.2))), Math.round(a * 255)], at * 4);
        relief.set([Math.round((n[0] * 0.5 + 0.5) * 255), Math.round((n[1] * 0.5 + 0.5) * 255), Math.round(g * 255)], at * 3);
      }
    }
    // clear tea takes the colour of its neighbours, so that small copies get no dark rims
    for (let pass = 0; pass < 24; pass++) { const old = color.slice(); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = ((y + H * s) * W + x) * 4; if (old[i + 3]) continue; const sum = [0, 0, 0]; let m = 0; for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const Y = y + dy; if (Y < 0 || Y >= H) continue; const j = ((Y + H * s) * W + ((x + dx + W) % W)) * 4; if (old[j] + old[j + 1] + old[j + 2]) { for (let q = 0; q < 3; q++) sum[q] += old[j + q]; m++; } } if (m) for (let q = 0; q < 3; q++) color[i + q] = sum[q] / m; } }
  });
  return { w: W, h: H * TOPS(), color, relief };
}
const TOPS = () => CELLS.length;

export function edges() {
  const { w, h, from, to, range } = EDGE, out = new Uint8Array(w * h * 4), q = SPAN / w, R = rnd(77);
  const drips = (n, r, len, jitter) => Array.from({ length: n }, (_, k) => ({ x: ((k + (R() - 0.5) * jitter) / n) * SPAN, r: r[0] + R() * (r[1] - r[0]), l: len[0] + R() ** 1.3 * (len[1] - len[0]) }));
  const D = [drips(10, [0.042, 0.066], [0.03, 0.27], 0.5), drips(11, [0.05, 0.08], [0, 0.1], 0.5), drips(9, [0.07, 0.11], [0, 0.05], 0.4)];
  const crumbs = Array.from({ length: 150 }, () => { const y = 0.005 + 0.24 * R() ** 1.5, r = 0.007 + R() ** 1.6 * 0.024; return { x: R() * SPAN, y, r, a: R() * 3, s: 0.6 + R() * 0.4 }; });
  const wrap = (d) => d - Math.round(d / SPAN) * SPAN;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const X = (x + 0.5) * q, Y = from + ((y + 0.5) / h) * (to - from), i = ((h - 1 - y) * w + x) * 4;
    D.forEach((list, c) => { let d = 0.012 - Y; for (const o of list) { const dx = wrap(X - o.x), v = Math.hypot(dx, Y < -o.l ? Y + o.l : 0) - o.r; d = S.join(d, Math.max(v, Y - 0.1), 0.055); } out[i + c] = Math.round(255 * Math.min(1, Math.max(0, 0.5 - (d / range) * 0.5))); });
    let m = 1; for (const o of crumbs) { const dx = wrap(X - o.x), dy = Y - o.y, ca = Math.cos(o.a), sa = Math.sin(o.a), u = Math.abs(dx * ca + dy * sa), v = Math.abs(dy * ca - dx * sa) / o.s; m = Math.min(m, Math.max(u, v, (u + v) * 0.78) - o.r); }
    out[i + 3] = Math.round(255 * Math.min(1, Math.max(0, 0.5 - m / 0.012)));
  }
  return { w, h, edge: out };
}
