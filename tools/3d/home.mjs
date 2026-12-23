/** "Trong nhà": a tall house cut open. Bedroom back left, living room front left, kitchen right, attic loft at the back. */
import { mix, repaint, rnd, reseed, TAU, vary } from "./kit.mjs";
import { bush, C, flowers, potted, SIGNS, stool, tiledRoof } from "./yard.mjs";

const L = 0.42; // loft height
const wood = 0xc98a5a, oak = 0xe3b27a, walnut = 0x8f5a3c;

/** hanging cloth: soft vertical folds, both sides */
const drape = (k, x, y1, y0, z, w, col, { folds = 5, d = 0.05, flare = 1 } = {}) =>
  k.surf(folds * 6, 5, (u, v) => {
    const t = u * 2 - 1;
    return [x + t * (w / 2) * (1 + (flare - 1) * v), y1 + (y0 - y1) * v, z + Math.sin(u * folds * TAU) * d * (0.55 + 0.45 * v)];
  }, col, { closed: false, double: true });
const books = (k, x, y, z, w, h = 0.24, d = 0.18) => {
  const cols = [C.red, C.blue, C.sun, C.teal, C.pink, C.white, C.navy, C.leaf];
  let q = x - w / 2, i = Math.floor(rnd(8));
  while (q < x + w / 2 - 0.05) {
    const t = rnd(0.035, 0.065), hh = h * rnd(0.72, 1);
    k.box(q + t / 2, y, z, t - 0.004, hh, d, vary(cols[i++ % 8], 0.06), 0.006);
    q += t;
  }
};
const frame = (k, cell, x, y, z, w, h, col = wood, o = {}) => k.at(x, y, z, () => {
  k.box(0, -h / 2 - 0.05, -0.02, w + 0.1, h + 0.1, 0.05, col, 0.015);
  k.sign(cell, 0, 0, 0.012, w, h);
}, o);
/** window with sky, glazing bars and a sill */
const windowAt = (k, x, y, z, w, h, col = C.white) => {
  k.box(x, y, z, w + 0.16, h + 0.16, 0.08, col, 0.03);
  k.surf(1, 4, (u, v) => [x + (u - 0.5) * w, y + 0.08 + h * (1 - v), z + 0.045], (_x, yy) => mix(0xe9f7fb, 0x8fcdee, (yy - y) / h), { closed: false });
  k.blob(x - w * 0.2, y + h * 0.62, z + 0.045, 0.2, 0.09, 0.004, 0xffffff, { n: 8 }); k.blob(x - w * 0.08, y + h * 0.66, z + 0.045, 0.15, 0.1, 0.004, 0xffffff, { n: 8 });
  k.box(x, y + 0.08, z + 0.06, 0.05, h, 0.04, col, 0.01); k.box(x, y + 0.06 + h / 2, z + 0.06, w, 0.05, 0.04, col, 0.01);
  k.box(x, y - 0.03, z + 0.1, w + 0.3, 0.07, 0.24, col, 0.02);
};
const rug = (k, x, y, z, rx, rz, cols, n = 28) => cols.forEach((c, i) => { const s = 1 - i / cols.length; k.at(x, y + i * 0.004, z, () => k.lathe(0, 0, [[0, 0.014], [rx * s, 0.014], [rx * s, 0]], c, n), { s: [1, 1, rz / rx] }); });

export async function build(k) {
  reseed(23);
  // ---------- toy base: garden slab, house plinth ----------
  k.box(0, -0.62, 0.05, 19.4, 0.54, 11.9, 0xe8c9a0, 0.16);
  k.tiles(-9.55, -5.75, 9.55, 5.85, -0.075, 0.6, 0.6, (i, j) => vary((i + j) % 2 ? 0x9ed27c : 0x92c972, 0.03));
  k.box(0, -0.3, 0.0, 17.7, 0.285, 10.1, 0xf4e6cd, 0.04);
  for (let i = 0; i < 6; i++) k.lathe(-2.9 + i * 0.55 + rnd(-0.1, 0.1), 5.42 + 0.1 * (i % 2), [[0, -0.045], [0.2, -0.045], [0.22, -0.08]], 0xe9e2d2, 9);
  for (const [x, z, f] of [[-8.6, 5.42, C.pink], [-7.7, 5.45, C.sun], [7.8, 5.42, C.magenta], [8.7, 5.4, C.sun], [5.4, 5.45, C.pink]]) { bush(k, x, 0.0, z, 0.26, 4, C.leaf, { n: 7 }); flowers(k, x, 0.08, z, 0.24, 0.2, 0.2, 9, [f], 0.045); }

  // ---------- floors ----------
  const plank = (a, b) => (i, j) => vary((i * 3 + j * 5) % 4 === 0 ? b : a, 0.045);
  k.tiles(-8.7, -0.6, 2.2, 4.95, 0, 0.9, 0.225, plank(0xe9b67e, 0xdfa56b));
  k.tiles(-8.7, -4.85, -1.3, -0.6, 0, 0.9, 0.225, plank(0xf0cda4, 0xe6bd90));
  k.tiles(2.2, -1.65, 8.7, 4.95, 0, 0.5, 0.5, (i, j) => ((i + j) % 2 ? 0xfdf6e8 : 0xf0a48a)); // cement tiles
  k.box(2.2, 0, 1.65, 0.07, 0.012, 6.6, C.white, 0.004);
  k.box(-1.3 + 5, 0, -3.25, 10.0, L - 0.012, 3.2, 0xfff1dd, 0.02);
  k.tiles(-1.3, -4.85, 8.7, -1.65, L, 0.8, 0.2, plank(0xd89b66, 0xcb8b57));
  for (let i = 0; i < 9; i++) if (i !== 5 && i !== 4) k.box(-0.75 + i * 1.1, 0.09, -1.645, 0.86, 0.22, 0.02, 0xf6d9b8, 0.008);
  // stairs
  for (let i = 0; i < 4; i++) { k.box(4.2, 0, -0.86 - i * 0.225, 1.66, 0.105 * (i + 1), 0.24, i % 2 ? 0xfff1dd : 0xffe6c6, 0.015); k.box(4.2, 0.105 * (i + 1) - 0.022, -0.855 - i * 0.225, 1.7, 0.024, 0.25, wood, 0.008); }

  // ---------- walls ----------
  const back = -4.95;
  // bedroom: peach; attic: soft blue gable; sides step down toward the audience
  k.box(-5.05, 0, back, 7.6, 2.9, 0.2, 0xffe6d6, 0.03);
  k.box(-5.05, 0, back + 0.1, 7.5, 0.78, 0.06, C.white, 0.02); k.box(-5.05, 0.76, back + 0.12, 7.5, 0.06, 0.1, C.white, 0.02);
  for (let i = 0; i < 10; i++) k.box(-8.4 + i * 0.75, 0.1, back + 0.135, 0.55, 0.58, 0.015, 0xf7ecd9, 0.006);
  const wallTop = (x) => 4.15 - Math.abs(x - 3.75) * 0.34;
  for (let i = 0; i < 20; i++) { const x = -1.0 + i * 0.5; k.box(x, 0, back, 0.502, wallTop(x), 0.2, vary(0xdff3fa, 0.01), 0.004); }
  k.box(3.75, L, back + 0.11, 10.0, 0.16, 0.05, C.white, 0.015);
  // left wall and right wall, three heights each
  const side = (s, cols) => {
    k.box(s * 8.85, 0, -3.35, 0.2, s < 0 ? 2.9 : 2.38, 3.4, cols[0], 0.03);
    k.box(s * 8.85, 0, 0.0, 0.2, 2.2, 3.4, cols[1], 0.03);
    k.box(s * 8.85, 0, 3.25, 0.2, 0.62, 3.2, cols[1], 0.03);
    k.box(s * 8.85, 0.6, 3.25, 0.28, 0.07, 3.24, C.white, 0.02); k.box(s * 8.85, 2.18, 0.0, 0.28, 0.07, 3.44, C.white, 0.02);
    k.box(s * 8.85, s < 0 ? 2.88 : 2.36, -3.35, 0.28, 0.07, 3.44, C.white, 0.02);
  };
  // cut-away parts cast no shadow (bucket air_*), so the rooms stay sunny
  k.to("air_walls", () => { side(-1, [0xffc9ae, 0xbfe3d0]); side(1, [0xb9dcea, 0xffe09a]); });
  k.to("air_walls", () => {
  // rafters and purlins: the attic feels like an attic, but nothing hangs in front of the view
  const slope = (x0, x1) => { const dx = x1 - x0, y0 = wallTop(x0), y1 = wallTop(x1); const len = Math.hypot(dx, y1 - y0); return [(x0 + x1) / 2, (y0 + y1) / 2, len, Math.atan2(y1 - y0, dx)]; };
  for (const [a, b] of [[-1.35, 3.75], [3.75, 8.95]]) { const [x, y, len, rz] = slope(a, b); k.at(x, y - 0.03, back + 0.08, () => k.box(0, 0, 0, len + 0.08, 0.17, 0.46, walnut, 0.03), { rz }); }
  for (const x of [-0.4, 1.7, 5.8, 7.9]) k.box(x, L, back + 0.15, 0.13, wallTop(x) - L - 0.05, 0.13, wood, 0.02);
  k.box(3.75, 2.78, back + 0.16, 8.0, 0.14, 0.14, wood, 0.02);
  // tiled eave on the bedroom side
  tiledRoof(k, -9.05, -1.35, 2.86, back + 0.36, 3.34, back - 0.3, C.tile, { pitch: 0.2, rows: 3 });
  });
  // round attic window
  k.at(3.75, 3.35, back + 0.12, () => { k.lathe(0, 0, [[0, 0.02], [0.36, 0.02], [0.36, 0.05], [0.46, 0.05], [0.46, 0]], (x, _y, z) => (Math.hypot(x, z) > 0.355 ? C.white : 0x9fd6f1), 24); k.box(0, 0.02, 0, 0.72, 0.03, 0.05, C.white, 0.01); k.box(0, 0.02, 0, 0.05, 0.03, 0.72, C.white, 0.01); }, { rx: Math.PI / 2 });
  // low cut walls between the rooms
  const low = (x0, z0, x1, z1) => { k.box((x0 + x1) / 2, 0, (z0 + z1) / 2, x1 - x0, 0.46, z1 - z0, 0xffd9c4, 0.02); k.box((x0 + x1) / 2, 0.45, (z0 + z1) / 2, x1 - x0 + 0.06, 0.07, z1 - z0 + 0.06, C.white, 0.02); };
  low(-8.75, -0.72, -3.95, -0.48); low(-1.42, -4.85, -1.18, -0.48); low(-2.35, -0.72, -1.18, -0.48);
  // loft railing
  const rail = (x0, x1) => { k.box((x0 + x1) / 2, L + 0.46, -1.7, x1 - x0, 0.06, 0.09, wood, 0.02); const n = Math.round((x1 - x0) / 0.28); for (let i = 0; i <= n; i++) k.box(x0 + 0.03 + ((x1 - x0 - 0.06) * i) / n, L, -1.7, 0.045, 0.47, 0.045, i % n ? C.white : wood, 0.01); };
  rail(-1.1, 3.3); rail(5.1, 8.7);

  // ---------- the counting post: height marks of the children ----------
  k.box(-0.35, 0, 0.05, 0.3, 2.35, 0.3, oak, 0.04); k.box(-0.35, 0, 0.05, 0.42, 0.14, 0.42, C.white, 0.03); k.box(-0.35, 2.32, 0.05, 0.42, 0.1, 0.42, C.white, 0.03);
  for (let i = 0; i < 9; i++) k.box(-0.35 + 0.05, 0.5 + i * 0.18, 0.205, i % 3 ? 0.09 : 0.15, 0.022, 0.012, i % 3 ? walnut : C.red, 0.003);
  // conical hat on the post
  k.at(-0.17, 1.72, 0.05, () => k.lathe(0, 0, [[0, 0.17], [0.26, 0], [0, 0.02]], 0xf3dda6, 16), { rz: -Math.PI / 2 + 0.15 });

  // ---------- living room ----------
  rug(k, -4.45, 0, 2.95, 2.2, 1.1, [0x5aa7a0, 0xfff3dc, 0x5aa7a0, 0xf7c86a]);
  k.to("spot_sofa", () => {});
  { const old = k.into; k.into = "spot_sofa"; await k.piece("Furniture/couch_pillows.gltf", -4.6, 0, 1.74, { s: [0.76, 0.9, 0.62], paint: repaint({ blue: 0xf0785f, red: 0xf0785f, orange: 0xf0785f, yellow: C.sun, green: 0x5aa7a0, white: C.white, wood: walnut }) }); k.into = old; }
  // low table with the iced-tea set and a fruit plate
  k.box(-4.6, 0.3, 3.42, 1.2, 0.08, 0.66, wood, 0.03); for (const a of [-1, 1]) for (const b of [-1, 1]) k.box(-4.6 + a * 0.48, 0, 3.42 + b * 0.22, 0.08, 0.31, 0.08, walnut, 0.015);
  k.lathe(-4.85, 3.4, [[0, 0.62], [0.03, 0.62], [0.035, 0.58], [0.1, 0.55], [0.14, 0.47], [0.11, 0.39], [0, 0.38]], C.white, 12); k.tube([[-4.73, 0.45, 3.4], [-4.66, 0.5, 3.4], [-4.63, 0.57, 3.4]], 0.02, C.white, 6);
  for (const [x, z] of [[-4.55, 3.56], [-4.4, 3.32]]) k.cyl(x, 0.38, z, 0.04, 0.07, 0x9fd6c4, 8, 0.05);
  k.lathe(-4.2, 3.44, [[0, 0.4], [0.12, 0.42], [0.18, 0.45], [0.16, 0.4], [0, 0.38]], 0x6fa9dd, 12); for (let i = 0; i < 5; i++) k.blob(-4.2 + Math.sin(i * 1.4) * 0.07, 0.47 + (i === 4 ? 0.06 : 0), 3.44 + Math.cos(i * 1.4) * 0.07, 0.05, 0.05, 0.05, [C.red, C.sun, 0x8fc65a][i % 3], { n: 7 });
  // standing fan
  k.lathe(-6.35, 2.15, [[0, 0.06], [0.2, 0.05], [0.22, 0]], C.teal, 14); k.cyl(-6.35, 0.05, 2.15, 0.025, 0.95, C.steel, 8);
  k.at(-6.35, 1.08, 2.2, () => { k.surf(18, 5, (u, v) => { const a = u * TAU, b = v * TAU, r = 0.27 + Math.cos(b) * 0.02; return [Math.cos(a) * r, Math.sin(a) * r, 0.05 + Math.sin(b) * 0.05]; }, C.teal); for (let i = 0; i < 3; i++) k.at(0, 0, 0.04, () => k.blob(0, 0.13, 0, 0.075, 0.12, 0.012, 0xa9dbe8, { n: 8 }), { rz: (i * TAU) / 3 }); k.blob(0, 0, 0.05, 0.05, 0.05, 0.04, C.white, { n: 8 }); k.cyl(0, -0.06, -0.08, 0.07, 0.12, C.teal, 8); }, { ry: 0.35 });
  k.to("spot_shelf", () => {
    const x = -0.75, z = 3.35;
    k.box(x, 0, z, 1.52, 1.12, 0.46, oak, 0.03);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const cx = x - 0.48 + c * 0.48, y = 0.1 + r * 0.5; k.box(cx, y, z + 0.215, 0.42, 0.42, 0.04, 0xa8693f, 0.01); if ((r + c) % 3 !== 2) books(k, cx, y + 0.02, z + 0.19, 0.38, 0.36, 0.12); else { k.box(cx, y + 0.02, z + 0.2, 0.34, 0.26, 0.1, c ? C.pink : C.teal, 0.02); k.box(cx, y + 0.14, z + 0.253, 0.12, 0.05, 0.012, C.white, 0.004); } }
    k.box(x, 1.11, z, 1.6, 0.06, 0.52, C.white, 0.02);
    // globe, books lying down, a small pot of apricot blossom
    k.cyl(x - 0.5, 1.17, z, 0.1, 0.03, walnut, 10); k.blob(x - 0.5, 1.36, z, 0.15, 0.15, 0.15, (a, b, c) => (Math.sin(a * 21) + Math.cos(b * 17) + Math.sin(c * 19) > 0.35 ? 0x7cc47a : 0x5aa9e0), { n: 14 });
    k.box(x + 0.02, 1.17, z, 0.3, 0.06, 0.22, C.red, 0.012); k.box(x + 0.03, 1.23, z, 0.26, 0.05, 0.2, C.blue, 0.012);
    k.lathe(x + 0.5, z, [[0, 1.38], [0.05, 1.4], [0.045, 1.34], [0.11, 1.26], [0.07, 1.17], [0, 1.17]], 0x6fa9dd, 12);
    for (const [dx, dy, dz] of [[-0.22, 0.42, 0], [0.18, 0.5, 0.05], [0.02, 0.62, -0.05]]) { k.tube([[x + 0.5, 1.36, z], [x + 0.5 + dx * 0.4, 1.36 + dy * 0.6, z + dz], [x + 0.5 + dx, 1.36 + dy, z + dz]], 0.012, walnut, 5); for (let i = 1; i < 6; i++) k.blob(x + 0.5 + dx * (i / 5) + rnd(-0.04, 0.04), 1.4 + dy * (i / 5), z + dz + rnd(-0.04, 0.04), 0.045, 0.04, 0.045, C.sun, { n: 6 }); }
  });
  k.to("spot_plant", () => {
    const x = -7.4, z = 1.35;
    k.lathe(x, z, [[0, 0.5], [0.38, 0.5], [0.42, 0.58], [0.46, 0.58], [0.46, 0.52], [0.4, 0.44], [0.5, 0.28], [0.34, 0], [0, 0]], (_x, y) => (y > 0.18 && y < 0.36 ? 0x4f8fd8 : C.white), 20);
    k.lathe(x, z, [[0, 0.52], [0.4, 0.52]], 0x7d5a44, 14);
    bush(k, x, 0.72, z, 0.52, 7, C.deep, { n: 9, h: 0.8 });
    // big split leaves on arching stems
    for (let i = 0; i < 15; i++) { const a = i * 2.4, r = 0.32 + 0.3 * ((i * 7) % 5) / 5, y = 1.0 + 0.75 * (i / 14); const px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; k.tube([[x, 0.6, z], [x + Math.sin(a) * r * 0.45, y * 0.85, z + Math.cos(a) * r * 0.45], [px, y, pz]], 0.018, 0x4f9a5a, 5); k.at(px, y, pz, () => k.blob(0, 0, 0.12, 0.21, 0.025, 0.27, (_a, _b, c) => mix(0x4fae62, 0xb7e07c, Math.max(0, 0.5 - c)), { n: 11, lump: 0.1, f: 5 }), { ry: a, rx: 0.55 }); }
  });
  k.to("spot_piano", () => {
    const x = -7.33, z = 4.0;
    k.box(x, 0, z - 0.12, 1.5, 1.2, 0.36, 0x9c4f3c, 0.03); k.box(x, 1.18, z - 0.12, 1.56, 0.06, 0.42, 0xb9634a, 0.02);
    k.box(x, 0.56, z + 0.16, 1.5, 0.14, 0.38, 0x9c4f3c, 0.03); k.sign(SIGNS.keys, x, 0.705, z + 0.19, 1.34, 0.26, { rx: -Math.PI / 2 + 0.02 });
    for (const s of [-1, 1]) k.box(x + s * 0.68, 0, z + 0.26, 0.1, 0.58, 0.1, 0x9c4f3c, 0.02);
    k.box(x, 0.8, z + 0.075, 0.62, 0.3, 0.03, 0xb9634a, 0.01); k.box(x - 0.13, 0.84, z + 0.1, 0.23, 0.26, 0.015, C.white, 0.004); k.box(x + 0.13, 0.84, z + 0.1, 0.23, 0.26, 0.015, 0xfff3c9, 0.004);
    k.box(x + 0.5, 1.24, z - 0.12, 0.2, 0.24, 0.06, oak, 0.015); k.box(x + 0.5, 1.27, z - 0.085, 0.14, 0.17, 0.01, 0xbfe3f2, 0.003);
    k.lathe(x - 0.5, z - 0.12, [[0, 1.42], [0.06, 1.44], [0.08, 1.34], [0.05, 1.24], [0, 1.24]], C.teal, 10); flowers(k, x - 0.5, 1.46, z - 0.12, 0.13, 0.12, 0.13, 9, [C.pink, C.white], 0.05);
  });
  // left wall: drawings, calendar; doormat and slippers in front
  frame(k, SIGNS.art1, -8.735, 1.45, 0.2, 0.62, 0.62, C.white, { ry: Math.PI / 2 }); frame(k, SIGNS.art2, -8.735, 1.3, -0.95 + 2.0, 0.44, 0.44, C.sun, { ry: Math.PI / 2 });
  k.box(1.25, 0, 4.42, 1.1, 0.02, 0.5, 0x5aa7a0, 0.008); k.box(1.25, 0.012, 4.42, 0.94, 0.014, 0.36, 0x7cc3bb, 0.006);
  for (const [x, z, c, r] of [[1.0, 4.4, C.red, 0.1], [1.16, 4.38, C.red, 0.0], [1.42, 4.44, C.blue, -0.2], [1.57, 4.42, C.blue, 0.1]]) k.at(x, 0.025, z, () => { k.box(0, 0, 0, 0.1, 0.028, 0.23, c, 0.012); k.tube([[-0.045, 0.03, -0.02], [0, 0.065, -0.05], [0.045, 0.03, -0.02]], 0.014, C.white, 5); }, { ry: r });

  // ---------- bedroom ----------
  k.at(0, 0, 0, () => { rug(k, -6.4, 0, -1.55, 1.35, 0.58, [C.pink, C.white, 0xffd9e0]); });
  k.to("spot_bed", () => {
    const x = -6.55, z = -2.88;
    k.box(x, 0.02, z, 2.72, 0.32, 1.0, oak, 0.03); k.box(x, 0.32, z + 0.02, 2.6, 0.2, 0.94, C.white, 0.07);
    k.box(x + 0.42, 0.36, z + 0.03, 1.8, 0.2, 1.02, 0x6fa9dd, 0.07); k.box(x - 0.42, 0.4, z + 0.03, 0.24, 0.18, 1.03, C.white, 0.05);
    for (let i = 0; i < 5; i++) for (let j = 0; j < 3; j++) k.box(x - 0.1 + i * 0.32, 0.556, z - 0.3 + j * 0.32, 0.3, 0.014, 0.3, [C.sun, 0xf4a7b9, 0xa9d5ee, 0x9adbc6][(i + j * 2) % 4], 0.005);
    // tall back board with slats: this is what hides you
    k.box(x, 0.02, z - 0.5, 2.8, 1.12, 0.1, oak, 0.03); k.box(x, 1.1, z - 0.5, 2.9, 0.1, 0.16, C.white, 0.03);
    for (let i = 0; i < 9; i++) k.box(x - 1.16 + i * 0.29, 0.56, z - 0.44, 0.22, 0.46, 0.03, 0xf3cf9c, 0.01);
    for (const s of [-1, 1]) { k.box(x + s * 1.38, 0.0, z, 0.1, s < 0 ? 1.0 : 0.72, 1.08, oak, 0.03); k.box(x + s * 1.38, s < 0 ? 0.98 : 0.7, z, 0.15, 0.07, 1.14, C.white, 0.02); }
    k.at(x - 1.02, 0.6, z - 0.12, () => k.blob(0, 0, 0, 0.2, 0.12, 0.32, C.white, { n: 12 }), { rz: 0.35 }); k.at(x - 0.78, 0.58, z + 0.12, () => k.blob(0, 0, 0, 0.17, 0.1, 0.24, C.pink, { n: 12 }), { rz: 0.3 });
    // teddy bear
    k.at(x + 0.95, 0.57, z - 0.22, () => { const b = 0xb87a4e; k.blob(0, 0.15, 0, 0.15, 0.17, 0.13, b, { n: 10 }); k.blob(0, 0.38, 0.02, 0.13, 0.12, 0.12, b, { n: 10 }); for (const s of [-1, 1]) { k.blob(s * 0.1, 0.49, 0, 0.045, 0.045, 0.03, b, { n: 7 }); k.blob(s * 0.15, 0.2, 0.07, 0.05, 0.09, 0.05, b, { n: 7 }); k.blob(s * 0.1, 0.04, 0.13, 0.06, 0.06, 0.1, b, { n: 7 }); k.blob(s * 0.045, 0.41, 0.13, 0.014, 0.018, 0.01, C.ink, { n: 6 }); } k.blob(0, 0.35, 0.13, 0.05, 0.04, 0.03, 0xf0d2ae, { n: 8 }); }, { ry: -0.3 });
  });
  await k.piece("Furniture/lamp_standing.gltf", -7.95, 0, -4.35, { s: 0.72, paint: repaint({ blue: C.sun, red: C.sun, orange: C.sun, white: 0xfff2c0, green: C.sun }) });
  frame(k, SIGNS.art2, -6.0, 1.95, back + 0.14, 0.62, 0.62, C.white); frame(k, SIGNS.art1, -6.95, 1.85, back + 0.14, 0.5, 0.5, C.teal);
  k.box(-4.75, 1.62, back + 0.24, 1.05, 0.05, 0.24, wood, 0.012); books(k, -4.95, 1.67, back + 0.24, 0.5); k.blob(-4.46, 1.77, back + 0.24, 0.1, 0.1, 0.1, C.red, { n: 10 });
  windowAt(k, -2.55, 0.95, back + 0.12, 1.5, 1.15);
  k.to("spot_curtain", () => {
    k.tube([[-3.75, 2.42, -4.32], [-1.6, 2.42, -4.32]], 0.03, walnut, 8); for (const x of [-3.78, -1.57]) k.blob(x, 2.42, -4.32, 0.06, 0.06, 0.06, C.sun, { n: 8 });
    drape(k, -2.5, 2.4, 0.03, -4.02, 1.42, (x, _y, _z) => (Math.floor((x + 9) / 0.158) % 2 ? 0x4fa8a0 : 0x5fb9b0), { folds: 9, d: 0.055, flare: 1.04 });
    k.box(-2.5, 2.3, -4.02, 1.5, 0.16, 0.14, 0xf7c86a, 0.04);
    drape(k, -3.55, 2.4, 0.5, -4.2, 0.34, 0x4fa8a0, { folds: 3, d: 0.04, flare: 0.7 });
  });

  // ---------- attic loft ----------
  rug(k, 1.75, L, -2.9, 1.6, 0.95, [0xf7c86a, 0xfff3dc, 0xf0785f]);
  k.to("spot_tent", () => {
    const x = 1.75, z = -3.35, n = 8, H = 1.72, cols = [0xfff6e6, 0xf0785f];
    k.surf(48, 6, (u, v) => { const a = u * TAU; const f = 1 + 0.05 * Math.cos(a * n); const r = (0.1 + 0.8 * v ** 1.05) * f; return [x + Math.sin(a) * r, L + H * (1 - v), z + Math.cos(a) * r]; }, (px, _y, pz) => cols[Math.floor(((Math.atan2(px - x, pz - z) / TAU + 1) * n * 2 + 0.5)) % 2], { double: true });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; k.tube([[x + Math.sin(a) * 0.1, L + H - 0.1, z + Math.cos(a) * 0.1], [x - Math.sin(a) * 0.12, L + H + 0.26, z - Math.cos(a) * 0.12]], 0.022, walnut, 6); }
    // closed door flaps with a bow and bunting
    k.at(x, L, z, () => { k.at(0, 0.0, 0.94, () => k.surf(1, 5, (u, v) => [(u - 0.5) * 0.6 * v, 1.2 * (1 - v), 0.03 - 0.62 * (1 - v)], 0xf7c86a, { closed: false, double: true })); });
    for (let i = 0; i < 7; i++) { const a = -0.9 + i * 0.3; k.at(x + Math.sin(a) * 0.63, L + 0.68 - 0.07 * Math.cos(a * 2.6), z + Math.cos(a) * 0.63, () => k.surf(1, 1, (u, v) => [(u - 0.5) * 0.15 * (1 - v), -0.16 * v, 0.03 + 0.05 * v], [C.teal, C.sun, C.pink][i % 3], { closed: false, double: true }), { ry: a }); }
  });
  k.to("spot_trunk", () => {
    const x = 6.42, z = -3.32;
    k.box(x, L, z, 1.4, 0.6, 0.66, 0x7a4f8f, 0.04); k.box(x, L + 0.58, z, 1.46, 0.12, 0.72, 0x8d62a3, 0.05);
    for (const s of [-1, 0, 1]) k.box(x + s * 0.55, L, z, 0.1, 0.71, 0.74, 0xf0b354, 0.012); k.box(x, L + 0.42, z + 0.35, 0.18, 0.2, 0.05, C.sun, 0.015);
    k.box(x - 0.2, L + 0.7, z - 0.02, 0.86, 0.3, 0.52, 0xd9654a, 0.05); for (const s of [-1, 1]) k.box(x - 0.2 + s * 0.27, L + 0.7, z - 0.02, 0.06, 0.31, 0.54, C.dark, 0.01); k.tube([[x - 0.32, L + 0.84, z + 0.25], [x - 0.2, L + 0.87, z + 0.3], [x - 0.08, L + 0.84, z + 0.25]], 0.018, C.dark, 6);
    k.box(x - 0.16, L + 1.0, z, 0.6, 0.24, 0.42, 0x5aa7a0, 0.04); k.at(x + 0.48, L + 0.88, z, () => k.blob(0, 0, 0, 0.2, 0.2, 0.2, (a, b) => (Math.abs(b) < 0.045 ? C.white : a > 0 ? C.red : C.blue), { n: 14 }));
    // paper star lantern, kept from the autumn festival
    k.at(x + 0.82, L + 0.42, z + 0.3, () => { for (let i = 0; i < 5; i++) k.at(0, 0, 0, () => k.surf(4, 1, (u, v) => { const q = Math.round(u * 4) % 4; return v ? [0, 0.3, 0] : [[-0.1, 0, 0.1, 0][q], 0.08, [0, 0.06, 0, -0.06][q]]; }, i % 2 ? 0xf24a3d : 0xf7b93e), { rz: (i * TAU) / 5 }); k.blob(0, 0, 0, 0.11, 0.11, 0.07, C.sun, { n: 8 }); }, { ry: -0.25 });
  });
  // telescope by the round window, toy blocks, ball, floor cushions, string of lights
  k.at(4.55, L, -4.1, () => { for (let i = 0; i < 3; i++) { const a = (i * TAU) / 3; k.tube([[0, 0.62, 0], [Math.sin(a) * 0.26, 0, Math.cos(a) * 0.26]], 0.02, wood, 6); } k.at(0, 0.7, 0, () => { k.cyl(0, -0.3, 0, 0.07, 0.42, C.red, 12, 0.08); k.cyl(0, 0.1, 0, 0.1, 0.26, C.white, 12, 0.1); k.cyl(0, 0.34, 0, 0.115, 0.05, C.sun, 12); }, { rx: -0.9, ry: 0.4 }); });
  for (const [dx, y, dz, c, r] of [[-0.14, 0, 0, C.red, 0.1], [0.14, 0, 0.04, C.blue, -0.1], [0, 0.24, 0, C.sun, 0.3]]) k.at(-0.55 + dx, L + y, -4.0 + dz, () => k.box(0, 0, 0, 0.24, 0.24, 0.24, c, 0.03), { ry: r });
  for (let i = 0; i < 15; i++) { const x = -0.6 + i * 0.6; k.blob(x, 2.7 - 0.1 * Math.abs(Math.sin((i * Math.PI) / 3)), back + 0.27, 0.05, 0.065, 0.05, [C.sun, C.red, C.teal, C.pink][i % 4], { n: 7 }); }
  frame(k, SIGNS.art1, 0.62, 1.85, back + 0.14, 0.7, 0.7, walnut); frame(k, SIGNS.clock, 6.85, 2.05, back + 0.14, 0.58, 0.58, C.red);
  potted(k, 8.25, L, -4.35, 1.5, null, 0x6fa9dd); potted(k, 3.05, L, -4.5, 1.2, C.pink);

  // ---------- kitchen ----------
  k.to("spot_fridge", () => {
    const x = 6.98, z = -0.1;
    k.box(x, 0.05, z, 0.96, 1.7, 0.82, 0x8fd3c1, 0.09); k.box(x, 0, z, 0.86, 0.08, 0.74, C.ink, 0.02);
    k.box(x, 0.1, z + 0.405, 0.9, 1.0, 0.05, 0xa3dfcf, 0.02); k.box(x, 1.14, z + 0.405, 0.9, 0.56, 0.05, 0xa3dfcf, 0.02);
    for (const [y, h] of [[0.72, 0.3], [1.2, 0.22]]) k.box(x + 0.36, y, z + 0.45, 0.05, h, 0.05, C.white, 0.015);
    k.box(x - 0.2, 1.3, z + 0.434, 0.24, 0.28, 0.01, C.white, 0.003); k.box(x - 0.2, 1.5, z + 0.442, 0.05, 0.05, 0.01, C.red, 0.003); k.box(x + 0.06, 0.82, z + 0.434, 0.16, 0.18, 0.01, 0xffe08a, 0.003); k.box(x - 0.24, 0.72, z + 0.434, 0.18, 0.13, 0.01, C.pink, 0.003);
    k.box(x - 0.16, 1.75, z, 0.4, 0.2, 0.3, 0xe9a24b, 0.02); k.lathe(x + 0.24, z, [[0, 2.0], [0.12, 1.98], [0.15, 1.86], [0.11, 1.75], [0, 1.75]], C.red, 12);
    // side stand: rice cooker, thermos flask
    k.box(x + 0.72, 0, z, 0.44, 0.72, 0.66, C.white, 0.03); k.box(x + 0.72, 0.12, z + 0.33, 0.34, 0.48, 0.02, 0xf0a48a, 0.008);
    k.lathe(x + 0.72, z + 0.12, [[0, 1.08], [0.05, 1.07], [0.06, 1.03], [0.15, 1.0], [0.17, 0.95], [0.17, 0.78], [0.13, 0.72], [0, 0.72]], (_x, y) => (y > 0.94 ? C.white : C.red), 14);
    k.lathe(x + 0.72, z - 0.2, [[0, 1.3], [0.06, 1.3], [0.07, 1.2], [0.1, 1.15], [0.1, 0.72], [0, 0.72]], (_x, y) => (y > 1.17 ? C.steel : y < 0.8 ? C.steel : 0x4f8fd8), 12);
  });
  // counter along the right wall: sink, stove with a pot, tiles, shelf and window
  k.box(8.05, 0, 1.5, 0.92, 0.72, 1.9, 0x5aa7a0, 0.03); k.box(8.03, 0.71, 1.5, 1.0, 0.08, 1.98, C.white, 0.02); for (let i = 0; i < 4; i++) { k.box(7.585, 0.1, 0.81 + i * 0.46, 0.02, 0.52, 0.4, 0x7cc3bb, 0.008); k.box(7.57, 0.5, 0.81 + i * 0.46, 0.02, 0.04, 0.14, C.sun, 0.006); }
  k.box(8.72, 0.79, 0.8, 0.05, 0.5, 3.0 - 1.4, 0xfdf6e8, 0.01); for (let i = 0; i < 5; i++) for (let j = 0; j < 2; j++) k.box(8.69, 0.82 + j * 0.23, 0.14 + i * 0.32, 0.02, 0.2, 0.28, (i + j) % 2 ? 0x9adbc6 : C.white, 0.006);
  k.box(8.0, 0.785, 1.05, 0.56, 0.03, 0.56, C.steel, 0.01); k.box(8.0, 0.79, 1.05, 0.46, 0.03, 0.46, 0x9aa6bb, 0.01); k.tube([[8.36, 0.79, 1.05], [8.36, 1.1, 1.05], [8.2, 1.18, 1.05], [8.1, 1.08, 1.05]], 0.025, C.steel, 7);
  k.box(8.03, 0.785, 2.02, 0.66, 0.05, 0.68, C.ink, 0.015); k.lathe(8.02, 2.02, [[0, 1.16], [0.04, 1.16], [0.04, 1.12], [0.2, 1.1], [0.23, 1.08], [0.23, 0.86], [0.2, 0.84], [0, 0.84]], (_x, y) => (y > 1.09 ? C.steel : C.red), 16); for (const s of [-1, 1]) k.box(8.02, 1.0, 2.02 + s * 0.26, 0.1, 0.04, 0.07, C.ink, 0.01);
  k.at(8.72, 1.35, -0.55 + 0.9, () => windowAt(k, 0, -0.1, 0, 0.8, 0.62), { ry: -Math.PI / 2 });
  k.to("spot_table", () => {
    const x = 3.9, z = 2.55, R = 0.96, H = 0.84;
    // a plain cloth with a white hem: the tent is the striped thing in this house
    k.cyl(x, H - 0.05, z, R * 0.985, 0.05, 0x57b3c9, 40);
    for (const [v0, v1, c] of [[0, 0.84, 0x57b3c9], [0.84, 1, 0xfffaf0]]) k.surf(72, 4, (u, w) => { const a = u * TAU, v = v0 + (v1 - v0) * w; const r = (R + 0.05 * v) * (1 + 0.045 * Math.cos(a * 12) * v); return [x + Math.sin(a) * r, H - 0.02 - (H - 0.06) * v, z + Math.cos(a) * r]; }, c);
    // family meal under the mesh dome, bowls and chopsticks
    k.lathe(x, z, [[0, H + 0.4], [0.04, H + 0.4], [0.04, H + 0.36], [0.2, H + 0.32], [0.36, H + 0.17], [0.4, H + 0.01], [0.4, H + 0.01]], (_x, y) => (Math.floor((y - H) / 0.055) % 2 ? 0x8fd0f0 : 0xb9e4f8), 18); k.blob(x, H + 0.42, z, 0.05, 0.05, 0.05, C.red, { n: 8 });
    for (let i = 0; i < 4; i++) { const a = 0.6 + (i * TAU) / 4; const bx = x + Math.sin(a) * 0.68, bz = z + Math.cos(a) * 0.68; k.lathe(bx, bz, [[0, H + 0.03], [0.09, H + 0.05], [0.12, H + 0.09], [0.11, H + 0.05], [0.05, H], [0, H]], i % 2 ? 0x6fa9dd : C.white, 12); k.blob(bx, H + 0.07, bz, 0.085, 0.045, 0.085, C.white, { n: 8 }); k.at(bx, H + 0.012, bz, () => k.box(0.15, 0, 0, 0.012, 0.012, 0.26, walnut, 0.003), { ry: a }); }
  });
  for (const [x, z, c] of [[2.72, 3.12, C.red], [5.05, 3.05, C.blue], [5.02, 1.98, C.red], [3.55, 1.32, C.blue]]) stool(k, x, z, c, 0.34);
  k.to("spot_laundry", () => {
    const x = 2.9, z = -0.35;
    for (const s of [-1, 1]) { k.tube([[x + s * 0.8, 0.02, z - 0.18], [x + s * 0.8, 0.75, z], [x + s * 0.8, 1.42, z]], 0.025, C.steel, 6); k.tube([[x + s * 0.8, 0.02, z + 0.18], [x + s * 0.8, 0.75, z], [x + s * 0.8, 0.9, z]], 0.025, C.steel, 6); }
    k.tube([[x - 0.86, 1.4, z], [x + 0.86, 1.4, z]], 0.022, C.steel, 6);
    drape(k, x - 0.3, 1.41, 0.26, z + 0.02, 0.94, (px) => (Math.floor((px + 9) / 0.155) % 3 ? 0xfffaf0 : 0x6fa9dd), { folds: 4, d: 0.03 });
    drape(k, x + 0.33, 1.41, 0.32, z + 0.03, 0.46, 0xf7b93e, { folds: 2, d: 0.03 });
    // a small school shirt on its hanger
    k.at(x + 0.63, 0, z + 0.06, () => { k.box(0, 0.88, 0, 0.3, 0.42, 0.07, C.white, 0.03); for (const s of [-1, 1]) k.at(s * 0.18, 1.2, 0, () => k.box(0, -0.13, 0, 0.12, 0.22, 0.07, C.white, 0.025), { rz: s * 0.5 }); k.tube([[-0.05, 1.28, 0.045], [0, 1.16, 0.06], [0.05, 1.28, 0.045]], 0.022, C.red, 5); k.tube([[0, 1.3, 0], [0, 1.4, 0]], 0.01, C.steel, 5); });
    for (let i = 0; i < 4; i++) k.box(x - 0.7 + i * 0.27, 1.36, z + 0.02, 0.03, 0.1, 0.06, [C.red, C.teal, C.sun, C.pink][i], 0.008);
    k.lathe(x - 0.5, z + 0.12, [[0.0, 0.2], [0.2, 0.2], [0.24, 0.28], [0.26, 0.28], [0.26, 0.25], [0.2, 0], [0, 0]], 0xf0785f, 14); k.blob(x - 0.5, 0.27, z + 0.12, 0.19, 0.1, 0.19, C.white, { n: 9, lump: 0.1 });
  });
  k.to("spot_washer", () => {
    const x = 6.95, z = 3.35;
    k.box(x, 0.03, z, 0.84, 0.95, 0.72, C.white, 0.05); k.box(x, 0.8, z + 0.355, 0.8, 0.15, 0.03, 0xd6e2f0, 0.01); k.cyl(x + 0.26, 0.875, z + 0.37, 0.001, 0.0, C.white, 4);
    k.at(x, 0.44, z + 0.36, () => k.lathe(0, 0, [[0, 0.02], [0.2, 0.04], [0.2, 0.05], [0.28, 0.05], [0.29, 0]], (a, _y, b) => (Math.hypot(a, b) > 0.21 ? C.steel : b > 0.02 ? 0x5aa9e0 : 0xa9dbf5), 24), { rx: Math.PI / 2 });
    k.at(x + 0.26, 0.875, z + 0.37, () => k.lathe(0, 0, [[0, 0.03], [0.045, 0.03], [0.05, 0]], C.teal, 12), { rx: Math.PI / 2 }); k.box(x - 0.22, 0.84, z + 0.372, 0.22, 0.06, 0.012, 0x3a4f66, 0.004);
    k.box(x - 0.2, 0.98, z - 0.02, 0.24, 0.3, 0.16, 0x4f8fd8, 0.03); k.box(x - 0.2, 1.05, z + 0.062, 0.18, 0.13, 0.012, C.sun, 0.004); k.box(x + 0.16, 0.98, z, 0.34, 0.1, 0.3, C.pink, 0.03); k.box(x + 0.16, 1.07, z, 0.3, 0.09, 0.28, C.white, 0.03);
    k.lathe(x + 0.68, z + 0.02, [[0, 0.62], [0.2, 0.62], [0.24, 0.72], [0.27, 0.72], [0.27, 0.66], [0.21, 0], [0, 0]], (_x, y) => (Math.floor(y / 0.09) % 2 ? 0xe9b67e : 0xd99f64), 14); k.blob(x + 0.68, 0.7, z + 0.02, 0.2, 0.15, 0.2, 0x9adbc6, { n: 9, lump: 0.12 }); k.blob(x + 0.76, 0.78, z + 0.06, 0.1, 0.09, 0.1, C.red, { n: 8, lump: 0.1 });
  });
  frame(k, SIGNS.calendar, 8.735, 1.25, -1.25, 0.5, 0.48, C.red, { ry: -Math.PI / 2 });
}
