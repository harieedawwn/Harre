/** The caught face: two raised spirals on pale eyeballs and a crooked, tired mouth. Used by fix-avatar.mjs. */
import { KEYS, ray } from "./head-lib.mjs";
const DARK = [0.039, 0.008], WHITE = [0.008, 0.008], LIP = [0.07, 0.008];
const empty = (name) => { const g = { name, idx: [] }; for (const [k] of KEYS) g[k] = []; return g; };
/** the face at (x, y): its depth and the direction it looks */
const skinAt = (head) => {
  const z = (x, y) => { const t = ray(head, [x, y, 0.5], [0, 0, -1]); return 0.5 - t; };
  return (x, y) => { const e = 0.012, p = z(x, y), n = [z(x - e, y) - z(x + e, y), z(x, y - e) - z(x, y + e), 2 * e], l = Math.hypot(...n); return { p: [x, y, p], n: n.map((v) => v / l) }; };
};
const push = (g, bone, p, n, uv, red) => { g.pos.push(...p); g.nor.push(...n); g.uv.push(...uv); g.col.push(red, 0, 0, 1); g.joints.push(bone, 0, 0, 0); g.weights.push(1, 0, 0, 0); return g.pos.length / 3 - 1; };
const add = (a, b, k) => a.map((v, i) => v + b[i] * k);
/** a rope lying on a surface: a ridge, closed at the ends */
function rope(g, bone, line, r, high, uv, red) {
  let last = null;
  line.forEach((q, i) => {
    const a = line[Math.max(0, i - 1)].p, b = line[Math.min(line.length - 1, i + 1)].p, d = b.map((v, k) => v - a[k]), l = Math.hypot(...d);
    const s = [d[1] * q.n[2] - d[2] * q.n[1], d[2] * q.n[0] - d[0] * q.n[2], d[0] * q.n[1] - d[1] * q.n[0]].map((v) => v / l), k = i === 0 || i === line.length - 1 ? 0.55 : 1;
    const ring = [[-1, -0.0015, -0.8], [0, high, 0], [1, -0.0015, 0.8]].map(([w, h, t]) => { const n = add(q.n.map((v) => v * Math.sqrt(1 - t * t)), s, t); return push(g, bone, add(add(q.p, s, w * r * k), q.n, h), n, uv, red); });
    if (last) for (let j = 0; j < 2; j++) g.idx.push(last[j], ring[j + 1], ring[j], last[j], last[j + 1], ring[j + 1]);
    if (i === 0) g.idx.push(ring[0], ring[1], ring[2]); else if (i === line.length - 1) g.idx.push(ring[0], ring[2], ring[1]);
    last = ring;
  });
}
export function dizzyEyes(parts, head, bone, girl) {
  const g = empty(`eyes_dizzy${girl}`), at = skinAt(head), R = 0.047, N = 28;
  for (const side of [1, -1]) {
    const cx = side * 0.094, cy = 0.832, mid = at(cx, cy), dome = (x, y) => { const q = at(x, y), d = Math.hypot(x - cx, y - cy) / R; return { p: add(q.p, q.n, 0.0065 * Math.sqrt(Math.max(0, 1 - d * d)) + 0.0005), n: q.n }; };
    // the eyeball: flat, pale, buried at its edge
    const c = push(g, bone, dome(cx, cy).p, mid.n, WHITE, 0), rings = [1].map((k) => Array.from({ length: 16 }, (_, i) => { const a = (i / 16) * Math.PI * 2, q = dome(cx + Math.cos(a) * R * k * 1.05, cy + Math.sin(a) * R * k * 1.05); return push(g, bone, k === 1 ? add(q.p, q.n, -0.002) : q.p, q.n, WHITE, 0); }));
    for (let i = 0; i < 16; i++) g.idx.push(c, rings[0][i], rings[0][(i + 1) % 16]);
    // both turn the same way, as real dizziness does in cartoons
    const line = Array.from({ length: N }, (_, i) => { const t = Math.sqrt(i / (N - 1)), a = t * Math.PI * 4.3 + 0.6, r = 0.002 + t * (R - 0.0065); return dome(cx + Math.cos(a) * r, cy + Math.sin(a) * r); });
    rope(g, bone, line, 0.0054, 0.0055, DARK, 0);
  }
  return g;
}
export function dazedMouth(parts, head, bone) {
  const g = empty("mouth_dazed"), at = skinAt(head);
  // flat on one side, lifted and wobbling on the other
  rope(g, bone, Array.from({ length: 19 }, (_, i) => { const t = i / 18; return at(-0.04 + t * 0.084, 0.752 + 0.0075 * Math.sin(t * Math.PI * 3.1) * (0.5 + t * 0.6) + 0.012 * t * t); }), 0.0046, 0.006, LIP, 1);
  return g;
}
