/**
 * Stand-in vinyl kids, modelled in code on the KayKit skeleton, until P11's avatar.glb exists.
 * One merged skinned geometry per avatar, ten colour slots, face drawn from the atlas. Units: rig units (scale 0.52).
 */
import * as THREE from "three";

/** slot indexes into the avatar material's palette */
export const SLOT = { skin: 0, hair: 1, top: 2, topTrim: 3, bottom: 4, shoe: 5, sole: 6, accent: 7, hat: 8, white: 9 } as const;

type W = [string, number][];
interface Part {
  p: number[];
  n: number[];
  idx: number[];
  slot: number;
  w: (x: number, y: number, z: number) => W;
  face?: (x: number, y: number, z: number) => [number, number, number];
}

const one = (b: string) => (): W => [[b, 1]];
const sm = (a: number, b: number, x: number) => {
  const k = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return k * k * (3 - 2 * k);
};
const mixW = (a: string, b: string, k: number): W => (k <= 0 ? [[a, 1]] : k >= 1 ? [[b, 1]] : [[a, 1 - k], [b, k]]);
/** torso column: hips → spine → chest */
const torsoW = (_x: number, y: number): W => (y < 0.79 ? mixW("hips", "spine", sm(0.5, 0.72, y)) : mixW("spine", "chest", sm(0.84, 1.04, y)));
const armW = (s: "l" | "r") => (x: number): W => {
  const a = Math.abs(x);
  if (a < 0.3) return mixW("chest", `upperarm.${s}`, sm(0.17, 0.28, a));
  if (a < 0.6) return mixW(`upperarm.${s}`, `lowerarm.${s}`, sm(0.4, 0.51, a));
  return mixW(`lowerarm.${s}`, `hand.${s}`, sm(0.7, 0.8, a));
};
const legW = (s: "l" | "r") => (_x: number, y: number): W => (y > 0.4 ? mixW(`upperleg.${s}`, "hips", sm(0.47, 0.6, y)) : mixW(`lowerleg.${s}`, `upperleg.${s}`, sm(0.24, 0.34, y)));

// ---------- shapes ----------
/** closed grid surface f(u, v), u around, v from one pole to the other */
function surface(nu: number, nv: number, f: (u: number, v: number) => [number, number, number], slot: number, w: Part["w"], keep?: (u: number, v: number) => boolean): Part {
  const p: number[] = [];
  const idx: number[] = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) p.push(...f(i === nu ? 0 : i / nu, j / nv));
  // rows that collapse to a point (poles) make no triangles
  const e1 = new THREE.Vector3();
  const e2 = new THREE.Vector3();
  const at = (v: THREE.Vector3, i: number, o: number) => v.set(p[i * 3]! - p[o * 3]!, p[i * 3 + 1]! - p[o * 3 + 1]!, p[i * 3 + 2]! - p[o * 3 + 2]!);
  const solid = (a: number, b: number, c: number) => at(e1, b, a).cross(at(e2, c, a)).lengthSq() > 1e-11;
  for (let j = 0; j < nv; j++)
    for (let i = 0; i < nu; i++) {
      if (keep && !keep((i + 0.5) / nu, (j + 0.5) / nv)) continue;
      const a = j * (nu + 1) + i;
      const b = a + nu + 1;
      if (solid(a, b, a + 1)) idx.push(a, b, a + 1);
      if (solid(a + 1, b, b + 1)) idx.push(a + 1, b, b + 1);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const n = g.getAttribute("normal").array as Float32Array;
  // weld the seam's normals
  for (let j = 0; j <= nv; j++) {
    const a = j * (nu + 1) * 3;
    const b = a + nu * 3;
    const v = new THREE.Vector3(n[a]! + n[b]!, n[a + 1]! + n[b + 1]!, n[a + 2]! + n[b + 2]!).normalize();
    n.set([v.x, v.y, v.z], a);
    n.set([v.x, v.y, v.z], b);
  }
  return { p, n: [...n], idx, slot, w };
}
const TAU = Math.PI * 2;
/** direction on the unit sphere; v 0 = top, u 0 = front (+Z), going to +X */
const dir = (u: number, v: number): [number, number, number] => {
  const a = u * TAU;
  const t = v * Math.PI;
  return [Math.sin(a) * Math.sin(t), Math.cos(t), Math.cos(a) * Math.sin(t)];
};
const HEAD = { x: 0, y: 1.665, z: 0.015, rx: 0.5, ry: 0.455, rz: 0.455 };
const SQ = 2.45; // roundness of the head: 2 = ball, higher = squarer
const headPoint = (u: number, v: number, k = 1): [number, number, number] => {
  const d = dir(u, v);
  const l = (Math.abs(d[0]) ** SQ + Math.abs(d[1]) ** SQ + Math.abs(d[2]) ** SQ) ** (-1 / SQ) * k;
  // cheeks wider than the crown
  const y = d[1] * l;
  const c = 1 + 0.05 * sm(0.25, -0.55, y) - 0.07 * sm(-0.55, -1, y);
  return [HEAD.x + d[0] * l * HEAD.rx * c, HEAD.y + y * HEAD.ry, HEAD.z + d[2] * l * HEAD.rz * c];
};
const ball = (x: number, y: number, z: number, rx: number, ry: number, rz: number, slot: number, w: Part["w"], nu = 12, nv = 8, rot?: THREE.Euler): Part => {
  const v3 = new THREE.Vector3();
  nu = Math.max(6, Math.round(nu * 0.8));
  nv = Math.max(4, Math.round(nv * 0.75));
  return surface(nu, nv, (u, v) => {
    const d = dir(u, v);
    v3.set(d[0] * rx, d[1] * ry, d[2] * rz);
    if (rot) v3.applyEuler(rot);
    return [x + v3.x, y + v3.y, z + v3.z];
  }, slot, w);
};
/** tube along a poly-line of [x, y, z, radius]; closed ends */
function tube(pts: [number, number, number, number][], slot: number, w: Part["w"], nu = 10, sy = 1): Part {
  nu = Math.max(5, Math.round(nu * 0.8));
  const c = new THREE.CatmullRomCurve3(pts.map((q) => new THREE.Vector3(q[0], q[1], q[2])));
  const nv = (pts.length - 1) * 2 + 2;
  const fr = Array.from({ length: nv + 1 }, (_, j) => {
    const t = Math.min(1, Math.max(0, (j - 1) / (nv - 2)));
    const T = c.getTangent(t);
    const N = Math.abs(T.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
    const B = new THREE.Vector3().crossVectors(N, T).normalize();
    const M = new THREE.Vector3().crossVectors(T, B).normalize();
    const s = t * (pts.length - 1);
    const i = Math.min(pts.length - 2, Math.floor(s));
    const r = pts[i]![3] + (pts[i + 1]![3] - pts[i]![3]) * (s - i);
    return { o: c.getPoint(t), B, M, r: j === 0 || j === nv ? 0 : r };
  });
  return surface(nu, nv, (u, v) => {
    const f = fr[Math.round(v * nv)]!;
    const a = -u * TAU;
    const x = Math.cos(a) * f.r;
    const y = Math.sin(a) * f.r * sy;
    return [f.o.x + f.B.x * x + f.M.x * y, f.o.y + f.B.y * x + f.M.y * y, f.o.z + f.B.z * x + f.M.z * y];
  }, slot, w);
}
/** body of revolution about Y: [y, rx, rz]; the profile runs from the top down */
const lathe = (pr: [number, number, number][], slot: number, w: Part["w"], nu = 16, z0 = 0): Part =>
  surface(Math.min(nu, 16), pr.length - 1, (u, v) => {
    const q = pr[Math.round(v * (pr.length - 1))]!;
    return [Math.sin(u * TAU) * q[1], q[0], z0 + Math.cos(u * TAU) * q[2]];
  }, slot, w);
const ring = (y: number, rx: number, rz: number, t: number, slot: number, w: Part["w"], z0 = 0, tilt = 0): Part =>
  surface(16, 6, (u, v) => {
    const a = u * TAU;
    const b = v * TAU;
    const k = 1 + (Math.cos(b) * t) / rx;
    return [Math.sin(a) * rx * k, y + Math.sin(b) * t * 1.15 + Math.cos(a) * tilt, z0 + Math.cos(a) * rz * k];
  }, slot, w);
const HD = one("head");

// ---------- hair ----------
interface Hair {
  /** hairline: height above the head centre (in head radii) as a function of the angle from the front (0…π) and the side */
  line: (a: number, side: number) => number;
  /** clump relief */
  bump: (a: number, y: number, side: number) => number;
  thick?: number;
  extra?: () => Part[];
}
const back = (a: number, front: number, nape: number, ear = 0.05) => {
  // front hairline → sideburn → nape
  if (a < 0.95) return front;
  if (a < 1.35) return front + (ear - front) * sm(0.95, 1.35, a);
  return ear + (nape - ear) * sm(1.45, 2.2, a);
};
const locks = (n: number, a: number, side: number, k = 0.035) => k * Math.abs(Math.sin(a * side * n * 0.5 + 0.4)) ** 0.6;
const HAIRS: Hair[] = [
  // side part, swept across
  { line: (a, s) => back(a, 0.42 - 0.24 * s * Math.sin(a) - 0.1 * (s < 0 ? a : 0), -0.62), bump: (a, y, s) => locks(5, a, s) + 0.05 * sm(0.3, 0.9, y) * (s < 0 ? 1 : 0.3) },
  // bowl cut
  { line: (a) => back(a, 0.24, -0.35, 0.0), bump: (a, y, s) => 0.03 + locks(9, a, s, 0.022) - 0.02 * y, thick: 0.13 },
  // messy short: spikes
  { line: (a, s) => back(a, 0.36 + 0.13 * Math.sin(a * 9 * s), -0.55), bump: (a, y, s) => locks(7, a, s, 0.05), extra: () =>
    [[-0.26, 0.42, 0.24, -0.5, 0.5], [0.04, 0.48, 0.24, 0.1, 0.6], [0.3, 0.38, 0.18, 0.7, 0.35], [-0.12, 0.5, -0.06, -0.2, -0.1], [0.2, 0.48, -0.1, 0.4, -0.25], [0, 0.4, -0.32, 0, -0.8]].map(([x, y, z, rz, rx]) =>
      ball(x!, HEAD.y + y!, z!, 0.13, 0.19, 0.12, SLOT.hair, HD, 7, 5, new THREE.Euler(rx!, 0, -rz!))) },
  // curly
  { line: (a) => back(a, 0.38, -0.45), bump: () => 0.02, extra: () => Array.from({ length: 17 }, (_, i) => {
    const v = 0.06 + 0.42 * Math.sqrt((i + 0.5) / 17);
    const u = 0.5 + (i * 0.381966) % 1;
    const p = headPoint(u % 1, u % 1 < 0.14 || u % 1 > 0.86 ? Math.min(v, 0.29) : v, 1.06);
    return ball(p[0], p[1], p[2], 0.15, 0.14, 0.15, SLOT.hair, HD, 8, 5);
  }) },
  // buzz
  { line: (a) => back(a, 0.52, -0.3, 0.15), bump: () => -0.045, thick: 0.08 },
  // bob with a fringe
  { line: (a) => back(a, 0.3, -1.02, -0.86), bump: (a, y, s) => 0.05 * sm(0.2, -0.7, y) + locks(8, a, s, 0.022), thick: 0.15 },
  // ponytail
  { line: (a, s) => back(a, 0.42 - 0.16 * Math.abs(Math.sin(a * 1.4)) * (s > 0 ? 1.4 : 0.8), -0.42), bump: (a, _y, s) => locks(6, a, s, 0.025), extra: () => [
    tube([[0, 1.98, -0.4, 0.1], [0, 1.98, -0.66, 0.17], [0, 1.68, -0.82, 0.18], [0.03, 1.34, -0.74, 0.05]], SLOT.hair, HD, 9), ball(0, 1.96, -0.45, 0.12, 0.12, 0.07, SLOT.accent, HD, 10, 6)] },
  // twin tails
  { line: (a, s) => back(a, 0.38 + 0.1 * Math.cos(a * 5) * (s > 0 ? 1 : 0.6), -0.45), bump: (a, _y, s) => locks(6, a, s, 0.025), extra: () => [1, -1].flatMap((s) => [
    tube([[s * 0.46, 1.86, -0.12, 0.08], [s * 0.68, 1.83, -0.14, 0.15], [s * 0.78, 1.5, -0.12, 0.15], [s * 0.7, 1.2, -0.06, 0.04]], SLOT.hair, HD, 8), ball(s * 0.53, 1.86, -0.12, 0.08, 0.11, 0.11, SLOT.accent, HD, 8, 6)]) },
  // long straight
  { line: (a) => back(a, 0.36, -1.02, -0.9), bump: (a, y, s) => 0.05 * sm(0, -0.8, y) + locks(7, a, s, 0.025), extra: () => [
    surface(12, 7, (u, v) => { const a = u * TAU; return [Math.sin(a) * (0.47 - 0.05 * v), 1.45 - v * 0.62, -0.23 + Math.cos(a) * 0.2 - 0.05 * v]; }, SLOT.hair, (_x, y) => mixW("chest", "head", sm(0.95, 1.4, y)))] },
  // two buns
  { line: (a) => back(a, 0.42 - 0.08 * Math.cos(a * 6), -0.45), bump: (a, _y, s) => locks(6, a, s, 0.025), extra: () => [1, -1].flatMap((s) => [ball(s * 0.33, 2.12, -0.08, 0.2, 0.19, 0.19, SLOT.hair, HD, 10, 7), ball(s * 0.27, 2.03, -0.06, 0.15, 0.06, 0.15, SLOT.accent, HD, 10, 5, new THREE.Euler(0, 0, -s * 0.6))]) },
];
/** hairstyles worn by boys (body 0) and girls (body 1) */
const BOY_HAIR = [0, 2, 1, 3, 4, 0, 2];
const GIRL_HAIR = [5, 6, 7, 8, 9, 6, 5];

function hairCap(h: Hair, tight: boolean): Part {
  const T = h.thick ?? 0.11;
  const nu = 26;
  const nv = 13;
  const mask = (u: number, v: number) => {
    const d = dir(u, v);
    const a = Math.min(u, 1 - u) * TAU;
    const p = headPoint(u, v);
    const y = (p[1] - HEAD.y) / HEAD.ry;
    return { k: sm(0, 0.13, y - h.line(a, d[0] >= 0 ? 1 : -1)), a, y, s: d[0] >= 0 ? 1 : -1 };
  };
  return surface(nu, nv, (u, v) => {
    const m = mask(u, v);
    return headPoint(u, v, 0.95 + m.k * (0.05 + (tight ? 0.05 : T + h.bump(m.a, m.y, m.s))));
  }, SLOT.hair, HD, (u, v) => [-1, 1].some((i) => [-1, 1].some((j) => mask((u + (i * 0.6) / nu + 1) % 1, Math.min(1, Math.max(0, v + (j * 0.6) / nv))).k > 0)));
}

// ---------- outfits ----------
interface Outfit {
  top: number;
  trim: number;
  bottom: number;
  shoe: number;
  accent: number;
  legs: "shorts" | "trousers" | "skirt" | "dress";
  sleeve: "short" | "long";
  extra?: "scarf" | "hood" | "collar" | "stripe" | "coat" | "bib";
}
const o = (top: number, trim: number, bottom: number, shoe: number, accent: number, legs: Outfit["legs"], sleeve: Outfit["sleeve"], extra?: Outfit["extra"]): Outfit => ({ top, trim, bottom, shoe, accent, legs, sleeve, extra });
export const OUTFITS: Outfit[] = [
  o(0xfbf8f2, 0xf0ebe0, 0x2f4a86, 0x3a3f58, 0xe2453c, "trousers", "short", "scarf"),
  o(0xfbf8f2, 0xf0ebe0, 0x33508f, 0xf5f1ea, 0xe2453c, "skirt", "short", "scarf"),
  o(0x2f6fd0, 0xffffff, 0x2a5fb6, 0xf4f4f4, 0xffffff, "trousers", "long", "stripe"),
  o(0xf3b43b, 0xe39a1f, 0x46527a, 0xf7f3ec, 0xfff4d8, "trousers", "long", "hood"),
  o(0xe45b52, 0xfff1de, 0x3b4468, 0xf7f3ec, 0xfff1de, "trousers", "long", "stripe"),
  o(0xf7e3c4, 0xd9574c, 0x4f86c9, 0xb5533f, 0x4f86c9, "trousers", "short", "bib"),
  o(0xfdfbf6, 0xf1e8da, 0xfdfbf6, 0xf2c14e, 0xe8b7c1, "dress", "long", "collar"),
  o(0xd8413a, 0xf0c65a, 0xd8413a, 0xf0c65a, 0xf0c65a, "dress", "long", "collar"),
  o(0x57b894, 0xf5efe0, 0x3c4a6d, 0xf7f3ec, 0xf5efe0, "shorts", "short", "stripe"),
  o(0x9b7fd1, 0xf2ebff, 0x5a4a86, 0xf7f3ec, 0xf2ebff, "shorts", "long", "hood"),
  o(0xf08fa6, 0xffe9ec, 0xf6f0e6, 0xd96b86, 0xffe9ec, "skirt", "short", "collar"),
  o(0x35a3b5, 0xffffff, 0xe9dcc0, 0xc7794c, 0xffd35c, "shorts", "short", "collar"),
];
/** the seeker: a cream detective coat, navy cap and red scarf; no map uses these for large areas, so the figure pops */
const COAT = o(0xfff0cf, 0x33477f, 0x33477f, 0x5b3a2a, 0xe2382f, "trousers", "long", "coat");

export const SKIN = [0xffdcc2, 0xf7c9a6, 0xe9b088, 0xd0916a, 0xa86d4b];
export const HAIR = [0x2b2530, 0x43302c, 0x6b4231, 0xc08744, 0x8d8b98, 0x7c2f3f, 0x2c3a63, 0xf0a9b8];

const rng = (s: number) => () => {
  s = (s + 0x6d2b79f5) | 0;
  let t = Math.imul(s ^ (s >>> 15), s | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

export interface Look {
  parts: Part[];
  palette: number[];
}
export type StandinKind = "kid" | "seeker" | "shadow";

/** What an avatar code looks like in stand-in form (slots of docs/spec/art-kit.md, folded onto what exists here). */
export function buildLook(code: string, kind: StandinKind): Look {
  const c = [...code.padEnd(8, "0")].map((x) => parseInt(x, 36) || 0);
  const girl = c[0]! % 2 === 1;
  const fit = kind === "seeker" ? COAT : OUTFITS[c[4]! % OUTFITS.length]!;
  const parts: Part[] = [];
  const add = (...p: Part[]) => parts.push(...p);
  // head, with the face projected from the front
  const head = surface(24, 15, (u, v) => {
    const p = headPoint(u, v);
    // a tiny nose
    const n = Math.exp(-((p[0] / 0.042) ** 2) - ((p[1] - 1.545) / 0.036) ** 2);
    return p[2] > 0.3 ? [p[0], p[1], p[2] + 0.03 * n] : p;
  }, SLOT.skin, HD);
  head.face = (x, y, z) => [x / 0.86 + 0.5, (y - 1.255) / 0.86, z > 0.05 ? 1 : 0];
  add(head);
  if (kind !== "shadow") for (const s of [1, -1]) add(ball(s * 0.505, 1.61, 0, 0.055, 0.085, 0.075, SLOT.skin, HD, 8, 6));

  const hat = kind === "seeker" ? "cap" : kind === "shadow" ? null : c[5] === 1 ? "nonla" : c[5] === 6 ? "cap" : c[5] === 8 ? "beanie" : c[5] === 12 && girl ? "bow" : null;
  if (kind !== "shadow") {
    const list = girl ? GIRL_HAIR : BOY_HAIR;
    const h = HAIRS[kind === "seeker" ? 0 : list[c[2]! % list.length]!]!;
    const covered = hat && hat !== "bow";
    add(hairCap(h, !!covered));
    if (h.extra && !(covered && !girl)) add(...h.extra());
  }
  if (hat === "nonla")
    add(lathe([[2.42, 0.004, 0.004], [2.38, 0.06, 0.06], [2.2, 0.36, 0.36], [2.0, 0.69, 0.69], [1.97, 0.715, 0.715], [1.965, 0.68, 0.68], [2.1, 0.4, 0.4], [2.3, 0.004, 0.004]], SLOT.hat, HD, 22, -0.02), ring(2.1, 0.545, 0.545, 0.012, SLOT.accent, HD, -0.02));
  if (hat === "cap") {
    add(surface(24, 9, (u, v) => { const p = headPoint(u, v * 0.47, 1.17); return [p[0], p[1] + 0.02, p[2] - 0.01]; }, SLOT.hat, HD));
    add(ball(0, 1.83, 0.52, 0.36, 0.035, 0.25, SLOT.hat, HD, 14, 6, new THREE.Euler(0.16, 0, 0)), ball(0, 2.215, 0, 0.06, 0.035, 0.06, SLOT.accent, HD, 8, 4), ring(1.79, 0.575, 0.535, 0.03, SLOT.topTrim, HD, 0.005));
  }
  if (hat === "beanie")
    add(surface(24, 9, (u, v) => { const p = headPoint(u, v * 0.46, 1.19 + 0.02 * Math.cos(u * TAU * 12)); return [p[0], p[1] + 0.03, p[2]]; }, SLOT.hat, HD), ring(1.83, 0.575, 0.535, 0.055, SLOT.accent, HD, 0.01), ball(0, 2.28, 0, 0.11, 0.1, 0.11, SLOT.accent, HD, 10, 7));
  if (hat === "bow") for (const s of [1, -1]) add(ball(s * 0.13, 2.17, 0.2, 0.13, 0.09, 0.05, SLOT.accent, HD, 9, 6, new THREE.Euler(-0.4, 0, s * 0.3)));

  // body
  const dress = fit.legs === "dress";
  const coat = fit.extra === "coat";
  add(lathe([[1.25, 0.004, 0.004], [1.245, 0.12, 0.11], [1.2, 0.23, 0.19], [1.12, 0.29, 0.235], [0.98, 0.315, 0.26], [0.8, 0.335, 0.28], [0.64, 0.345, 0.29], [0.565, 0.35, 0.295], [0.545, 0.335, 0.28], [0.56, 0.2, 0.17], [0.56, 0.004, 0.004]], SLOT.top, torsoW, 20));
  // trousers or shorts: seat and legs, chunky hems
  const long = fit.legs === "trousers";
  add(lathe([[0.62, 0.004, 0.004], [0.62, 0.31, 0.262], [0.5, 0.322, 0.27], [0.42, 0.29, 0.24], [0.4, 0.004, 0.004]], SLOT.bottom, one("hips"), 16));
  for (const s of ["l", "r"] as const) {
    const x = s === "l" ? 0.165 : -0.165;
    const lw = legW(s);
    if (long) add(tube([[x, 0.5, 0, 0.15], [x, 0.3, 0.01, 0.142], [x, 0.17, 0, 0.15]], SLOT.bottom, lw, 12));
    else add(tube([[x, 0.46, 0, 0.115], [x, 0.3, 0.01, 0.11], [x, 0.16, 0, 0.1]], SLOT.skin, lw, 10), tube([[x, 0.2, 0, 0.115], [x, 0.14, 0, 0.115]], SLOT.white, lw, 10));
    if (fit.legs === "shorts") add(tube([[x, 0.5, 0, 0.16], [x, 0.36, 0.005, 0.175], [x, 0.325, 0.005, 0.172]], SLOT.bottom, lw, 12));
    // shoes: big rounded toe, thick sole
    const f = `foot.${s}`;
    const t = `toes.${s}`;
    const shoeW = (_x: number, _y: number, z: number): W => mixW(f, t, sm(0.12, 0.2, z));
    add(ball(x * 1.06, 0.115, 0.075, 0.15, 0.115, 0.235, SLOT.shoe, shoeW, 14, 8), surface(12, 5, (u, v) => {
      const a = u * TAU;
      const r = [0, 1, 1.03, 1, 0][Math.min(4, Math.round(v * 5))] ?? 0;
      return [x * 1.06 + Math.sin(a) * 0.158 * r, [0.075, 0.072, 0.036, 0.004, 0][Math.min(4, Math.round(v * 5))]!, 0.075 + Math.cos(a) * 0.243 * r];
    }, SLOT.sole, shoeW));
    // arms: T-pose along X
    const q = s === "l" ? 1 : -1;
    const aw = armW(s);
    const Y = 1.107;
    if (fit.sleeve === "long") add(tube([[q * 0.17, Y - 0.01, 0, 0.135], [q * 0.45, Y, 0, 0.122], [q * 0.74, Y, 0, 0.128]], SLOT.top, aw, 11));
    else add(tube([[q * 0.17, Y - 0.01, 0, 0.14], [q * 0.44, Y, 0, 0.152], [q * 0.47, Y, 0, 0.15]], SLOT.top, aw, 12), tube([[q * 0.35, Y, 0, 0.095], [q * 0.6, Y, 0, 0.09], [q * 0.8, Y, 0, 0.085]], SLOT.skin, aw, 9));
    const hw = one(`hand.${s}`);
    add(ball(q * 0.875, Y - 0.005, 0.005, 0.135, 0.115, 0.12, SLOT.skin, hw, 11, 8), ball(q * 0.83, Y + 0.01, 0.115, 0.05, 0.05, 0.075, SLOT.skin, hw, 7, 5, new THREE.Euler(0, q * 0.5, 0)));
    if (fit.sleeve === "long") add(tube([[q * 0.705, Y, 0, 0.138], [q * 0.765, Y, 0, 0.138]], SLOT.topTrim, aw, 11));
  }
  if (fit.legs === "skirt") add(surface(28, 5, (u, v) => {
    const k = [0, 0.1, 0.5, 0.96, 1, 0.9][Math.round(v * 5)]!;
    const r = v === 0 ? 0.2 : 0.3 + 0.17 * k + 0.018 * Math.cos(u * TAU * 14) * k;
    return [Math.sin(u * TAU) * r, 0.62 - 0.27 * Math.min(1, k + (v === 1 ? 0.06 : 0)), Math.cos(u * TAU) * r * 0.88];
  }, SLOT.bottom, one("hips")));
  if (dress || coat) {
    // áo dài panels / coat tails: open at the sides, follow the hips
    const len = coat ? 0.36 : 0.17;
    add(surface(24, 6, (u, v) => {
      const k = v;
      const side = Math.abs(Math.sin(u * TAU));
      const r = 0.335 + 0.1 * k * (1 - 0.35 * side ** 4) + (v === 1 ? -0.03 : 0);
      return [Math.sin(u * TAU) * r, 0.66 - (0.66 - len) * Math.min(1, k * 1.04) + 0.1 * side ** 6 * k, Math.cos(u * TAU) * r * 0.86];
    }, SLOT.top, one("hips")));
  }
  switch (fit.extra) {
    case "scarf":
      add(ring(1.2, 0.225, 0.2, 0.055, SLOT.accent, one("chest"), 0.02, -0.03));
      for (const s of [1, -1]) add(ball(s * 0.055, 1.05, 0.275, 0.05, 0.13, 0.025, SLOT.accent, one("chest"), 8, 6, new THREE.Euler(-0.1, 0, s * 0.28)));
      add(ball(0, 1.15, 0.25, 0.05, 0.045, 0.04, SLOT.accent, one("chest"), 8, 5));
      break;
    case "collar":
      add(ring(1.215, 0.185, 0.165, 0.045, SLOT.topTrim, one("chest"), 0.01));
      for (let i = 0; i < 3; i++) add(ball(0, 1.08 - i * 0.14, 0.262 + i * 0.014, 0.026, 0.026, 0.018, SLOT.accent, torsoW, 7, 4));
      break;
    case "stripe":
      add(lathe([[0.985, 0.31, 0.255], [0.98, 0.326, 0.27], [0.87, 0.337, 0.281], [0.865, 0.32, 0.266]], SLOT.topTrim, torsoW, 20), ring(1.215, 0.18, 0.16, 0.035, SLOT.topTrim, one("chest"), 0.01));
      break;
    case "hood":
      add(ring(1.2, 0.26, 0.235, 0.085, SLOT.top, one("chest"), -0.035, -0.05), ball(0, 0.76, 0.27, 0.19, 0.09, 0.045, SLOT.topTrim, torsoW, 12, 6));
      for (const s of [1, -1]) add(tube([[s * 0.09, 1.16, 0.25, 0.017], [s * 0.1, 0.98, 0.285, 0.017]], SLOT.accent, one("chest"), 6));
      break;
    case "coat":
      add(ring(1.2, 0.23, 0.205, 0.07, SLOT.topTrim, one("chest"), 0.01, -0.03), ring(0.7, 0.35, 0.295, 0.036, SLOT.topTrim, torsoW));
      for (const s of [1, -1]) for (let i = 0; i < 3; i++) add(ball(s * 0.085, 1.04 - i * 0.14, 0.258 + i * 0.012, 0.027, 0.027, 0.02, SLOT.topTrim, torsoW, 7, 4));
      add(ball(0, 1.13, 0.235, 0.075, 0.07, 0.035, SLOT.accent, one("chest"), 8, 5));
      break;
    case "bib":
      add(ball(0, 0.87, 0.225, 0.2, 0.17, 0.085, SLOT.accent, torsoW, 12, 8));
      for (const s of [1, -1]) add(tube([[s * 0.15, 0.98, 0.27, 0.03], [s * 0.17, 1.2, 0.17, 0.03], [s * 0.17, 1.22, -0.1, 0.03], [s * 0.13, 0.9, -0.27, 0.03]], SLOT.accent, torsoW, 6));
      break;
  }
  if (kind === "kid" && c[6] === 1)
    for (const s of [1, -1]) add(surface(14, 4, (u, v) => { const a = u * TAU, b = v * TAU; const r = 0.115 + Math.cos(b) * 0.014; return [s * 0.176 + Math.sin(a) * r, 1.622 + Math.cos(a) * r, 0.475 - Math.abs(Math.sin(a) * 0.02) + Math.sin(b) * 0.014]; }, SLOT.shoe, HD));
  if (kind === "kid" && c[7]! >= 1 && c[7]! <= 3)
    add(ball(0, 0.92, -0.36, 0.25, 0.28, 0.16, SLOT.hat, one("chest"), 14, 9), ball(0, 0.82, -0.5, 0.17, 0.13, 0.07, SLOT.accent, one("chest"), 10, 6));

  const r = rng([...code].reduce((a, x) => (a * 31 + x.charCodeAt(0)) | 0, 7));
  const hats = [0xe45b52, 0x3f7fd6, 0xf3b43b, 0x57b894, 0x9b7fd1, 0xf08fa6];
  const palette = [
    kind === "seeker" ? SKIN[1]! : SKIN[c[1]! % SKIN.length]!, HAIR[c[3]! % HAIR.length]!, fit.top, fit.trim, fit.bottom, fit.shoe, 0xfffdf8, fit.accent,
    kind === "seeker" ? 0x33477f : hat === "nonla" ? 0xf3dfae : hats[Math.floor(r() * hats.length)]!, 0xfffdf8,
  ];
  return { parts, palette };
}

/** Merge parts into one skinned geometry for the given bone order. */
export function mergeLook(parts: Part[], bones: readonly string[]): THREE.BufferGeometry {
  const at = new Map(bones.map((b, i) => [b.replace(".", ""), i]));
  const nv = parts.reduce((a, p) => a + p.p.length / 3, 0);
  const ni = parts.reduce((a, p) => a + p.idx.length, 0);
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), F = new Float32Array(nv * 3);
  const S = new Uint8Array(nv), J = new Uint8Array(nv * 4), W = new Float32Array(nv * 4);
  const I = new Uint16Array(ni);
  let v = 0;
  let k = 0;
  for (const p of parts) {
    const n = p.p.length / 3;
    P.set(p.p, v * 3);
    N.set(p.n, v * 3);
    S.fill(p.slot, v, v + n);
    for (let i = 0; i < n; i++) {
      const x = p.p[i * 3]!, y = p.p[i * 3 + 1]!, z = p.p[i * 3 + 2]!;
      p.w(x, y, z).forEach(([b, w], j) => {
        J[(v + i) * 4 + j] = at.get(b.replace(".", "")) ?? 0;
        W[(v + i) * 4 + j] = w;
      });
      if (p.face) F.set(p.face(x, y, z), (v + i) * 3);
    }
    for (const q of p.idx) I[k++] = q + v;
    v += n;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(P, 3));
  g.setAttribute("normal", new THREE.BufferAttribute(N, 3));
  g.setAttribute("face", new THREE.BufferAttribute(F, 3));
  g.setAttribute("slot", new THREE.BufferAttribute(S, 1));
  g.setAttribute("skinIndex", new THREE.BufferAttribute(J, 4));
  g.setAttribute("skinWeight", new THREE.BufferAttribute(W, 4));
  g.setIndex(new THREE.BufferAttribute(I, 1));
  return g;
}
