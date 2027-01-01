/** The three rooms, the packing machine, handles, hands and pieces of topping, in the places of three/tea/place.ts. */
import { bake, ball, blob, Kit, KIND, lathe, pill, rbox, ring, S, thin, tube } from "./geo.mjs";
import * as P from "../../../apps/web/src/three/tea/place.ts";
import { ING_COLORS } from "../../../apps/web/src/three/tea/shape.ts";
import { TOPPERS } from "./cup.mjs";
const TILE = 6, SKY = 7, rnd = (s) => () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646;
/** a tone of the quiz: 0 = its dark, 1 = its light; `up` lifts it a little */
const hue = (l, gloss = 0.35, up = 0) => ({ kind: KIND.theme, color: [l, up, 0], gloss });
const CREAM = { color: "#fbf1e6", gloss: 0.5 }, STEEL = { color: "#cfd5db", gloss: 0.86 }, STEEL2 = { color: "#aab2ba", gloss: 0.8 }, DARK = { color: "#3c3a40", gloss: 0.5 }, WOOD = { color: "#bd8048", gloss: 0.4 }, RED = { color: "#dc2f38", gloss: 0.9 }, BRASS = { color: "#d9a441", gloss: 0.8 };
const at = (x, y, z, more = {}) => ({ at: [x, y, z], ...more });
const box = (k, w, h, d, x, y, z, o, e = 0.04) => k.add(rbox(w, h, d, Math.min(e, w / 2.01, h / 2.01, d / 2.01), o), at(x, y, z));
const W = 11; // rooms are wide enough for a laptop

function wall(k) {
  const g = new Kit(), nx = 26, ny = 22, H = 11; // vertices for the occlusion to lie on
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) g.vert([(i / nx - 0.5) * W, (j / ny - 0.5) * H, P.WALL_Z], [0, 0, 1], { kind: TILE, color: [1, 0, 0], gloss: 0.3 });
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i; g.tri(a, a + 1, a + nx + 1).tri(a + 1, a + nx + 2, a + nx + 1); }
  k.add(g);
  box(k, W, 0.16, 0.05, 0, 2.28, P.WALL_Z + 0.02, hue(0.25), 0.015); // the painted band
  box(k, W, 0.07, 0.34, 0, 2.78, P.WALL_Z + 0.17, { ...CREAM, cut: 0.5 }, 0.025);
  return k;
}
/** two or three quiet things on the board */
function things(k, which) {
  const y = 2.815, z = P.WALL_Z + 0.18;
  const stack = (x, n) => { for (let i = 0; i < n; i++) k.add(lathe([[0.1, 0], [0.135, 0.2], [0.145, 0.205], [0.145, 0.22]], 14, { ...CREAM, color: "#ffffff" }), at(x, y + i * 0.055, z)); };
  const jar = (x, c, l) => { k.add(pill(0.13, 0.3, 0.03, 16, { color: c, gloss: 0.8 }), at(x, y, z)).add(pill(0.11, 0.07, 0.02, 16, hue(l)), at(x, y + 0.3, z)); };
  const plant = (x) => { k.add(lathe([[0.09, 0], [0.13, 0.2], [0.13, 0.22], [0, 0.2]], 14, hue(0.5)), at(x, y, z)); const R = rnd(3); for (let i = 0; i < 9; i++) k.add(ball(1, 7, { rows: 4, color: i % 2 ? "#5f9a52" : "#7bb368", gloss: 0.4, sss: 0.4 }), at(x + (R() - 0.5) * 0.24, y + 0.27 + R() * 0.2, z + (R() - 0.5) * 0.12, { scale: [0.05, 0.11, 0.03], turn: [R() - 0.5, R() * 3, (R() - 0.5) * 1.6] })); };
  if (which === 0) { stack(-0.9, 6); jar(-0.45, "#f0ddc4", 0.3); plant(1.0); }
  if (which === 1) { plant(-1.1); jar(0.62, "#c98d58", 0.7); jar(0.98, "#8fb548", 0.3); }
  if (which === 2) { stack(1.1, 4); stack(0.78, 7); plant(-0.95); }
}
/** steel pipe from room to room, always at the same height */
const PIPE = 1.95;

// ---------- Kho
function kho() {
  const k = new Kit(); wall(k); things(k, 0);
  for (const y of [P.TANKS[0][1], P.TANKS[4][1], P.TANKS[8][1]]) {
    box(k, W, 0.1, 1.0, 0, y - 0.05, -0.15, { ...CREAM, cut: 0.25 }, 0.035);
    box(k, W, 0.07, 0.07, 0, y - 0.125, 0.27, hue(0.15), 0.02);
  }
  P.TANKS.forEach(([x, y, z], i) => {
    const r = P.TANK.r, top = y + P.TANK.foot + P.TANK.h;
    k.add(lathe([[r + 0.045, 0], [r + 0.045, 0.045], [r + 0.03, 0.06], [r + 0.012, 0.06], [r + 0.012, 0.085], [r - 0.01, 0.085]], 26, STEEL), at(x, y, z));
    k.add(lathe([[r + 0.012, -0.03], [r + 0.03, -0.02], [r + 0.03, 0.045], [r + 0.015, 0.06], [0.15, 0.085], [0.12, 0.09], [0.115, 0.14], [0.085, 0.145], [0.08, 0.1]], 26, STEEL), at(x, top, z));
    k.add(lathe([[0.08, 0], [0, 0.0]], 14, DARK), at(x, top + 0.11, z));
    // … and wears the colour of its bottle in Pha chế
    if (i > 7) k.add(lathe([[r + 0.034, -0.02], [r + 0.036, 0.045], [r + 0.018, 0.066], [0.155, 0.091], [0.125, 0.095]], 26, { color: ["#ffb81c", "#5a382b", "#ffffff"][i - 8], gloss: 0.7 }), at(x, top, z));
    // the covers look alike as liquids: each tank shows what lies on the cup
    if (i > 7) k.add(new Kit().add(TOPPERS[i - 8]()).paint({ kind: KIND.plain }), at(x + [0, 0.02, 0.03][i - 8], y + [-0.52, -0.545, -0.5][i - 8], r + 0.1, { scale: 0.46 }));
  });
  // pipes: from every board to the rising pipe, which leaves for Pha chế
  k.add(tube([[1.6, -2.6, -1.2], [1.6, PIPE - 0.3, -1.2], [1.75, PIPE, -1.2], [4, PIPE, -1.2]], 0.075, 10, STEEL2));
  for (const y of [0.28, -1.06, -2.4]) k.add(tube([[-4, y, -1.2], [1.62, y, -1.2]], 0.05, 8, STEEL2)).add(ring(0.06, 0.035, 12, 6, BRASS), at(1.3, y, -1.2, { turn: [0, 0, Math.PI / 2] }));
  // the floor board under everything
  box(k, W, 0.5, 1.6, 0, -3.3, 0.1, hue(0.2), 0.05);
  // pump house
  const [px, py, pz] = P.PUMP;
  k.add(pill(0.31, 0.1, 0.03, 26, DARK), at(px, py, pz)).add(lathe([[0.25, 0.1], [0.23, 0.14], [0.21, 0.5], [0.24, 0.54], [0.24, 0.6], [0.21, 0.63], [0.08, 0.66], [0.07, 0.7], [0.045, 0.7]], 26, hue(0.3, 0.75)), at(px, py, pz));
  k.add(ring(0.235, 0.022, 26, 8, BRASS), at(px, py + 0.2, pz)).add(tube([[px, py + 0.3, pz - 0.2], [px + 0.2, py + 0.3, pz - 0.6], [1.6, py + 0.3, -1.2]], 0.06, 8, STEEL2));
  return k;
}
const pumpArm = () => new Kit().add(tube([[0, -0.3, 0], [0, 0.5, 0]], 0.042, 10, STEEL)).add(tube([[-0.25, 0.53, 0], [0.25, 0.53, 0]], (t) => 0.082 + 0.02 * Math.sin(t * Math.PI), 14, { ...WOOD, rows: 6, cap: 3 })).add(ring(0.085, 0.02, 14, 6, BRASS), at(-0.215, 0.53, 0, { turn: [0, 0, Math.PI / 2] })).add(ring(0.085, 0.02, 14, 6, BRASS), at(0.215, 0.53, 0, { turn: [0, 0, Math.PI / 2] }));
/** end of the hose: points down, its tip at 0 */
const nozzle = () => new Kit().add(lathe([[0, 0], [0.075, 0], [0.085, 0.03], [0.085, 0.09], [0.15, 0.1], [0.165, 0.13], [0.165, 0.2], [0.145, 0.23], [0.095, 0.25], [0.085, 0.36], [0, 0.37]], 20, { ...RED, gloss: 0.8 })).add(ring(0.155, 0.024, 20, 8, BRASS), at(0, 0.165, 0));

// ---------- Pha chế
function pha() {
  const k = new Kit(); wall(k); things(k, 1);
  box(k, W, 0.1, 2.72, 0, P.DESK - 0.05, -0.28, { ...CREAM, cut: 0.25 }, 0.04);
  box(k, W, 3, 0.2, 0, P.DESK - 1.6, 0.9, hue(0.2, 0.35), 0.04);
  for (const y of [P.BOWLS[0][1], P.BOTTLES[0][1]]) { box(k, W, 0.1, 0.92, 0, y - 0.05, 1.42, { ...CREAM, cut: 0.25 }, 0.035); box(k, W, 0.06, 0.06, 0, y - 0.12, 1.8, hue(0.05), 0.02); }
  // tea machine: one long steel body, four taps, four glasses on it
  box(k, 3.3, 0.3, 0.56, 0, 1.0, -0.08, { ...STEEL, cut: 0.38, round: 3 }, 0.1);
  box(k, 3.36, 0.05, 0.6, 0, 0.86, -0.08, hue(0.25, 0.6), 0.02);
  for (const x of [-1.72, 1.72]) box(k, 0.14, 1.95, 0.5, x, 0.25, -0.12, { ...STEEL2, cut: 0.4 }, 0.05);
  P.TAPS.forEach((x, i) => {
    k.add(lathe([[0.05, 0], [0.065, 0.005], [0.07, 0.05], [0.1, 0.07], [0.1, 0.16]], 18, DARK), at(x, P.TAP.y, P.TAP.z));
    k.add(ring(0.1, 0.02, 18, 8, BRASS), at(x, P.TAP.y + 0.09, P.TAP.z));
    // the plate one presses has the colour of the tea
    k.add(new Kit().add(pill(0.125, 0.05, 0.02, 22, { color: ING_COLORS[i], gloss: 0.85 }), { turn: [Math.PI / 2, 0, 0] }), at(x, 1.0, 0.195));
    const r = P.TAP.r, y = P.TAP.tank; k.add(lathe([[r + 0.03, -0.03], [r + 0.03, 0.03], [r + 0.012, 0.045], [r - 0.01, 0.045]], 24, STEEL2), at(x, y, 0)).add(lathe([[r + 0.012, -0.02], [r + 0.03, 0], [r + 0.02, 0.04], [0.1, 0.07], [0.05, 0.075], [0.05, 0.11], [0, 0.115]], 24, STEEL), at(x, y + P.TAP.h, 0));
  });
  k.add(tube([[-4, PIPE, -1.2], [-1.9, PIPE, -1.2], [-1.62, PIPE, -0.9], [-1.62, PIPE, 0], [-1.55, PIPE - 0.02, 0], [1.14, PIPE - 0.02, 0]], 0.045, 8, { ...STEEL2, rows: 20 }));
  // tray rail to the hatch
  box(k, 3.0, 0.03, 0.5, -0.1, P.DESK + 0.012, -0.92, STEEL2, 0.012);
  const [hx, hy, hz] = P.HATCH; box(k, 1.0, 1.28, 0.1, hx, hy + 0.62, hz - 0.03, hue(0.2, 0.5), 0.05); box(k, 0.8, 1.08, 0.06, hx, hy + 0.54, hz + 0.02, { color: "#1f1a1c", gloss: 0.1 }, 0.02);
  // lever house
  const [lx, ly, lz] = P.LEVER; box(k, 0.3, 0.56, 0.44, lx + 0.16, ly - 0.02, lz, hue(0.45, 0.75), 0.08); k.add(new Kit().add(pill(0.17, 0.14, 0.03, 24, STEEL), { turn: [0, 0, Math.PI / 2] }), at(lx + 0.05, ly, lz + 0.02)); box(k, 0.44, 0.06, 0.56, lx + 0.14, P.BOTTLES[0][1] + 0.02, lz, DARK, 0.02);
  P.BOWLS.forEach(([x, y, z]) => k.add(bowl(), at(x, y, z)));
  return k;
}
const bowl = () => lathe([[0, 0.02], [0.17, 0], [0.19, 0.012], [0.255, 0.1], [P.BOWL_R, 0.205], [P.BOWL_R + 0.014, 0.215], [P.BOWL_R + 0.004, 0.228], [P.BOWL_R - 0.014, 0.215], [0.24, 0.11], [0.17, 0.05], [0, 0.045]], 28, { color: "#ffffff", gloss: 0.8, sss: 0.3 });
const door = () => box(new Kit(), 0.78, 1.06, 0.05, 0, 0.53, 0, { ...STEEL, cut: 0.3 }, 0.02).add(tube([[-0.2, 0.2, 0.05], [0.2, 0.2, 0.05]], 0.028, 8, DARK));
/** turns about its hub, points up at rest */
const leverArm = () => new Kit().add(tube([[0, 0, 0], [0, 0.56, 0]], 0.042, 10, STEEL)).add(ball(0.155, 20, RED), at(0, 0.66, 0)).add(pill(0.085, 0.06, 0.02, 16, STEEL2), at(0, 0.47, 0));
/** squeezing bottle without its glass: foot, collar, nozzle; the middle of the glass is open */
const bottle = (i) => { const { r, h } = P.BOTTLE, c = ["#ffb81c", "#5a382b", "#ffffff"][i]; return new Kit().add(lathe([[0, 0], [r + 0.012, 0], [r + 0.024, 0.015], [r + 0.024, 0.05], [r + 0.004, 0.062], [r - 0.01, 0.062]], 22, STEEL)).add(lathe([[r, -0.02], [r + 0.02, -0.01], [r + 0.02, 0.03], [r - 0.02, 0.07], [0.09, 0.13], [0.075, 0.15], [0.075, 0.17]], 22, { color: c, gloss: 0.75, sss: 0.2 }), at(0, 0.06 + h, 0)).add(lathe([[0.075, 0], [0.085, 0.01], [0.085, 0.05], [0.055, 0.07], [0.03, 0.19], [0.018, 0.2], [0, 0.19]], 16, STEEL2), at(0, 0.23 + h, 0)).add(new Kit().add(TOPPERS[i]()).paint({ kind: KIND.plain }), at([0, 0.015, 0.02][i], [-0.36, -0.37, -0.35][i], r + 0.045, { scale: 0.34 })); };

// ---------- pieces of topping: in the hand, and heaped in the bowl from the ground up, so that fewer of them is a lower heap
const berry = (o = {}) => { const two = (x, y) => S.capsule([x, y, 0], [0.04, 0.038, 0], [0, -0.084, 0], 0.08, 0.034), d2 = (q) => S.join(two(q[0], q[1]), two(-q[0], q[1]), 0.02); return blob((p) => S.slab(d2(p), p[2], 0.032, 0.02), [-0.17, -0.17, -0.06], [0.17, 0.17, 0.06], 0.014, 120, { gloss: 0.8, sss: 0.35, color: (p) => { const d = -d2(p); return d < 0.022 || Math.abs(p[2]) < 0.022 ? "#dd1f2c" : d < 0.055 ? "#f7808a" : "#ffe4dc"; }, ...o }); };
const PIECES = [
  () => ball(0.094, 11, { color: "#25110b", gloss: 1, rows: 6 }),
  () => { const k = rbox(0.23, 0.16, 0.19, 0.035, { cut: 0.08, color: "#ffc53a", gloss: 0.85, sss: 0.5, round: 1 }); return k.paint({ color: (p) => (p[1] > 0.035 ? "#8f4210" : "#ffc53a") }); },
  () => rbox(0.15, 0.15, 0.15, 0.022, { round: 1, gloss: 1, sss: 0.9 }),
  () => berry(),
];
const JELLY = ["#2cc3ef", "#ff66a6", "#9fe23c"];
const COUNT = P.HEAP;
function heap(t) {
  const k = new Kit(), R = rnd(17 + t), n = COUNT[t], spots = [], per = [0.096, 0.13, 0.1, 0.1][t], one = PIECES[t](), ends = [];
  // dropped one after the other: each lies on the lowest free place
  for (let i = 0; i < n; i++) {
    let best = null;
    for (let j = 0; j < 90; j++) {
      const a = R() * 6.283, r = Math.sqrt(R()) * (P.BOWL_R - per * 0.72), x = Math.sin(a) * r, z = Math.cos(a) * r; let y = 0.05 + Math.max(0, (r + per * 0.5 - 0.17)) * 1.15 + per * 0.8;
      for (const s of spots) { const d = Math.hypot(x - s[0], z - s[2]), D = per * 1.84; if (d < D) y = Math.max(y, s[1] + Math.sqrt(D * D - d * d) * 0.86); }
      if (!best || y < best[1]) best = [x, y, z];
    }
    spots.push(best);
    const p = new Kit().add(one); if (t === 2) p.paint({ color: JELLY[i % 3] });
    k.add(p, at(...best, { turn: t === 0 ? [0, 0, 0] : t === 1 ? [(R() - 0.5) * 0.5, R() * 3, (R() - 0.5) * 0.5] : t === 2 ? [R() * 3, R() * 3, 0] : [-0.5 + R() * 0.5, (R() - 0.5) * 1.2, R() * 6] }));
    ends.push(k.i.length);
  }
  return k;
}
function held(t) { const k = new Kit(), one = PIECES[t](), s = [[0, 0, 0.02], [0.15, 0.01, 0], [-0.15, 0.015, -0.01], [0.07, 0.12, 0.03], [-0.08, 0.13, 0.01]].slice(0, [5, 2, 5, 3][t]); if (t === 1) s.splice(0, 2, [-0.1, 0, 0], [0.13, 0.03, 0.02]); s.forEach((p, i) => { const q = new Kit().add(one); if (t === 2) q.paint({ color: JELLY[i % 3] }); k.add(q, at(...p, { turn: [0.2 * i, 0.7 * i, 0.3 * i * (i % 2 ? 1 : -1)] })); }); return k; }

// ---------- Giao
function giao() {
  const k = new Kit(); wall(k); things(k, 2);
  // the street behind the guests, seen through a wide window: only light
  box(k, 3.5, 2.05, 0.06, 0, 1.12, P.WALL_Z + 0.03, hue(0.25, 0.4), 0.03); k.add(rbox(3.3, 1.87, 0.03, 0.01, { kind: SKY, color: "#ffffff", cut: 0.4 }), at(0, 1.12, P.WALL_Z + 0.06));
  for (const x of [-0.55, 0.55]) box(k, 0.05, 1.9, 0.05, x, 1.12, P.WALL_Z + 0.09, hue(0.25, 0.4), 0.015);
  box(k, W, 0.1, 0.72, 0, P.COUNTER - 0.05, -0.42, { ...CREAM, cut: 0.25 }, 0.04); box(k, W, 3.2, 0.3, 0, P.COUNTER - 1.7, -0.5, { kind: TILE, color: [1, 0, 0], gloss: 0.3, cut: 0.3 }, 0.04); // the same tiles as in the other rooms
  // ledge for the bags
  box(k, 1.78, 0.09, 0.62, 0.74, P.LEDGE - 0.045, 0.3, { ...CREAM, cut: 0.2 }, 0.035); box(k, 1.7, 0.06, 0.05, 0.74, P.LEDGE - 0.115, 0.55, hue(0.1), 0.02);
  // belt from Pha chế
  box(k, W, 0.14, 0.72, 0, -3.0, 0.95, { ...DARK, cut: 0.3 }, 0.05); for (const z of [0.6, 1.3]) box(k, W, 0.1, 0.06, 0, -2.95, z, STEEL, 0.025); box(k, W, 0.6, 0.9, 0, -3.36, 0.9, hue(0.1), 0.04);
  k.add(machine(), at(P.MACHINE.x, P.MACHINE.y, P.MACHINE.z));
  // it stands on a board of its own, as does the button
  box(k, W, 0.1, 1.16, 0, P.MACHINE.y - 0.05, 0.08, { ...CREAM, cut: 0.25 }, 0.04); box(k, W, 0.07, 0.06, 0, P.MACHINE.y - 0.13, 0.6, hue(0.05), 0.02);
  const [x, y, z] = P.BUTTON, b = new Kit().add(pill(0.37, 0.16, 0.05, 30, STEEL)).add(pill(0.3, 0.04, 0.015, 30, DARK), at(0, 0.15, 0)); k.add(b, at(x, y, z - 0.14, { turn: [1.12, 0, 0] })); box(k, 0.52, 0.5, 0.4, x, P.MACHINE.y + 0.22, z - 0.32, hue(0.45, 0.6), 0.1);
  return k;
}
function machine() {
  const { w, h, d, floor } = P.MACHINE, k = new Kit(), body = hue(0.62, 0.7), t = 0.17;
  box(k, w, floor, d, 0, floor / 2, 0, { ...STEEL, cut: 0.25, round: 3 }, 0.045);
  for (const s of [-1, 1]) box(k, t, h - 0.1, d - 0.04, s * (w / 2 - t / 2), h / 2, 0, { ...body, cut: 0.25, round: 3 }, 0.06);
  box(k, w - 0.2, h - 0.2, 0.06, 0, h / 2, -d / 2 + 0.05, { color: "#ffeccb", gloss: 0.2, cut: 0.15 }, 0.01);
  // the deck has a round hole in which the cup goes down: four pieces round it
  const R = 0.265, y = h - 0.06; box(k, w, 0.14, d / 2 - R, 0, y, -(d / 2 + R) / 2, { ...body, cut: 0.25 }, 0.045); box(k, w, 0.14, d / 2 - R, 0, y, (d / 2 + R) / 2, { ...body, cut: 0.25, round: 3 }, 0.045);
  for (const s of [-1, 1]) box(k, w / 2 - R, 0.12, R * 2 + 0.06, s * (w / 2 + R) / 2, y, 0, { ...body, cut: 0.2 }, 0.03);
  k.add(ring(R, 0.024, 30, 8, STEEL), at(0, h + 0.008, 0));
  // rails of the lift, holders of the lamps
  for (const s of [-1, 1]) k.add(tube([[s * 0.1, floor, -d / 2 + 0.11], [s * 0.1, h - 0.12, -d / 2 + 0.11]], 0.018, 8, STEEL));
  for (let i = 0; i < 5; i++) k.add(new Kit().add(ring(0.04, 0.014, 14, 6, STEEL), { turn: [Math.PI / 2, 0, 0] }), at(-0.28 + i * 0.14, y, d / 2 + 0.003));
  // a lamp under the deck
  k.add(rbox(0.7, 0.03, 0.1, 0.012, { kind: KIND.lamp, color: "#ffe9bd" }), at(0, h - 0.145, -0.1));
  return k;
}
/** 0 = underside of the cup */
const lift = () => new Kit().add(pill(0.17, 0.022, 0.009, 24, STEEL), at(0, -0.022, 0)).add(rbox(0.1, 0.03, 0.36, 0.012, STEEL2), at(0, -0.035, -0.22)).add(rbox(0.26, 0.09, 0.05, 0.02, RED), at(0, -0.03, -0.4));
/** one of the two hands of the machine: a soft pad on an arm that comes out of the side */
const grip = () => new Kit().add(rbox(0.07, 0.13, 0.2, 0.033, { color: "#f2f2f2", gloss: 0.5, sss: 0.3, round: 3 })).add(tube([[0.03, 0, 0], [0.3, 0, 0]], 0.03, 8, STEEL)).add(ring(0.045, 0.016, 12, 6, RED), at(0.06, 0, 0, { turn: [0, 0, Math.PI / 2] }));
/** presses backwards: its face at z = 0 */
const stamp = () => new Kit().add(new Kit().add(pill(0.125, 0.05, 0.018, 24, RED), { turn: [Math.PI / 2, 0, 0] })).add(new Kit().add(pill(0.05, 0.07, 0.02, 14, WOOD), { turn: [Math.PI / 2, 0, 0] }), at(0, 0, 0.05)).add(tube([[0, 0, 0.09], [0, 0.55, 0.09]], 0.022, 8, STEEL));
const cap = () => new Kit().add(lathe([[0.262, -0.05], [0.262, 0.05], [0.25, 0.085], [0.2, 0.115], [0.1, 0.13], [0, 0.133]], 30, { color: "#ffffff", gloss: 0.9, sss: 0.3 }));
const lamp = () => ball(0.032, 10, { kind: KIND.lamp, color: "#ffffff" });

/** Right hand seen from its back: fingers up, thumb to the left, palm to −z. Colour = skin, sleeve, thumb (masks for the shader). */
function hand() {
  const thumb = (p) => S.capsule(p, [-0.1, -0.07, -0.02], [-0.255, 0.115, -0.06], 0.085, 0.073);
  const f = (p) => {
    let d = S.join(S.box([p[0], p[1] + 0.01, p[2]], [0.175, 0.17, 0.095], 0.09), S.box([p[0] - 0.012, p[1] - 0.2, p[2] + 0.01], [0.168, 0.175, 0.085], 0.083), 0.1);
    d = S.join(d, thumb(p), 0.055);
    return S.join(d, S.capsule(p, [0.005, -0.14, 0], [0.01, -0.42, 0], 0.112, 0.105), 0.07);
  };
  const skin = blob(f, [-0.38, -0.5, -0.2], [0.26, 0.46, 0.2], 0.02, 900, { gloss: 0.3, sss: 0.55, color: (p) => [1, 0, Math.min(1, Math.max(0, (S.capsule(p, [0.05, -0.1, 0], [0.05, 0.3, 0], 0.15) + 0.02) * 9)) * (p[0] < 0 && p[1] < 0.25 && p[1] > -0.2 ? 1 : 0)] });
  const cloth = { gloss: 0.12, color: [0, 1, 0] };
  return new Kit().add(skin).add(lathe([[0.1, 0.02], [0.145, 0.0], [0.17, -0.02], [0.178, -0.07], [0.168, -0.12], [0.15, -0.135], [0.165, -0.17], [0.205, -0.7], [0.31, -2.36], [0.31, -3.5], [0.2, -3.62], [0, -3.66]], 20, cloth), at(0.01, -0.3, 0, { scale: [1, 1, 0.86] }));
}

export async function parts() {
  const out = {}, later = { reach: 0.9, rays: 64, power: 1.25 };
  const tankGlass = (r, h) => lathe([[r, 0], [r, h]], 24, { kind: 1 });
  for (const [n, make] of [["kho", kho], ["pha", pha], ["giao", giao]]) out[`room_${n}`] = thin(bake(make(), later), 11500, 0.006);
  const small = (k, o = {}) => { const b = bake(k, { reach: 0.25, rays: 64, ...o }); return b.tris > 420 ? thin(b, Math.max(420, b.tris * 0.55), 0.003) : b; };
  Object.assign(out, { pump_arm: small(pumpArm()), nozzle: small(nozzle()), lever_arm: small(leverArm()), door: small(door()), lift: small(lift()), grip: small(grip()), stamp: small(stamp()), cap: cap(), lamp: lamp(), hand: small(hand(), { reach: 0.3 }), puff: ball(1, 12, { color: "#8a8488", gloss: 0.05, sss: 0.4, rows: 8 }) });
  for (let i = 0; i < 3; i++) out[`bottle_${i}`] = small(bottle(i));
  for (let t = 0; t < 4; t++) { out[`heap_${t}`] = bake(heap(t), { others: [new Kit().add(bowl())], reach: 0.3, rays: 64 }); out[`held_${t}`] = small(held(t)); }
  out.topper_0 = small(new Kit().add(TOPPERS[0]()).paint({ kind: 0 })); out.topper_1 = small(new Kit().add(TOPPERS[1]()).paint({ kind: 0 })); out.topper_2 = small(new Kit().add(TOPPERS[2]()).paint({ kind: 0 }));
  out.tank_glass = tankGlass(P.TANK.r, P.TANK.h); out.tap_glass = tankGlass(P.TAP.r, P.TAP.h); out.bottle_glass = tankGlass(P.BOTTLE.r, P.BOTTLE.h);
  out.bowl = small(new Kit().add(bowl()));
  return out;
}
