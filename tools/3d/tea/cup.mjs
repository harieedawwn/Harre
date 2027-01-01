/** The parts of a cup, in the measures of three/tea/shape.ts. */
import { ball, blob, Kit, KIND, lathe, S, tube, weld } from "./geo.mjs";
import * as C from "../../../apps/web/src/three/tea/shape.ts";
const SEG = 36, rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;

/** the liquid: a wall (x, z on the unit circle, y = 0 … 1 of its height) and a lid; the shader gives it radius and level */
export function body() {
  const k = new Kit(), rows = [0, 0.03, 0.075, 0.5, 1], cols = SEG + 1;
  rows.forEach((v) => { for (let j = 0; j < cols; j++) { const a = (j / SEG) * 2 * Math.PI; k.vert([Math.sin(a), v, Math.cos(a)], [Math.sin(a), 0, Math.cos(a)], { kind: KIND.wall, gloss: 0.6 }); } });
  for (let i = 0; i < rows.length - 1; i++) for (let j = 0; j < SEG; j++) { const a = i * cols + j; k.tri(a, a + 1, a + cols).tri(a + 1, a + cols + 1, a + cols); }
  const disc = [1, 0.9, 0.5].map((r) => { const b = k.p.length / 3; for (let j = 0; j < cols; j++) { const a = (j / SEG) * 2 * Math.PI; k.vert([Math.sin(a) * r, 1, Math.cos(a) * r], [0, 1, 0], { kind: KIND.top, gloss: 0.6 }); } return b; }), mid = k.vert([0, 1, 0], [0, 1, 0], { kind: KIND.top, gloss: 0.6 });
  for (let i = 0; i < 2; i++) for (let j = 0; j < SEG; j++) k.tri(disc[i] + j, disc[i] + j + 1, disc[i + 1] + j).tri(disc[i] + j + 1, disc[i + 1] + j + 1, disc[i + 1] + j);
  for (let j = 0; j < SEG; j++) k.tri(disc[2] + j, disc[2] + j + 1, mid);
  return k;
}
/** the plastic: far wall first, then the near one, then the rim, always drawn in this order (kind 0, 1, 2) */
export function glass() {
  const k = new Kit(), ys = [0, 0.02, C.FLOOR + 0.03, C.H];
  const far = lathe([0, C.FLOOR + 0.03, C.H].map((y) => [C.inner(y), y]), SEG, { kind: 0 }); for (let j = 0; j < far.n.length; j++) far.n[j] *= -1;
  k.add(far).add(lathe(ys.map((y) => [C.outer(y), y]), SEG, { kind: 1 }));
  const r = C.outer(C.H) + 0.002, q = 0.013; k.add(lathe([[0.4, -1], [1, 0.2], [-0.6, 1]].map(([x, y]) => [r + x * q, C.H + y * q]), SEG, { kind: 2 }));
  return k;
}
/** ring of the lid and the straw through the cream */
export function lid() {
  const k = new Kit(), R = C.outer(C.H), y = C.H - 0.045, white = { color: "#ffffff", gloss: 0.75, sss: 0.4 };
  k.add(lathe([[C.OPEN + 0.003, C.H - 0.02], [C.OPEN, C.H + 0.034], [C.OPEN + 0.014, C.H + 0.05], [R + 0.016, C.H + 0.05], [R + 0.035, C.H + 0.03], [R + 0.034, y]].reverse(), SEG, white));
  return k;
}
export const straw = () => tube([C.STRAW.foot, C.STRAW.top], C.STRAW.r, 12, { color: "#ffffff", kind: KIND.theme, gloss: 0.8, cap: 1, flat: 0.25 });

function domeOf(c, bump) {
  const pr = [1, 0.88, 0.66, 0.35, 0].map((q) => [q * (C.inner(C.CREAM) - 0.001), C.dome(q * C.inner(C.CREAM))]);
  const k = lathe(pr, 26, { color: C.CREAM_COLORS[c], gloss: [0.75, 0.5, 0.45][c], sss: 0.55 });
  if (bump) { for (let j = 0; j < k.p.length / 3; j++) { const x = k.p[j * 3], z = k.p[j * 3 + 2], r = Math.hypot(x, z), a = Math.atan2(x, z); k.p[j * 3 + 1] += bump * Math.sin(a * 3 + r * 6) * Math.min(1, r * 8) * Math.max(0, 1 - (r / 0.4) ** 4); } weld(k); }
  return k;
}
const pop = { kind: KIND.pop };
export const TOPPERS = [
  function wedge() {
    const V = [[-0.265, 0.02], [0.235, 0.02], [0.235, 0.33]], holes = [[0.13, 0.13, 0.11, 0.062], [0.0, 0.085, 0.115, 0.04], [0.2, 0.25, 0.1, 0.036], [0.235, 0.12, -0.02, 0.05], [0.1, 0.1, -0.11, 0.055]];
    const f = (p) => { let d = S.slab(S.poly(p[0], p[1], V) - 0.012, p[2], 0.118, 0.032); for (const h of holes) d = S.cut(d, S.sphere(p, h, h[3]), 0.016); return d; };
    const k = blob(f, [-0.34, -0.05, -0.16], [0.3, 0.4, 0.16], 0.011, 560, { ...pop, gloss: 0.6, sss: 0.5, color: (p) => (holes.some((h) => Math.hypot(p[0] - h[0], p[1] - h[1], p[2] - h[2]) < h[3] + 0.006) ? "#e99a10" : "#ffb81c") });
    return new Kit().add(k, { at: [0.0, C.CREAM + 0.135, 0.06], turn: [-0.06, 0.1, 0.05] });
  },
  function cookie() {
    const dark = { ...pop, color: "#5a382b", gloss: 0.3 }, R = 0.235, n = 26, disc = (z, s) => {
      const wave = (a, y, i) => (i >= 1 && i <= 2 ? 1 + 0.018 * Math.cos(a * 13) : 1);
      const d = lathe(s < 0 ? [[R * 0.9, -0.022], [R, -0.004], [R * 0.93, 0.028], [0, 0.028]] : [[R * 0.9, -0.022], [R, -0.012], [R, 0.014], [R * 0.93, 0.028], [R * 0.8, 0.028], [R * 0.76, 0.018], [R * 0.44, 0.018], [R * 0.4, 0.029], [0, 0.031]], n, { ...dark, wave });
      for (let j = 0; j < d.m.length / 4; j++) { const r = Math.hypot(d.p[j * 3], d.p[j * 3 + 2]); if (r > R * 0.42 && r < R * 0.79 && d.p[j * 3 + 1] > 0.015) [0.24, 0.14, 0.105].forEach((v, q) => (d.c[j * 3 + q] = v)); }
      return new Kit().add(weld(d), { turn: [s * Math.PI / 2, 0, 0], at: [0, 0, z] });
    };
    const k = new Kit().add(disc(0.045, 1)).add(disc(-0.045, -1)).add(new Kit().add(lathe([[R * 0.9, -0.03], [R * 0.93, 0], [R * 0.9, 0.03]], 22, { ...pop, color: "#fffaf0", gloss: 0.5, sss: 0.4 }), { turn: [Math.PI / 2, 0, 0] }));
    return new Kit().add(k, { at: [-0.045, C.CREAM + 0.335, 0.055], turn: [-0.16, -0.42, 0.06] });
  },
  function swirl() {
    const pts = [], n = 90, turns = 3.15; for (let i = 0; i <= n; i++) { const t = i / n, d = 0.168 * (1 - t) ** 0.72, a = t * turns * 2 * Math.PI + 0.6; pts.push([Math.sin(a) * d, 0.055 + 0.43 * t ** 0.94, Math.cos(a) * d, 0.1 * (1 - t) ** 0.62 + 0.012]); }
    const f = (p) => { let d = 9; for (const q of pts) { const v = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) - q[3]; if (v < d) d = v; } return Math.max(S.join(d, S.ell(p, [0, 0.03, 0], [0.2, 0.1, 0.2]), 0.03), -p[1] - 0.02); };
    const k = blob(f, [-0.33, -0.06, -0.33], [0.33, 0.56, 0.33], 0.016, 860, { ...pop, gloss: 0.45, sss: 0.6, color: (p) => "#fffefb" });
    return new Kit().add(k, { at: [-0.055, C.CREAM + 0.15, 0.05] });
  },
];
function crumbs() {
  const R = rnd(9), k = new Kit(); let n = 0;
  for (let i = 0; i < 60 && n < 8; i++) {
    const a = i * 2.399963 + R(), r = 0.13 + 0.2 * R(), x = Math.sin(a) * r, z = Math.cos(a) * r, s = 0.026 + R() * 0.02;
    if (Math.hypot(x - 0.235, z + 0.215) < 0.05 + s * 1.8 || (Math.abs(z - 0.03) < 0.09 + s && Math.abs(x) < 0.25)) continue;
    k.add(ball(1, 6, { rows: 3, color: R() < 0.5 ? "#35211b" : "#4a3026", gloss: 0.25 }), { at: [x, C.dome(r) + s * 0.25, z], scale: [s, s * 0.8, s * 1.15], turn: [R(), R() * 3, R()] }); n++;
  }
  return k;
}
export const covers = () => [0, 1, 2].map((c) => { const k = new Kit().add(domeOf(c, [0.008, 0.012, 0.006][c])); if (c === 1) k.add(crumbs()); return k.add(TOPPERS[c]()); });
