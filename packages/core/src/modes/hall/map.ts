/**
 * The hall as plain data (metres, audience at +Z, see picker/maps.ts): floor, raised parts, obstacles, seats, microphones.
 * The scene, the flat picture, the picture on the phone and the builder (tools/3d/hall.mjs) all read this.
 */
import type { Floor, Obstacle, P2, PickerMap } from "../picker/maps.js";

const box = (x0: number, z0: number, x1: number, z1: number, y: number): Floor => ({ x0, z0, x1, z1, y });
/** four steps along the back wall, the lowest is the floor itself */
export const TIERS = { x0: -6.35, x1: 2.35, z0: -4.4, deep: 0.74, rise: 0.58, n: 3 };
export const STAGE = box(3.15, -3.9, 6.4, 0, 0.28);
/** a low block to dance on, and a lamp on the floor to stand around */
export const BLOCK = box(-5.05, 1.2, -3.25, 3, 0.26);
export const LAMP = { x: 4.7, z: 2.35, r: 0.42 };
const MIC: P2 = { x: 4.42, z: -1.42 };
/** where a speaker looks: to the audience in front, turned a little to the class */
export const SPEAK_H = -0.42;

const tiers = Array.from({ length: TIERS.n }, (_, i) => box(TIERS.x0, TIERS.z0, TIERS.x1, TIERS.z0 + TIERS.deep * (TIERS.n - i), TIERS.rise * (i + 1)));
const obstacles: Obstacle[] = [{ x: MIC.x, z: MIC.z, r: 0.1 }, LAMP];
/** `route()`, `heightAt()` and `clearance()` work on it like on the hide-and-seek maps */
export const HALL = {
  id: "hall",
  bounds: { x0: -6.6, z0: -4.4, x1: 6.6, z1: 3.7 },
  base: { x: 0, z: 0, face: 0 },
  spots: [],
  obstacles,
  floors: [...tiers, STAGE, BLOCK],
} as unknown as PickerMap;
export const HALL_MIC = MIC;

const B = HALL.bounds;
/** the two bytes of `go` (HALL_STEPS) → a point on the floor */
export const hallPoint = (x: number, z: number): P2 => ({ x: B.x0 + (x / 255) * (B.x1 - B.x0), z: B.z0 + (z / 255) * (B.z1 - B.z0) });
export const inside = (f: Pick<Floor, "x0" | "x1" | "z0" | "z1">, p: P2, m = 0) => p.x > f.x0 - m && p.x < f.x1 + m && p.z > f.z0 - m && p.z < f.z1 + m;

/** Seats for n people, best first: the fewest rows that hold them, from the middle outwards. Row 0 is the floor in front. */
const COLS = 14, PITCH = 0.61;
export function hallSeats(n: number): P2[] {
  const rows = Math.min(6, Math.max(1, Math.ceil(n / COLS)));
  const per = Math.max(Math.ceil(n / rows), Math.min(n, 8));
  const mid = (TIERS.x0 + TIERS.x1) / 2, out: P2[] = [];
  // the floor row and the steps first; a very full class gets two more rows on the floor
  const zs = [0, 1, 2, 3].map((r) => TIERS.z0 + TIERS.deep * (TIERS.n - r + 0.5) + (r ? 0 : 0.05)).concat([-1.0, -0.2]);
  for (let r = 0; r < rows; r++) {
    // every second row sits in the gaps
    const m = rows > 1 && r % 2 && per < COLS ? per - 1 : per;
    out.push(...Array.from({ length: m }, (_, i) => ({ x: mid + (i - (m - 1) / 2) * PITCH, z: zs[r]! })));
  }
  for (let r = rows - 1; out.length < n && r >= 0; r--) out.push({ x: mid + (per / 2 + 0.6) * PITCH, z: zs[r]! });
  return out;
}
/** places at the microphone for 1 to 4 speakers, across the way they look */
export function micPlaces(n: number): P2[] {
  const c = Math.cos(SPEAK_H), s = Math.sin(SPEAK_H), back = 0.42;
  return Array.from({ length: n }, (_, i) => { const k = (i - (n - 1) / 2) * 0.74; return { x: MIC.x - s * back + c * k, z: MIC.z - c * back - s * k }; });
}

// ---------- the picture of the hall (public/3d/map/hall-map.webp): seen from the front and above, without perspective ----------
const EL = (52 * Math.PI) / 180, SE = Math.sin(EL), CE = Math.cos(EL), WALL = 2.5;
/** camera angle, middle and size in metres, for the tool that renders it */
export const PICTURE = (() => {
  const top = WALL * CE - B.z0 * SE, low = -B.z1 * SE - 0.12, w = B.x1 - B.x0 + 0.3;
  return { el: EL, w, h: top - low, top, mid: (top + low) / 2 };
})();
/** floor (or a height above it) → place in the picture, 0–1 from the top left */
export const toPicture = (x: number, z: number, y = 0): { u: number; v: number } => ({ u: x / PICTURE.w + 0.5, v: (PICTURE.top - y * CE + z * SE) / PICTURE.h });
/** a tap on the picture → the two bytes of `go`; on the steps and the stage the floor is higher */
export function fromPicture(u: number, v: number): { x: number; z: number } {
  const x = Math.min(B.x1, Math.max(B.x0, (u - 0.5) * PICTURE.w));
  let z = 0, y = 0;
  for (let i = 0; i < 4; i++) {
    z = Math.min(B.z1, Math.max(B.z0, (v * PICTURE.h - PICTURE.top + y * CE) / SE));
    y = 0;
    for (const f of HALL.floors) if (inside(f, { x, z })) y = Math.max(y, f.y);
  }
  return { x: Math.round(((x - B.x0) / (B.x1 - B.x0)) * 255), z: Math.round(((z - B.z0) / (B.z1 - B.z0)) * 255) };
}
