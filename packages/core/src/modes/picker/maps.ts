/**
 * The two hide-and-seek worlds as plain data: hiding spots, obstacles, floors. Pure numbers, no 3D.
 * The same data drives the seeker's path (core), the scene (apps/web/src/three) and the GLB builder (tools/3d),
 * so a spot can never drift away from the prop that stands there.
 * Metres, Y up, the audience looks from +Z toward -Z. Headings are atan2(dx, dz): 0 = toward the audience.
 */
export type MapId = "yard" | "home";
export const MAP_IDS: readonly MapId[] = ["yard", "home"];

export interface P2 {
  x: number;
  z: number;
}
/** r = circle radius; otherwise a box with half sizes hx, hz. */
export type Obstacle = P2 & ({ r: number } | { hx: number; hz: number });
export interface Spot {
  id: string;
  /** centre of the prop, for labels and the camera */
  x: number;
  z: number;
  /** height of the prop: the number badge floats above it */
  h: number;
  /** where the hider crouches: behind the prop as seen by the audience */
  hide: P2;
  /** where the seeker stands to look behind it */
  stand: P2;
  /** where a caught hider is pulled out to */
  out: P2;
}
/** Raised floor. `ramp`: height rises from 0 at the `from` edge to y at the opposite edge (stairs). */
export interface Floor {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  y: number;
  ramp?: "x0" | "x1" | "z0" | "z1";
}
export interface PickerMap {
  id: MapId;
  bounds: { x0: number; z0: number; x1: number; z1: number };
  /** where the seeker counts, and what it leans its face on */
  base: P2 & { face: number };
  /** ordered so that any first 6…12 spread over the whole map */
  spots: readonly Spot[];
  obstacles: readonly Obstacle[];
  floors: readonly Floor[];
  /** ground hidden from the audience by walls and shop fronts: nobody waits there */
  occluders?: readonly { x0: number; z0: number; x1: number; z1: number }[];
}

const S = (id: string, x: number, z: number, h: number, hide: [number, number], stand: [number, number], out: [number, number]): Spot => ({
  id, x, z, h, hide: { x: hide[0], z: hide[1] }, stand: { x: stand[0], z: stand[1] }, out: { x: out[0], z: out[1] },
});
const box = (x0: number, z0: number, x1: number, z1: number): Obstacle => ({ x: (x0 + x1) / 2, z: (z0 + z1) / 2, hx: (x1 - x0) / 2, hz: (z1 - z0) / 2 });
const c = (x: number, z: number, r: number): Obstacle => ({ x, z, r });

/** School gate and courtyard on the left and centre, a street in front, a shop corner on the right. */
const yard: PickerMap = {
  id: "yard",
  bounds: { x0: -8.5, z0: -4.2, x1: 9.4, z1: 5 },
  base: { x: -0.35, z: 1.75, face: -Math.PI * 0.75 },
  spots: [
    S("car", 4.5, 3.55, 1.15, [4.4, 2.72], [2.75, 2.9], [3.1, 4.55]),
    S("tree", -5.3, -1.7, 3.2, [-5.35, -2.88], [-3.85, -2.35], [-3.9, -0.95]),
    S("crates", 6.6, -1.55, 1.3, [6.66, -2.18], [5.45, -1.6], [6.3, -0.45]),
    S("tea", -6.9, 2.45, 2.1, [-7.0, 1.65], [-5.55, 2.25], [-5.9, 3.7]),
    S("board", 0.9, -2.95, 1.7, [0.9, -3.5], [2.2, -3.3], [1.2, -1.95]),
    S("cart", 1.75, 1.95, 1.9, [1.75, 1.35], [0.4, 1.9], [0.95, 3.0]),
    S("hedge", 3.1, -0.35, 1.25, [3.1, -1.1], [1.75, -0.95], [1.85, 0.02]),
    S("drum", -7.45, -3.15, 1.6, [-7.5, -3.85], [-6.35, -3.55], [-6.6, -2.1]),
    S("bins", 8.45, 1.25, 1.2, [8.4, 0.68], [7.3, 1.05], [7.6, 2.3]),
    S("bike", -4.35, 1.95, 1.2, [-4.35, 1.38], [-3.0, 1.95], [-3.6, 3.2]),
    S("pipe", 3.55, -3.3, 1.25, [3.55, -3.35], [2.55, -2.45], [3.6, -2.1]),
    S("jars", 8.6, -1.6, 1.15, [8.6, -2.25], [7.7, -0.7], [8.75, -0.45]),
  ],
  obstacles: [
    // school wall with the main gate (x -2.9…-0.95) and the side gate (z -2.3…-0.9)
    box(-9.2, 0.62, -2.95, 0.92), box(-0.95, 0.62, 4.75, 0.92), box(4.45, -0.85, 4.75, 0.92), box(4.45, -4.6, 4.75, -2.3),
    // shops
    box(5.0, -5, 9.8, -2.55),
    // spots
    box(3.35, 3.05, 5.65, 4.05), c(-5.3, -1.7, 0.98), box(6.0, -1.95, 7.25, -1.15), box(-7.75, 2.05, -6.1, 2.85), box(0.1, -3.15, 1.7, -2.75),
    box(1.05, 1.62, 2.5, 2.3), box(2.3, -0.75, 3.95, 0.1), box(-8.05, -3.55, -6.85, -2.75), box(7.85, 0.95, 9.05, 1.55), box(-5.1, 1.65, -3.6, 2.25),
    box(2.85, -3.95, 4.3, -2.7), box(8.1, -1.98, 9.2, -1.25),
    // set dressing the characters walk around
    c(-2.35, -2.9, 0.55), box(-8.4, -0.95, -7.55, 0.4), c(6.6, 2.55, 0.16), c(-8.3, 3.3, 0.3), box(-1.05, -1.0, 0.25, -0.62), c(9.1, 3.0, 0.45),
  ],
  floors: [
    { x0: -10, z0: 0.6, x1: 10, z1: 2.55, y: 0.08 },
    { x0: 4.75, z0: -5, x1: 10, z1: 2.55, y: 0.08 },
    { x0: -10, z0: -5, x1: 4.75, z1: 0.62, y: 0.08 },
  ],
  occluders: [{ x0: -9, z0: -0.35, x1: -2.95, z1: 0.65 }, { x0: -0.95, z0: -0.35, x1: 4.75, z1: 0.65 }],
};

/** A tall house cut open: bedroom back left, living room front left, kitchen right, an attic loft at the back. */
const home: PickerMap = {
  id: "home",
  bounds: { x0: -8.3, z0: -4.45, x1: 8.3, z1: 4.7 },
  base: { x: 0.25, z: 0.55, face: -Math.PI * 0.75 },
  spots: [
    S("sofa", -4.6, 1.75, 1.05, [-4.6, 0.98], [-2.95, 1.2], [-3.05, 2.75]),
    S("fridge", 7.1, -0.1, 1.75, [7.1, -0.95], [5.7, -0.5], [5.95, 0.6]),
    S("tent", 1.75, -3.25, 1.9, [1.75, -3.4], [0.45, -2.95], [1.0, -2.2]),
    S("bed", -6.5, -2.9, 1.2, [-6.6, -3.85], [-4.85, -3.2], [-5.2, -1.85]),
    S("table", 3.9, 2.55, 1.05, [3.9, 2.5], [2.35, 2.35], [2.5, 3.6]),
    S("shelf", -0.75, 3.35, 1.25, [-0.75, 2.72], [0.6, 3.05], [0.45, 4.2]),
    S("trunk", 6.4, -3.35, 1.45, [6.4, -4.0], [5.05, -3.35], [5.3, -2.25]),
    S("plant", -7.4, 1.35, 1.8, [-7.55, 0.65], [-6.55, 0.35], [-6.35, 2.6]),
    S("laundry", 2.9, -0.35, 1.45, [2.9, -0.95], [1.4, -0.65], [1.75, 0.45]),
    S("curtain", -2.55, -4.15, 2.3, [-2.55, -4.25], [-3.4, -3.1], [-2.3, -2.85]),
    S("washer", 7.2, 3.35, 1.2, [7.2, 2.6], [5.8, 2.75], [6.1, 4.0]),
    S("piano", -7.35, 4.0, 1.25, [-7.4, 3.35], [-6.05, 3.4], [-5.9, 4.3]),
  ],
  obstacles: [
    // low cut walls: bedroom | living (door x -3.9…-2.4), bedroom | loft
    box(-8.6, -0.75, -3.95, -0.45), box(-1.45, -4.8, -1.15, -0.45), box(-2.35, -0.75, -1.15, -0.45),
    // loft edge (stairs x 3.4…5.0)
    box(-1.15, -1.78, 3.35, -1.6), box(5.05, -1.78, 8.6, -1.6),
    // spots
    box(-5.75, 1.3, -3.45, 2.25), box(6.45, -0.6, 7.95, 0.4), c(1.75, -3.35, 0.85), box(-7.95, -3.45, -5.15, -2.35), c(3.9, 2.55, 1.0),
    box(-1.5, 3.1, 0.0, 3.6), box(5.65, -3.7, 7.2, -2.95), c(-7.4, 1.35, 0.55), box(2.05, -0.55, 3.75, -0.15), box(-3.3, -4.6, -1.8, -4.05),
    box(6.5, 2.95, 7.9, 3.75), box(-8.1, 3.65, -6.55, 4.35),
    // dressing
    c(-0.35, 0.05, 0.18), box(-5.2, 3.1, -4.0, 3.75), box(7.55, 0.55, 8.5, 2.45), c(-7.9, -4.3, 0.35), c(4.55, -4.1, 0.4), c(-0.55, -4.0, 0.35),
  ],
  floors: [
    { x0: -1.3, z0: -5, x1: 9, z1: -1.65, y: 0.42 },
    { x0: 3.35, z0: -1.68, x1: 5.05, z1: -0.75, y: 0.42, ramp: "z1" },
  ],
  occluders: [{ x0: -8.6, z0: -1.6, x1: -3.95, z1: -0.75 }, { x0: -2.35, z0: -1.6, x1: -1.15, z1: -0.75 }],
};

export const PICKER_MAPS: Record<MapId, PickerMap> = { yard, home };

/** Ground height with 12 cm soft steps, so feet never pop on a kerb. */
export function heightAt(m: PickerMap, x: number, z: number): number {
  let y = 0;
  for (const f of m.floors) {
    const e = 0.12;
    const inX = Math.min(x - f.x0, f.x1 - x);
    const inZ = Math.min(z - f.z0, f.z1 - z);
    if (f.ramp) {
      if (inX < 0 || inZ < 0) continue;
      const k = f.ramp === "z1" ? (f.z1 - z) / (f.z1 - f.z0) : f.ramp === "z0" ? (z - f.z0) / (f.z1 - f.z0) : f.ramp === "x1" ? (f.x1 - x) / (f.x1 - f.x0) : (x - f.x0) / (f.x1 - f.x0);
      y = Math.max(y, f.y * Math.min(1, Math.max(0, k)));
    } else {
      const d = Math.min(inX, inZ) + e / 2;
      if (d <= 0) continue;
      const k = Math.min(1, d / e);
      y = Math.max(y, f.y * k * k * (3 - 2 * k));
    }
  }
  return y;
}

/** Signed distance from a point to the nearest obstacle (negative inside); map edges count as walls. */
export function clearance(m: PickerMap, x: number, z: number): number {
  const b = m.bounds;
  let d = Math.min(x - b.x0, b.x1 - x, z - b.z0, b.z1 - z) + 0.3;
  for (const o of m.obstacles) {
    let q: number;
    if ("r" in o) q = Math.hypot(x - o.x, z - o.z) - o.r;
    else {
      const dx = Math.abs(x - o.x) - o.hx;
      const dz = Math.abs(z - o.z) - o.hz;
      q = dx > 0 && dz > 0 ? Math.hypot(dx, dz) : Math.max(dx, dz);
    }
    if (q < d) d = q;
  }
  return d;
}
