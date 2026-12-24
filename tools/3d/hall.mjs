/**
 * The hall: steps to sit on along the back wall, a low stage with a microphone, a wide floor to dance on, a block and a lamp.
 * Greys are not grey: the scene paints them with the quiz's own ramp (0 = g0 … 200 = g5, 40 a step). Real colours stay.
 */
import { reseed, rnd, TAU } from "./kit.mjs";
const { BLOCK, HALL, HALL_MIC, LAMP, STAGE, TIERS } = await import("../../packages/core/src/modes/hall/map.ts");
/** a step of the ramp, 0 to 5 */
const g = (k) => { const v = Math.round(Math.max(0, Math.min(5, k)) * 40); return (v << 16) | (v << 8) | v; };
const slab = (k, f, col, side, r = 0.035) => {
  k.box((f.x0 + f.x1) / 2, 0, (f.z0 + f.z1) / 2, f.x1 - f.x0, f.y - 0.05, f.z1 - f.z0, side, r);
  k.box((f.x0 + f.x1) / 2, f.y - 0.06, (f.z0 + f.z1) / 2, f.x1 - f.x0 + 0.05, 0.06, f.z1 - f.z0 + 0.05, col, 0.025);
};

export async function build(k) {
  reseed(41);
  const B = HALL.bounds, X = 17, H = 9;
  // ---------- floor: long boards, two tones, wider than any picture ----------
  k.tiles(-X, -4.4, X, 9.2, 0, 1.7, 0.425, (i, j) => g(3.42 + ((i * 7 + j * 3) % 5) * 0.035 + rnd(-0.03, 0.03)));
  // ---------- back wall: panels with fine ribs low down, plain above (code and QR stand there) ----------
  const Z = -4.46;
  k.to("static", () => {
    k.box(0, 0, Z - 0.1, X * 2, H, 0.2, g(1.35), 0.01);
    for (let x = -16.9; x < X; x += 0.2) k.box(x, 0.12, Z + 0.03, 0.12, 2.75, 0.07, g(1.75), 0.02);
    k.box(0, 0, Z + 0.05, X * 2, 0.13, 0.12, g(2.3), 0.02);
    k.box(0, 2.87, Z + 0.05, X * 2, 0.09, 0.13, g(2.5), 0.02);
  });
  // ---------- steps with cushions ----------
  for (let i = TIERS.n; i > 0; i--) {
    const z0 = TIERS.z0, z1 = z0 + TIERS.deep * (TIERS.n - i + 1), y = TIERS.rise * i;
    slab(k, { x0: TIERS.x0, x1: TIERS.x1, z0, z1, y }, g(4.35), g(3.0));
  }
  // the steps end in low walls
  for (const x of [TIERS.x0 - 0.07, TIERS.x1 + 0.07]) k.box(x, 0, TIERS.z0 + TIERS.deep * TIERS.n * 0.5 - 0.02, 0.1, TIERS.rise * TIERS.n + 0.16, TIERS.deep * TIERS.n - 0.04, g(2.5), 0.03);
  // ---------- stage: light top, dark edge, curtain, microphone ----------
  slab(k, STAGE, g(4.75), g(2.2));
  const cx = (STAGE.x0 + STAGE.x1) / 2, w = STAGE.x1 - STAGE.x0;
  k.surf(120, 6, (u, v) => { const x = cx + (u - 0.5) * (w + 0.5); return [x, 3.5 - v * 3.2, Z + 0.24 + Math.sin(u * TAU * 13) * 0.085 * (0.7 + 0.3 * v)]; }, (x) => g(2.25 + 0.55 * Math.sin(((x - cx) / (w + 0.5) + 0.5) * TAU * 13)), { closed: false, double: true });
  k.tube([[cx - w / 2 - 0.45, 3.52, Z + 0.24], [cx + w / 2 + 0.45, 3.52, Z + 0.24]], 0.045, 0xd9b36a, 8);
  for (const s of [-1, 1]) k.blob(cx + s * (w / 2 + 0.48), 3.52, Z + 0.24, 0.09, 0.09, 0.09, 0xd9b36a, { n: 10 });
  const { x, z } = HALL_MIC, y = STAGE.y;
  k.cyl(x, y, z, 0.17, 0.03, 0x2a2833, 20, 0.15);
  k.cyl(x, y + 0.02, z, 0.017, 0.68, 0xc9ccd6, 8);
  k.tube([[x, y + 0.69, z], [x + 0.02, y + 0.735, z - 0.06]], 0.02, 0x2a2833, 8);
  k.tube([[x + 0.02, y + 0.725, z - 0.05, 0.022], [x + 0.035, y + 0.775, z - 0.12, 0.032]], 0.03, 0x34323f, 10);
  k.blob(x + 0.04, y + 0.8, z - 0.15, 0.052, 0.052, 0.052, 0xd3d6df, { n: 14 });
  // two speakers and a pot of leaves close the stage
  for (const s of [-1, 1]) k.at(cx + s * (w / 2 - 0.32), y, STAGE.z0 + 0.38, () => {
    k.box(0, 0, 0, 0.46, 0.98, 0.36, 0x2c2a36, 0.04);
    k.at(0, 0.32, 0.182, () => k.lathe(0, 0, [[0, 0.006], [0.1, 0.012], [0.16, 0.02], [0.17, 0]], 0x4a4757, 20), { rx: Math.PI / 2 });
    k.at(0, 0.74, 0.182, () => k.lathe(0, 0, [[0, 0.006], [0.06, 0.012], [0.09, 0.018], [0.1, 0]], 0x4a4757, 18), { rx: Math.PI / 2 });
  });
  // ---------- things to meet at ----------
  slab(k, BLOCK, g(4.9), g(2.6), 0.06);
  k.cyl(LAMP.x, 0, LAMP.z, 0.24, 0.05, g(2), 24);
  k.blob(LAMP.x, 0.42, LAMP.z, 0.4, 0.4, 0.4, 0xfff0cf, { n: 28 });
  // ---------- side: tall plants, where nobody walks ----------
  for (const [px, pz, s] of [[-7.15, -3.7, 1.15], [7.2, -3.6, 1.2], [-7.4, 1.4, 0.95], [7.5, 0.6, 1]]) k.at(px, 0, pz, () => {
    k.lathe(0, 0, [[0, 0.44], [0.27, 0.44], [0.27, 0.44], [0.3, 0.41], [0.22, 0], [0.22, 0], [0, 0]], g(4.6), 24);
    k.cyl(0, 0.4, 0, 0.25, 0.03, 0x5a4238, 20);
    for (let i = 0; i < 11; i++) {
      const a = (i / 11) * TAU + rnd(-0.2, 0.2), l = rnd(0.75, 1.25), out = rnd(0.28, 0.6);
      k.at(0, 0.42, 0, () => k.surf(4, 7, (u, v) => {
        const t = v, wv = Math.sin(Math.PI * Math.min(1, 0.08 + t * 0.92)) * 0.095, sx = (u - 0.5) * 2 * wv;
        return [sx, l * t * (1 - 0.22 * t * t), out * t * t + Math.abs(sx) * 0.35];
      }, (_x, yy) => (yy > l * 0.5 ? 0x5d9f5a : 0x437f4b), { closed: false, double: true }), { ry: a });
    }
  }, { s });
  // ---------- the hall goes on towards us: a runner on the floor in front ----------
  k.box(0, 0, B.z1 + 0.16, 13.4, 0.012, 0.07, g(4.6), 0.004);
}
