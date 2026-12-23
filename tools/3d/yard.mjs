/** "Sân trường": street in front, school gate and wall, courtyard under a flame tree, yellow school behind, shops on the corner. */
import { mix, repaint, rnd, reseed, TAU, vary } from "./kit.mjs";

const px = (x, y, w, h) => [x / 1024, y / 1024, (x + w) / 1024, (y + h) / 1024];
export const SIGNS = {
  school: px(2, 2, 1020, 172), banhmi: px(2, 178, 508, 140), trada: px(514, 178, 508, 140), taphoa: px(2, 322, 508, 140), trasua: px(514, 322, 508, 140),
  board: px(2, 466, 508, 108), books: px(514, 466, 508, 108), flag: px(2, 578, 296, 196), clock: px(302, 578, 196, 196), papers: px(502, 578, 520, 196),
  art1: px(2, 778, 244, 244), art2: px(250, 778, 244, 244), calendar: px(498, 778, 260, 244), keys: px(762, 778, 260, 120), goods: px(762, 902, 260, 120),
};
export const C = {
  cream: 0xfff1d8, white: 0xfffaf0, yellow: 0xffd77a, sun: 0xf7b93e, red: 0xe25a4c, brick: 0xd9795a, tile: 0xd9654a, teal: 0x3fa595, green: 0x5bb36a, leaf: 0x6cbf62, deep: 0x3f8f5c,
  blue: 0x4f8fd8, navy: 0x3d4f86, sky: 0xa9d5ee, wood: 0xb87a4e, dark: 0x7d4f38, grey: 0xb7bccb, asphalt: 0x8d93ad, pink: 0xf39ab0, magenta: 0xe8589a, clay: 0xc4703f, steel: 0xd5dbe6, ink: 0x3a3f58,
};
/** leafy cluster: overlapping lumps, lighter on top */
export function bush(k, x, y, z, r, n, color, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, q = Math.sqrt(i / n) * r * 0.75;
    const s = r * (0.62 - 0.22 * (i / n)) * rnd(0.9, 1.12);
    const cx = x + Math.cos(a) * q * (o.sx ?? 1), cz = z + Math.sin(a) * q * (o.sz ?? 1), cy = y + (o.h ?? 0.5) * r * (1 - (i / n) * 0.6);
    const c0 = vary(color, 0.08);
    k.blob(cx, cy, cz, s, s * 0.86, s, (_x, yy) => mix(c0, 0xe8f59a, 0.28 * Math.max(0, (yy - cy) / s)), { n: o.n ?? 9, lump: 0.09, f: 4 });
  }
}
export function flowers(k, x, y, z, rx, ry, rz, n, colors, s = 0.075) {
  // on leaves that already cast the shadow: an air_ part, drawn once
  if (!k.into.includes("air_")) return k.to(k.into === "static" ? "air_flowers" : `${k.into}_air_flowers`, () => flowers(k, x, y, z, rx, ry, rz, n, colors, s));
  for (let i = 0; i < n; i++) {
    const v = Math.acos(1 - 1.25 * ((i + 0.5) / n)), a = i * 2.399963;
    const q = rnd(0.94, 1.06);
    k.blob(x + Math.sin(v) * Math.cos(a) * rx * q, y + Math.cos(v) * ry * q, z + Math.sin(v) * Math.sin(a) * rz * q, s * rnd(0.8, 1.3), s * 0.75, s * rnd(0.8, 1.3), vary(colors[i % colors.length], 0.06), { n: 6 });
  }
}
/** pantile roof slope: from the ridge (y1, z1) down to the eave (y0, z0) */
export function tiledRoof(k, x0, x1, y0, z0, y1, z1, color, { pitch = 0.2, rows = 6 } = {}) {
  const n = Math.round((x1 - x0) / pitch);
  const w = (x1 - x0) / n;
  const L = Math.hypot(y1 - y0, z1 - z0);
  const rx = Math.atan2(y0 - y1, z0 - z1);
  for (let j = 0; j < rows; j++) {
    const a = j / rows, b = (j + 1) / rows;
    for (let i = 0; i < n; i++) {
      const c = vary(color, 0.09);
      k.at(x0 + (i + 0.5) * w, y1 + (y0 - y1) * ((a + b) / 2), z1 + (z0 - z1) * ((a + b) / 2), () =>
        k.surf(5, 2, (u, v) => {
          const t = u * Math.PI;
          return [-Math.cos(t) * w * 0.5, Math.sin(t) * w * 0.42 + (v - 0.5) * 0.05 + 0.03, (v - 0.5) * (L / rows) * 1.12 * (v === 1 ? 1 : 1)];
        }, c, { closed: false }), { rx: -rx });
    }
  }
}
export function bicycle(k, x, z, color, ry = 0) {
  k.at(x, 0, z, () => {
    for (const s of [-1, 1]) {
      k.surf(14, 5, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.21 + Math.cos(b) * 0.025; return [s * 0.34 + Math.cos(a) * r, 0.235 + Math.sin(a) * r, Math.sin(b) * 0.025]; }, C.ink);
      k.cyl(s * 0.34, 0.2, 0, 0.035, 0.07, C.steel, 6);
      for (let i = 0; i < 3; i++) k.at(s * 0.34, 0.235, 0, () => k.box(0, -0.2, 0, 0.012, 0.4, 0.012, C.steel, 0.002), { rz: (i * Math.PI) / 3 });
    }
    const t = (a, b, c = color, r = 0.02) => k.tube([a, b], r, c, 5);
    t([-0.34, 0.235, 0], [-0.1, 0.5, 0]); t([-0.1, 0.5, 0], [0.22, 0.5, 0]); t([-0.05, 0.24, 0], [0.22, 0.48, 0]); t([-0.05, 0.24, 0], [-0.13, 0.58, 0]); t([-0.34, 0.235, 0], [-0.05, 0.24, 0]); t([0.34, 0.235, 0], [0.2, 0.64, 0]);
    t([0.2, 0.64, -0.17], [0.2, 0.64, 0.17], C.ink, 0.018);
    k.box(-0.14, 0.58, 0, 0.2, 0.055, 0.1, C.dark, 0.02);
    k.box(0.4, 0.42, 0, 0.16, 0.14, 0.2, C.sun, 0.02);
  }, { ry });
}
export function stool(k, x, z, color, h = 0.22) {
  k.lathe(x, z, [[0, h], [0.1, h], [0.12, h - 0.015], [0.125, h - 0.05], [0.125, h - 0.05], [0.165, 0.0], [0.15, 0]], color, 10);
}
export function potted(k, x, y, z, s = 1, flower = null, pot = C.clay) {
  k.at(x, y, z, () => {
    k.lathe(0, 0, [[0, 0.2], [0.13, 0.2], [0.13, 0.25], [0.165, 0.25], [0.165, 0.2], [0.14, 0.2], [0.105, 0], [0, 0]], pot, 10);
    bush(k, 0, 0.27, 0, 0.24, 4, C.leaf, { n: 7, h: 0.6 });
    if (flower) flowers(k, 0, 0.36, 0, 0.2, 0.19, 0.2, 9, [flower], 0.045);
  }, { s });
}

export async function build(k) {
  reseed(11);
  const Y = 0.08;
  // ---------- the toy base ----------
  k.box(0.35, -0.55, -0.7, 20.3, 0.54, 13.4, 0xe8c9a0, 0.16);
  // street
  k.tiles(-9.7, 2.7, 10.4, 5.92, 0, 0.4, 0.4, (i, j) => mix(C.asphalt, 0x9aa0b8, ((i * 7 + j * 13) % 5) / 9));
  for (let i = 0; i < 9; i++) if (Math.abs(-8.6 + i * 2.2 + 0.5 + 1.95) > 1.7) k.box(-8.4 + i * 2.2, 0, 4.72, 1.1, 0.012, 0.12, 0xfdf6e3, 0.004);
  for (let i = 0; i < 6; i++) k.box(-2.92 + i * 0.4, 0, 3.75, 0.22, 0.012, 1.5, 0xfffaf0, 0.004); // zebra crossing at the gate
  k.lathe(-6.9, 4.3, [[0, 0.012], [0.24, 0.012], [0.26, 0]], 0x747a96, 12);
  // kerb, red and white like every school street
  for (let i = 0; i < 40; i++) k.box(-9.42 + i * 0.5, 0, 2.62, 0.49, 0.1, 0.16, i % 2 ? 0xf6f0e4 : 0xe0685a, 0.02);
  // pavements and courtyard
  const pave = (i, j) => ((i + j) % 2 ? 0xf3d9b8 : 0xecc9a4);
  k.tiles(-9.7, 0.6, 4.75, 2.55, Y, 0.3, 0.3, (i, j) => vary(pave(i, j), 0.03));
  k.tiles(4.75, -2.55, 10.4, 2.55, Y, 0.3, 0.3, (i, j) => vary((i + j) % 2 ? 0xd9dfe6 : 0xcbd3df, 0.03));
  k.tiles(-9.7, -4.6, 4.75, 0.6, Y, 0.36, 0.36, (i, j) => vary(j % 4 === 0 || i % 4 === 0 ? 0xf2b98f : 0xe9a076, 0.04));
  // court lines
  for (const [x, z, w, d] of [[-0.4, -1.85, 5.2, 0.06], [-3.0, -1.0, 0.06, 1.7], [2.2, -1.0, 0.06, 1.7]]) k.box(x, Y, z, w, 0.01, d, 0xfff6e2, 0.003);

  // ---------- school ----------
  const SZ = -4.75;
  k.box(-2.4, 0, SZ - 0.95, 13.8, 3.35, 1.9, 0xffe7a6, 0.05);
  k.box(-2.4, 0, SZ + 0.06, 13.9, 0.34, 0.2, 0xe2a24d, 0.03);
  k.box(-2.4, 1.72, SZ + 0.12, 13.9, 0.13, 0.36, C.white, 0.03); // floor band
  k.to("air_roof", () => k.box(-2.4, 3.28, SZ + 0.14, 14.1, 0.14, 0.44, C.white, 0.04));
  for (let i = 0; i < 10; i++) {
    const x = -8.65 + i * 1.39;
    const mid = Math.abs(x + 2.4) < 1.2;
    k.box(x - 0.69, 0.34, SZ + 0.1, 0.16, 2.95, 0.22, C.white, 0.03);
    if (!mid) {
      // ground floor: arch doors and windows; first floor: green shutters, open and shut
      k.box(x, 0.5, SZ + 0.03, 0.78, 0.95, 0.08, 0x54707f, 0.03);
      k.box(x, 0.46, SZ + 0.09, 0.92, 0.09, 0.12, C.white, 0.02);
      k.box(x, 0.96, SZ + 0.08, 0.05, 0.98, 0.05, C.white, 0.01);
      k.cyl(x, 1.42, SZ - 0.06, 0.39, 0.0, C.white, 4);
      const open = i % 3 !== 1;
      k.box(x, 2.0, SZ + 0.03, 0.72, 0.92, 0.08, 0x54707f, 0.03);
      k.box(x, 1.93, SZ + 0.1, 0.94, 0.08, 0.16, C.white, 0.02);
      for (const s of [-1, 1]) k.at(x + s * (open ? 0.4 : 0.185), 2.0, SZ + (open ? 0.12 : 0.1), () => {
        k.box(0, 0, 0, 0.35, 0.92, 0.05, C.teal, 0.015);
        for (let q = 0; q < 4; q++) k.box(0, 0.1 + q * 0.2, 0.03, 0.26, 0.05, 0.03, 0x5cc0ac, 0.008);
      }, { ry: open ? s * -0.35 : 0 });
      if (i % 2 === 0) potted(k, x + 0.1, 2.01, SZ + 0.24, 0.55, i % 4 ? C.pink : C.sun);
    }
  }
  k.to("air_roof", () => tiledRoof(k, -9.45, 4.65, 3.36, SZ + 0.42, 4.25, SZ - 0.95, C.tile, { pitch: 0.235, rows: 5 }));
  k.box(-2.4, 4.17, SZ - 0.98, 14.1, 0.15, 0.2, 0xc4523c, 0.05);
  // entrance bay with the clock
  k.box(-2.4, 0, SZ + 0.12, 2.35, 3.5, 0.5, 0xffe3a0, 0.05);
  k.box(-2.4, 0.08, SZ + 0.36, 1.1, 1.35, 0.06, 0x7a4b3a, 0.03);
  for (const s of [-1, 1]) {
    k.box(-2.4 + s * 0.27, 0.16, SZ + 0.41, 0.46, 1.16, 0.05, C.teal, 0.02);
    k.box(-2.4 + s * 0.27, 0.8, SZ + 0.44, 0.32, 0.4, 0.03, 0xbfe3ea, 0.01);
    k.cyl(-2.4 + s * 0.95, 0.08, SZ + 0.55, 0.12, 1.6, C.white, 10);
  }
  k.box(-2.4, 1.66, SZ + 0.52, 2.5, 0.16, 0.5, C.white, 0.04);
  k.box(-2.4, 2.02, SZ + 0.4, 1.9, 0.38, 0.06, 0xd8413a, 0.02);
  k.sign(SIGNS.school, -2.4, 2.21, SZ + 0.436, 1.86, 0.33);
  k.surf(24, 2, (u, v) => [-2.4 + Math.sin(u * TAU) * 0.42 * (v ? 1 : 0.0), 2.98 + Math.cos(u * TAU) * 0.42 * (v ? 1 : 0.0), SZ + 0.44 - (v === 1 ? 0.07 : 0)], C.white);
  k.sign(SIGNS.clock, -2.4, 2.98, SZ + 0.448, 0.5, 0.5);
  for (const s of [-1, 1]) k.at(-2.4 + s * 0.62, 3.72, SZ + 0.12, () => k.box(0, 0, 0, 1.5, 0.12, 0.75, C.tile, 0.04), { rz: -s * 0.46 });
  k.surf(3, 1, (u, v) => [[-2.4 - 1.12, -2.4 + 1.12, -2.4][Math.round(u * 3) % 3], [3.45, 3.45, 3.98][Math.round(u * 3) % 3], SZ + 0.36 - v * 0.3], 0xffe3a0);
  // steps
  k.box(-2.4, 0, SZ + 0.85, 2.4, 0.18, 0.5, 0xf4e4cc, 0.03);

  // ---------- wall and gate ----------
  const wall = (x0, z0, x1, z1) => {
    const w = x1 - x0, d = z1 - z0, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
    k.box(cx, 0, cz, w, 0.52, d, 0xffd58a, 0.03);
    k.box(cx, 0, cz, w + 0.04, 0.16, d + 0.04, 0xd98a52, 0.02);
    k.box(cx, 0.5, cz, w + 0.08, 0.09, d + 0.08, C.white, 0.03);
    const along = w > d;
    const L = along ? w : d;
    const n = Math.max(1, Math.round(L / 1.45));
    for (let i = 0; i <= n; i++) {
      const t = -L / 2 + (L * i) / n;
      const px2 = along ? cx + t * (1 - 0.24 / L) : cx, pz = along ? cz : cz + t * (1 - 0.24 / L);
      k.box(px2, 0, pz, 0.26, 0.82, 0.3, 0xffcb70, 0.03);
      k.box(px2, 0.8, pz, 0.34, 0.09, 0.36, C.white, 0.03);
    }
    const m = Math.round(L / 0.24);
    for (let i = 1; i < m; i++) {
      const t = -L / 2 + (L * i) / m;
      k.box(along ? cx + t : cx, 0.58, along ? cz : cz + t, 0.045, 0.2, 0.045, C.teal, 0.012);
    }
    k.box(cx, 0.72, cz, along ? w : 0.05, 0.05, along ? 0.05 : d, C.teal, 0.012);
  };
  wall(-9.3, 0.64, -3.15, 0.9); wall(-0.75, 0.64, 4.72, 0.9); wall(4.47, -0.85, 4.73, 0.6); wall(4.47, -4.4, 4.73, -2.3);
  for (const x of [-3.02, -0.88]) {
    k.box(x, 0, 0.77, 0.36, 2.05, 0.4, 0xffc05e, 0.04);
    k.box(x, 0, 0.77, 0.44, 0.24, 0.48, 0xd98a52, 0.03);
    k.box(x, 2.02, 0.77, 0.5, 0.12, 0.52, C.white, 0.04);
    k.blob(x, 2.27, 0.77, 0.13, 0.13, 0.13, 0xfff0b8, { n: 10 });
    k.box(x, 1.2, 0.98, 0.2, 0.34, 0.02, C.white, 0.01);
  }
  // sign board on the lintel, tiled cap
  k.box(-1.95, 2.0, 0.77, 2.0, 0.1, 0.2, C.teal, 0.03);
  k.box(-1.95, 2.1, 0.77, 1.98, 0.4, 0.12, 0xd8413a, 0.03);
  k.sign(SIGNS.school, -1.95, 2.3, 0.836, 1.9, 0.33);
  k.box(-1.95, 2.49, 0.77, 2.12, 0.07, 0.3, C.white, 0.03);
  // open gate leaves
  for (const s of [-1, 1]) k.at(s < 0 ? -2.84 : -1.06, 0.08, 0.6, () => {
    for (let i = 0; i < 5; i++) k.box(0.06 + i * 0.15, 0.06, 0, 0.04, 0.95 + 0.12 * Math.sin((i / 4) * Math.PI), 0.04, C.teal, 0.012);
    for (const y of [0.1, 0.72]) k.box(0.36, y, 0, 0.72, 0.05, 0.05, C.teal, 0.012);
  }, { ry: s < 0 ? 1.35 : 1.75 });

  // ---------- courtyard ----------
  k.to("spot_tree", () => {
    k.lathe(-5.3, -1.7, [[0.72, 0.5], [0.72, 0.56], [0.95, 0.56], [0.98, 0.53], [0.98, 0.46], [0.93, 0.45], [0.93, 0.45], [0.93, 0.08]], (_x, y) => (y > 0.44 ? C.white : 0x66b3d9), 24);
    k.lathe(-5.3, -1.7, [[0, 0.5], [0.73, 0.5]], 0x9c6a45, 16);
    for (let i = 0; i < 11; i++) { const a = (i / 11) * TAU; bush(k, -5.3 + Math.sin(a) * 0.55, 0.5, -1.7 + Math.cos(a) * 0.55, Math.cos(a) < 0 ? 0.42 : 0.3, 3, i % 2 ? C.deep : C.leaf, { n: 7, h: 0.8 }); }
    flowers(k, -5.3, 0.55, -1.7, 0.78, 0.42, 0.78, 26, [C.pink, C.sun, C.white], 0.05);
    k.tube([[-5.3, 0.4, -1.7, 0.27], [-5.26, 1.0, -1.72, 0.2], [-5.36, 1.6, -1.68, 0.18], [-5.3, 2.2, -1.7, 0.13]], 0.2, 0xa8755a, 9);
    for (const [x, y, z] of [[-6.2, 2.45, -1.5], [-4.5, 2.5, -1.4], [-5.1, 2.6, -2.4]]) k.tube([[-5.32, 1.6, -1.69, 0.11], [(x - 5.3) / 2, 2.1, (z - 1.7) / 2, 0.08], [x, y, z, 0.05]], 0.08, 0xa8755a, 6);
    for (const [x, y, z, r] of [[-5.3, 2.75, -1.75, 1.0], [-6.25, 2.55, -1.55, 0.72], [-4.4, 2.6, -1.5, 0.74], [-5.05, 2.62, -2.5, 0.74], [-5.5, 2.5, -0.95, 0.66], [-4.6, 2.95, -2.1, 0.62], [-5.95, 2.92, -2.2, 0.62]]) {
      const c = vary(C.leaf, 0.06);
      k.blob(x, y, z, r, r * 0.5, r, (_x, yy) => mix(c, 0xd9ee8a, 0.25 * Math.max(0, (yy - y) / (r * 0.5))), { n: 14, lump: 0.08, f: 5 });
      flowers(k, x, y + 0.02, z, r * 0.93, r * 0.48, r * 0.93, 22, [0xf2503c, 0xff7a4a, 0xe83f34], 0.13);
    }
  });
  k.to("spot_board", () => {
    k.box(0.9, 0.08, -2.95, 1.62, 0.42, 0.4, 0xe58f6a, 0.03);
    k.box(0.9, 0.46, -2.95, 1.7, 0.08, 0.46, C.white, 0.03);
    for (let i = 0; i < 6; i++) bush(k, 0.24 + i * 0.265, 0.52, -2.92, 0.17, 3, i % 2 ? C.leaf : C.deep, { n: 6 });
    for (const s of [-1, 1]) k.box(0.9 + s * 0.8, 0.08, -2.98, 0.11, 1.62, 0.11, C.wood, 0.025);
    k.box(0.9, 0.72, -2.98, 1.56, 0.82, 0.08, C.wood, 0.025);
    k.sign(SIGNS.papers, 0.9, 1.08, -2.934, 1.46, 0.56);
    k.box(0.9, 1.4, -2.95, 1.0, 0.22, 0.05, 0x2e8a68, 0.02);
    k.sign(SIGNS.board, 0.9, 1.51, -2.92, 0.92, 0.195);
    tiledRoof(k, -0.12, 1.92, 1.62, -2.62, 1.86, -2.98, C.tile, { pitch: 0.17, rows: 2 });
    k.at(0.9, 0, -2.98, () => k.at(0, 0, 0, () => tiledRoof(k, -1.02, 1.02, 1.62, 0.36, 1.86, 0, C.tile, { pitch: 0.17, rows: 2 }), { ry: Math.PI }));
    k.box(0.9, 1.83, -2.98, 2.06, 0.08, 0.12, 0xc4523c, 0.03);
  });
  k.to("spot_hedge", () => {
    k.box(3.12, 0.08, -0.32, 1.62, 0.36, 0.74, C.white, 0.04);
    k.box(3.12, 0.12, -0.32, 1.66, 0.12, 0.78, 0x66b3d9, 0.03);
    for (let i = 0; i < 9; i++) bush(k, 2.5 + (i % 5) * 0.31, 0.55 + 0.1 * (i % 2), -0.5 + Math.floor(i / 5) * 0.32, 0.38, 4, i % 3 ? C.deep : C.leaf, { n: 8, h: 0.9 });
    flowers(k, 3.12, 0.72, -0.34, 0.86, 0.55, 0.5, 74, [C.magenta, 0xf06fae, 0xd9468c], 0.085);
  });
  k.to("spot_drum", () => {
    // the school drum: red barrel, cream skins, on a dressed stand
    const x = -7.45, z = -3.15;
    k.box(x, 0.08, z, 1.2, 0.5, 0.78, 0xb8433a, 0.04);
    for (let i = 0; i < 9; i++) k.box(x - 0.53 + i * 0.1325, 0.1, z + 0.4, 0.11, 0.42, 0.03, i % 2 ? 0xf3c350 : 0xd8413a, 0.012);
    k.box(x, 0.56, z, 1.28, 0.09, 0.86, C.dark, 0.03);
    for (const s of [-1, 1]) k.at(x + s * 0.5, 0.62, z, () => k.box(0, 0, 0, 0.13, 0.42, 0.5, C.dark, 0.03), { rz: -s * 0.25 });
    k.at(x, 1.16, z, () => {
      k.lathe(0, 0, [[0.4, 0.42], [0.46, 0.4], [0.53, 0.2], [0.55, 0], [0.53, -0.2], [0.46, -0.4], [0.4, -0.42]], C.red, 20);
      for (const s of [-1, 1]) {
        k.lathe(0, 0, s > 0 ? [[0, 0.45], [0.38, 0.44], [0.42, 0.41], [0.47, 0.37]] : [[0.47, -0.37], [0.42, -0.41], [0.38, -0.44], [0, -0.45]], 0xfbe8c4, 20);
        for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; k.blob(Math.sin(a) * 0.478, s * 0.33, Math.cos(a) * 0.478, 0.026, 0.026, 0.026, C.sun, { n: 6 }); }
      }
    }, { rx: Math.PI / 2 });
    k.surf(5, 1, (u, v) => { const i = Math.round(u * 5) % 5; const a = (i / 5) * TAU; return [x + Math.sin(a) * 0.15 * v, 1.16 + Math.cos(a) * 0.15 * v, z + 0.462]; }, 0xd8413a);
    k.tube([[x + 0.5, 0.62, z + 0.33], [x + 0.62, 1.05, z + 0.42]], 0.025, C.wood, 6); k.blob(x + 0.63, 1.08, z + 0.43, 0.06, 0.06, 0.06, C.red, { n: 7 });
  });
  k.to("spot_pipe", () => {
    // painted concrete pipes to crawl through
    const pipe = (x, y, z, r, L, cols) => k.at(x, y, z, () => {
      const n = cols.length;
      for (let i = 0; i < n; i++) {
        const a = -L / 2 + (L * i) / n, b = -L / 2 + (L * (i + 1)) / n;
        k.lathe(0, 0, [[r, b], [r, a]], cols[i], 22);
        k.lathe(0, 0, [[r - 0.1, a], [r - 0.1, b]], mix(cols[i], 0x5a4f7a, 0.35), 22);
      }
      for (const s of [-1, 1]) k.lathe(0, 0, s > 0 ? [[r - 0.1, L / 2], [r - 0.02, L / 2 + 0.02], [r + 0.015, L / 2], [r + 0.015, L / 2 - 0.08]] : [[r + 0.015, -L / 2 + 0.08], [r + 0.015, -L / 2], [r - 0.02, -L / 2 - 0.02], [r - 0.1, -L / 2]], C.white, 22);
    }, { rz: Math.PI / 2 });
    pipe(3.58, 0.68, -3.32, 0.6, 1.42, [C.red, C.sun, C.white, C.leaf, C.blue]);
    for (const s of [-1, 1]) k.at(3.58 + s * 0.45, 0.08, -2.82, () => k.box(0, 0, 0, 0.2, 0.14, 0.26, C.wood, 0.03), { rx: 0.3 });
    k.surf(5, 1, (u, v) => { const i = Math.round(u * 5) % 5; const a = (i / 5) * TAU; return [3.58 + Math.sin(a) * 0.13 * v, 0.72 + Math.cos(a) * 0.13 * v, -2.706]; }, C.sun);
  });
  // flag pole with the national flag
  k.lathe(-2.35, -2.9, [[0, 0.52], [0.26, 0.52], [0.3, 0.5], [0.3, 0.3], [0.3, 0.3], [0.5, 0.3], [0.54, 0.27], [0.54, 0.08]], C.white, 20);
  k.cyl(-2.35, 0.5, -2.9, 0.045, 3.7, 0xf2f4f8, 8, 0.03);
  k.blob(-2.35, 4.25, -2.9, 0.075, 0.075, 0.075, C.sun, { n: 8 });
  k.sign(SIGNS.flag, -1.79, 3.72, -2.9, 1.05, 0.7);
  k.at(-1.79, 3.72, -2.906, () => k.box(0, -0.35, 0, 1.05, 0.7, 0.008, 0xda251d, 0.002));
  // bicycles, stone bench, hopscotch
  for (let i = 0; i < 3; i++) bicycle(k, -7.95, -0.75 + i * 0.42, [C.blue, C.red, C.green][i], 0.12 * (i - 1));
  k.tube([[-8.35, 0.08, -1], [-8.35, 0.4, -1], [-8.35, 0.4, 0.42], [-8.35, 0.08, 0.42]], 0.025, C.steel, 6, 3);
  k.box(-0.4, 0.34, -0.81, 1.25, 0.1, 0.36, 0xf4eadb, 0.04);
  for (const s of [-1, 1]) k.box(-0.4 + s * 0.42, 0.08, -0.81, 0.16, 0.28, 0.28, 0xd9cfc2, 0.03);
  [[-6.6, -0.1], [-6.6, 0.14], [-6.72, 0.32], [-6.48, 0.32]].forEach(([x, z], i) => k.box(x, Y, z, 0.22, 0.008, 0.22, [C.sky, C.sun, C.pink, C.white][i], 0.003));
  for (const [x, z] of [[-8.9, -4.2], [-4.3, -4.15], [-0.5, -4.15], [2.2, -4.2]]) potted(k, x, Y, z, 1.25, rnd() > 0.5 ? C.magenta : C.sun, 0x66b3d9);

  // ---------- pavement: tea stall, bánh mì cart, motorbikes ----------
  k.to("spot_tea", () => {
    const x = -6.92, z = 2.45;
    k.box(x, 0.08, z, 1.55, 0.62, 0.62, C.wood, 0.03);
    for (let i = 0; i < 8; i++) k.box(x - 0.68 + i * 0.194, 0.12, z + 0.32, 0.17, 0.52, 0.025, i % 2 ? 0xf6efe0 : C.blue, 0.01);
    k.box(x, 0.69, z, 1.68, 0.07, 0.74, 0xd9a06a, 0.025);
    k.at(x - 0.02, 0.9, z + 0.345, () => k.box(0, -0.11, 0, 0.86, 0.26, 0.03, 0x2f6fb5, 0.015));
    k.sign(SIGNS.trada, x - 0.02, 0.92, z + 0.364, 0.8, 0.22);
    // jars of sweets, the big kettle, glasses
    for (const [dx, c] of [[-0.66, C.sun], [-0.5, C.red]]) { k.cyl(x + dx, 0.76, z - 0.05, 0.085, 0.2, c, 10); k.cyl(x + dx, 0.96, z - 0.05, 0.09, 0.05, C.steel, 10); }
    k.lathe(x + 0.6, z - 0.02, [[0, 1.1], [0.04, 1.1], [0.05, 1.06], [0.12, 1.03], [0.17, 0.9], [0.15, 0.76], [0, 0.76]], C.steel, 12);
    k.tube([[x + 0.74, 0.88, z], [x + 0.84, 0.96, z + 0.02], [x + 0.88, 1.04, z + 0.02]], 0.026, C.steel, 6);
    // ice box behind, parasol
    k.box(x - 0.45, 0.08, z - 0.52, 0.55, 0.4, 0.36, 0xeaf6ff, 0.04); k.box(x - 0.45, 0.46, z - 0.52, 0.6, 0.08, 0.41, C.blue, 0.03);
    k.cyl(x + 0.3, 0.08, z - 0.3, 0.035, 2.0, C.white, 8);
    k.surf(16, 5, (u, v) => { const a = u * TAU; const r = 1.22 * Math.sin((v * Math.PI) / 2.25) / Math.sin(Math.PI / 2.25); const sc = v === 1 ? 0.045 * Math.abs(Math.sin(a * 4)) : 0; return [x + 0.3 + Math.sin(a) * r, 2.2 - 0.52 * v * v + sc, z - 0.3 + Math.cos(a) * r]; }, (px2, _y, pz) => (Math.floor(((Math.atan2(px2 - x - 0.3, pz - z + 0.3) + TAU) / TAU) * 8 + 0.01) % 2 ? 0xffd257 : 0xf7b93e), { double: true });
    k.blob(x + 0.3, 2.22, z - 0.3, 0.05, 0.06, 0.05, C.sun, { n: 6 });
  });
  for (const [x, z, c] of [[-6.95, 3.12, C.red], [-7.45, 3.2, C.blue], [-6.0, 1.45, C.red], [-6.4, 3.35, C.blue]]) stool(k, x, z, c, 0.24);
  k.to("spot_bike", () => {
    // two motorbikes under a plain blue tarpaulin
    const x = -4.35, z = 1.95, w = 0.72;
    for (const dz of [-0.13, 0.15]) for (const s of [-1, 1]) k.at(x + s * 0.5, 0.29, z + dz, () => { k.surf(16, 6, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.15 + Math.cos(b) * 0.062; return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * 0.055]; }, C.ink); k.cyl(0, -0.03, 0, 0.05, 0.06, C.steel, 6); });
    const H = (t) => 0.86 + 0.3 * Math.exp(-(((t - 0.44) / 0.13) ** 2)) + 0.13 * Math.exp(-(((t + 0.2) / 0.32) ** 2)) - 0.1 * Math.exp(-(((t + 0.72) / 0.12) ** 2));
    const stripe = (_x, y) => (y < 0.4 ? 0x3f7cc4 : 0x5b9be0);
    k.surf(32, 12, (u, v) => {
      const t = u * 2 - 1, a = v * Math.PI;
      const h = H(t), fold = 0.02 * Math.sin(u * 40) * Math.abs(Math.cos(a));
      const c = Math.cos(a), s = Math.sin(a);
      return [x + t * w * (1 + 0.03 * Math.abs(c)), 0.36 + (h - 0.28) * Math.sign(s) * Math.abs(s) ** 0.45, z - Math.sign(c) * Math.abs(c) ** 0.55 * (0.27 + fold + 0.03 * Math.abs(c))];
    }, stripe, { closed: false, double: true });
    for (const s of [-1, 1]) { k.tube([[x + 0.32, 1.0, z + s * 0.13], [x + 0.3, 1.2, z + s * 0.28]], 0.016, C.ink, 5); k.at(x + 0.3, 1.23, z + s * 0.3, () => k.blob(0, 0, 0, 0.04, 0.07, 0.075, C.ink, { n: 8 })); }
    k.tube([[x - 0.72, 0.5, z + 0.29], [x, 0.44, z + 0.35], [x + 0.72, 0.5, z + 0.29]], 0.014, C.sun, 5);
  });
  k.to("spot_cart", () => {
    const x = 1.78, z = 1.95;
    k.box(x, 0.3, z, 1.42, 0.58, 0.58, 0xffcf57, 0.04);
    k.box(x, 0.12, z, 1.3, 0.5, 0.46, 0xc97a3a, 0.02);
    k.box(x, 0.62, z + 0.295, 1.36, 0.09, 0.02, C.red, 0.008); k.box(x, 0.36, z + 0.295, 1.36, 0.05, 0.02, C.red, 0.008);
    k.sign(SIGNS.banhmi, x, 0.5, z + 0.312, 0.78, 0.2);
    k.box(x, 0.87, z, 1.56, 0.06, 0.7, C.white, 0.02);
    // glass box with bread
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.box(x + 0.18 + sx * 0.5, 0.93, z + sz * 0.25, 0.035, 0.42, 0.035, C.red, 0.008);
    k.box(x + 0.18, 1.33, z, 1.08, 0.05, 0.58, C.red, 0.015); k.box(x + 0.18, 0.93, z - 0.24, 1.0, 0.4, 0.02, 0xd7eef5, 0.005); k.box(x + 0.18, 1.1, z, 0.98, 0.025, 0.46, C.white, 0.006);
    for (let i = 0; i < 9; i++) k.at(x - 0.2 + (i % 5) * 0.19, i < 5 ? 0.99 : 1.17, z + 0.06, () => { k.blob(0, 0, 0, 0.07, 0.06, 0.18, vary(0xe9a24b, 0.08), { n: 8 }); }, { ry: rnd(-0.2, 0.2) });
    k.cyl(x - 0.6, 0.93, z, 0.12, 0.2, C.steel, 12); k.cyl(x - 0.6, 1.13, z, 0.125, 0.03, C.ink, 12);
    // wheels, handle, awning
    for (const s of [-1, 1]) k.at(x + s * 0.45, 0.28, z + 0.27, () => { k.surf(16, 5, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.165 + Math.cos(b) * 0.032; return [Math.cos(a) * r, Math.sin(a) * r, Math.sin(b) * 0.032]; }, C.ink); for (let i = 0; i < 4; i++) k.at(0, 0, 0, () => k.box(0, -0.16, 0, 0.022, 0.32, 0.016, C.steel, 0.004), { rz: (i * Math.PI) / 4 }); });
    for (const s of [-1, 1]) k.box(x + s * 0.7, 0.9, z - 0.27, 0.04, 0.95, 0.04, C.dark, 0.01);
    const n = 9;
    for (let i = 0; i < n; i++) k.at(x - 0.82 + ((i + 0.5) * 1.64) / n, 1.84, z - 0.3, () => {
      const c = i % 2 ? C.white : C.red;
      k.at(0, 0, 0.44, () => k.box(0, -0.02, 0, 1.64 / n - 0.002, 0.035, 0.92, c, 0.008), { rx: 0.27 });
      k.at(0, -0.225, 0.885, () => k.blob(0, 0, 0, 0.088, 0.075, 0.016, c, { n: 8 }));
    });
  });
  k.to("spot_car", () => {});
  await (async () => { const old = k.into; k.into = "spot_car"; await k.piece("City/car_hatchback.gltf", 4.5, 0, 3.55, { s: [2.95, 2.95, 2.72], ry: Math.PI / 2, paint: repaint({ red: 0x35a7a0, grey: 0x5a6480 }) }); k.into = old; })();
  // lamp post, blue pavement tree, traffic mirror
  k.cyl(6.6, 0.08, 2.35, 0.1, 0.2, C.teal, 10); k.tube([[6.6, 0.2, 2.35, 0.055], [6.6, 1.9, 2.35, 0.045], [6.6, 2.6, 2.42, 0.04], [6.6, 2.75, 2.75, 0.035]], 0.045, C.teal, 8);
  k.lathe(6.6, 2.8, [[0, 2.86], [0.05, 2.84], [0.17, 2.74], [0.17, 2.74], [0, 2.73]], C.teal, 12); k.blob(6.6, 2.72, 2.8, 0.11, 0.07, 0.11, 0xfff2c0, { n: 9 });
  k.cyl(-8.3, 0, 3.3, 0.05, 1.7, C.steel, 8); k.at(-8.3, 1.72, 3.33, () => { k.lathe(0, 0, [[0, 0.03], [0.27, 0.03], [0.3, 0.015], [0.3, -0.015], [0, -0.015]], C.blue, 20); k.box(0, 0.03, 0, 0.32, 0.012, 0.09, C.white, 0.004); }, { rx: Math.PI / 2 });
  potted(k, 9.1, 0, 3.0, 2.3, C.magenta, 0xe58f6a);
  potted(k, -8.9, Y, 1.5, 1.7, C.sun, 0x66b3d9); potted(k, 4.05, Y, 1.3, 1.2, C.pink, 0xe58f6a);

  // ---------- shop corner ----------
  const house = (x0, x1, h, col, trim, shutter, i) => {
    const w = x1 - x0, x = (x0 + x1) / 2, z = -2.6;
    k.box(x, 0, z - 1.25, w - 0.03, h, 2.5, col, 0.05);
    k.box(x, h - 0.02, z - 1.22, w + 0.04, 0.14, 2.62, trim, 0.04);
    k.box(x, 0.1, z + 0.02, w - 0.32, 1.3, 0.06, 0x6d5560, 0.02);
    const F = h > 4 ? 3 : 2;
    for (let f = 1; f < F; f++) {
      const y = 0.55 + f * 1.32;
      k.box(x, y - 0.1, z + 0.18, w - 0.14, 0.1, 0.42, trim, 0.03);
      for (let q = 0; q < 7; q++) k.box(x - (w - 0.3) / 2 + (q * (w - 0.3)) / 6, y, z + 0.35, 0.035, 0.26, 0.035, shutter, 0.01);
      k.box(x, y + 0.24, z + 0.35, w - 0.2, 0.05, 0.06, shutter, 0.015);
      k.box(x, y + 0.04, z + 0.02, 0.78, 0.82, 0.06, 0x54707f, 0.02);
      for (const s of [-1, 1]) k.at(x + s * 0.44, y + 0.04, z + 0.09, () => { k.box(0, 0, 0, 0.36, 0.82, 0.045, shutter, 0.015); for (let r = 0; r < 4; r++) k.box(0, 0.09 + r * 0.18, 0.026, 0.27, 0.05, 0.025, mix(shutter, 0xffffff, 0.25), 0.006); }, { ry: -s * 0.3 });
      if ((f + i) % 2) { bush(k, x - 0.32, y + 0.1, z + 0.3, 0.24, 4, C.deep, { n: 7 }); flowers(k, x - 0.3, y + 0.12, z + 0.32, 0.34, 0.26, 0.16, 26, [C.magenta, 0xf06fae], 0.055); }
      else potted(k, x + 0.42, y, z + 0.22, 0.6, C.sun);
    }
    return { x, z, w };
  };
  const a = house(5.02, 6.68, 3.5, 0xffb59a, C.white, 0x4f8fd8, 0), b = house(6.72, 8.2, 4.7, 0x9adbc6, C.white, 0xf0a63c, 1), c2 = house(8.24, 9.78, 3.9, 0xa9c8f2, C.white, 0xe25a4c, 2);
  const awning = (x, w, col) => { const n = 8; for (let i = 0; i < n; i++) k.at(x - w / 2 + ((i + 0.5) * w) / n, 1.62, -2.55, () => { const c = i % 2 ? C.white : col; k.at(0, 0, 0.3, () => k.box(0, 0, 0, w / n - 0.002, 0.035, 0.66, c, 0.008), { rx: 0.42 }); k.at(0, -0.15, 0.6, () => k.blob(0, 0, 0, w / n / 2, 0.075, 0.015, c, { n: 8 })); }); };
  awning(a.x, a.w - 0.1, C.red); awning(b.x, b.w - 0.1, 0xf0739a); awning(c2.x, c2.w - 0.1, C.blue);
  for (const [h, cell, col] of [[a, SIGNS.taphoa, 0xffd35c], [b, SIGNS.trasua, 0xf7a9b8], [c2, SIGNS.books, 0x4a5fa8]]) { k.box(h.x, 1.62, h.z + 0.08, h.w - 0.16, 0.34, 0.08, col, 0.02); k.sign(cell, h.x, 1.79, h.z + 0.126, h.w - 0.3, 0.29); }
  for (const h of [a, b, c2]) k.sign(SIGNS.goods, h.x, 0.86, h.z + 0.056, h.w - 0.42, 0.86);
  // roofs: steel water tank, aerial plants
  k.at(7.4, 4.8, -3.6, () => { for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) k.box(sx * 0.26, 0, sz * 0.2, 0.05, 0.32, 0.05, C.teal, 0.01); k.at(0, 0.58, 0, () => k.lathe(0, 0, [[0, 0.5], [0.2, 0.48], [0.3, 0.4], [0.31, 0.1], [0.29, 0.08], [0.31, 0.06], [0.31, -0.4], [0.2, -0.48], [0, -0.5]], C.steel, 16), { rz: Math.PI / 2 }); });
  potted(k, 5.5, 3.62, -2.95, 1.1, C.pink); potted(k, 6.2, 3.62, -2.9, 0.9); potted(k, 9.3, 4.02, -2.95, 1.1, C.sun);
  k.to("spot_crates", () => {
    // drink crates, rice sacks
    const crate = (x, y, z, col, ry = 0) => k.at(x, y, z, () => {
      k.box(0, 0, 0, 0.56, 0.32, 0.4, col, 0.03);
      k.box(0, 0.25, 0, 0.5, 0.075, 0.34, mix(col, 0x3a2f50, 0.45), 0.01);
      for (const s of [-1, 1]) k.box(0, 0.12, s * 0.2, 0.3, 0.1, 0.012, mix(col, 0xffffff, 0.75), 0.004);
      for (let i = 0; i < 8; i++) { const bx = -0.18 + (i % 4) * 0.12, bz = i < 4 ? -0.08 : 0.08; k.lathe(bx, bz, [[0, 0.42], [0.022, 0.42], [0.022, 0.37], [0.045, 0.32]], i % 3 ? 0x4c9a5a : 0xd8413a, 6); }
    }, { ry });
    crate(6.3, 0.08, -1.55, C.red); crate(6.9, 0.08, -1.53, C.blue, 0.05); crate(6.32, 0.4, -1.55, C.sun, -0.06); crate(6.88, 0.4, -1.55, C.red, 0.03); crate(6.58, 0.72, -1.55, C.green, 0.08);
  });
  for (const [x, z, s] of [[5.35, -2.15, 1], [5.72, -2.2, 0.85]]) { k.blob(x, 0.08 + 0.24 * s, z, 0.21 * s, 0.27 * s, 0.17 * s, 0xf3e6cb, { n: 10, lump: 0.05 }); k.blob(x, 0.08 + 0.5 * s, z, 0.07 * s, 0.05 * s, 0.05 * s, 0xe25a4c, { n: 6 }); }
  k.to("spot_jars", () => {
    const jar = (x, z, s, col) => k.at(x, 0.08, z, () => {
      k.lathe(0, 0, [[0, 0.98], [0.05, 0.97], [0.06, 0.93], [0.25, 0.85], [0.28, 0.83], [0.25, 0.81]], C.wood, 14);
      k.lathe(0, 0, [[0.23, 0.83], [0.25, 0.81], [0.25, 0.78], [0.23, 0.75], [0.31, 0.66], [0.355, 0.5], [0.34, 0.32], [0.26, 0.1], [0.22, 0]], (_x, y) => (y > 0.52 && y < 0.6 ? mix(col, 0xffffff, 0.35) : vary(col, 0.02)), 18);
    }, { s });
    jar(8.36, -1.62, 1.12, C.clay); jar(8.95, -1.66, 1.0, 0xa8573a); jar(8.68, -1.4, 0.7, 0xd98a52);
    k.at(8.36, 1.17, -1.62, () => k.blob(0, 0.04, 0, 0.1, 0.05, 0.1, 0x9c6a45, { n: 8 }));
  });
  k.to("spot_bins", () => {
    const bin = (x, z, col, lid, ry) => k.at(x, 0.08, z, () => {
      k.surf(4, 4, (u, v) => { const i = Math.round(u * 4) % 4; const s = [0.2, 0.27, 0.27, 0.27, 0.27][0] + 0.08 * (1 - v); return [[-1, 1, 1, -1][i] * s, 0.1 + 0.76 * (1 - v), [1, 1, -1, -1][i] * s * 0.95]; }, col);
      k.box(0, 0.12, 0, 0.42, 0.72, 0.4, col, 0.06); k.box(0, 0.5, 0, 0.5, 0.36, 0.48, col, 0.05);
      k.at(0, 0.88, -0.02, () => { k.box(0, 0, 0, 0.6, 0.1, 0.58, lid, 0.045); k.box(0, 0.08, -0.05, 0.4, 0.05, 0.34, lid, 0.03); }, { rx: -0.05 });
      k.tube([[-0.2, 0.86, -0.34], [0.2, 0.86, -0.34]], 0.025, C.ink, 6); for (const s of [-1, 1]) k.at(s * 0.2, 0.09, -0.2, () => k.lathe(0, 0, [[0, 0.04], [0.09, 0.04], [0.09, -0.04], [0, -0.04]], C.ink, 10), { rz: Math.PI / 2 });
      k.surf(3, 1, (u, v) => { const i = Math.round(u * 3) % 3, q = (i / 3) * TAU; return [Math.sin(q) * 0.11 * v, 0.62 + Math.cos(q) * 0.11 * v, 0.247]; }, 0xffffff);
    }, { ry });
    bin(8.14, 1.25, C.green, 0x3f8f5c, 0.05); bin(8.78, 1.24, C.sun, 0xd98f28, -0.08);
  });
  // backdrop: rounded trees behind the school and the houses
  for (const [x, z, r] of [[-9.0, -6.6, 1.0], [-7.2, -6.9, 0.8], [4.95, -5.9, 0.95], [9.9, -4.9, 0.5]]) { k.cyl(x, 0, z, 0.13, 1.6, 0xa8755a, 7); bush(k, x, 2.2, z, r, 6, C.leaf, { n: 10, h: 0.7 }); }
}
