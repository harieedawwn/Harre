/**
 * Hair under a hat. `hats.json` (tools/3d/fix-avatar.mjs) holds for every hat how far from the middle of the head hair may reach
 * in each direction, and where tails and buns go. Hair is pressed in below that surface, never cut: what is thick stays thick
 * as soon as it is out of the hat. No three.js here: the tools run the same code.
 */
export const AZ = 72, EL = 48;
export const CENTRE = [0, 0.87, 0] as const;
const LOW = -0.95, STEP = (Math.PI / 2 - LOW) / (EL - 1), NEAR = 0.2, UNIT = 0.003, FREE = 127;
/** a cell: 7 bits of reach (127 = free), 1 bit "nobody ever sees hair here" */
export const reachOf = (b: number) => ((b & 127) === FREE ? 0.65 : NEAR + (b & 127) * UNIT);
export const cellOf = (reach: number, hidden: boolean) => Math.max(0, Math.min(FREE, Math.floor((reach - NEAR) / UNIT))) | (hidden ? 128 : 0);

/** row-major 3 × 4: where a tail goes under this hat; empty = inside, out of sight */
export type Slide = number[];
export interface HatFit {
  cells: Uint8Array;
  /** by hair, then by tail (1, 2) */
  slides: Record<string, Record<string, Slide>>;
  /** nothing of the hair shows below this height (a hood) */
  floor?: number;
}
export interface Fits {
  skull: Uint8Array;
  hats: Record<string, HatFit>;
}
export const unpack = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
export function readFits(j: { skull: string; hats: Record<string, { cells: string; slides: HatFit["slides"]; floor?: number }> }): Fits {
  return { skull: unpack(j.skull), hats: Object.fromEntries(Object.entries(j.hats).map(([k, h]) => [k, { ...h, cells: unpack(h.cells) }])) };
}

/** direction of a cell, for the tools */
export function direction(a: number, e: number): [number, number, number] {
  const az = (a / AZ) * Math.PI * 2, el = LOW + e * STEP;
  return [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
}
const place = (x: number, y: number, z: number): [number, number] => [((Math.atan2(x, z) / (Math.PI * 2) + 1) % 1) * AZ, Math.max(0, Math.min(EL - 1.001, (Math.atan2(y, Math.hypot(x, z)) - LOW) / STEP))];
export function reach(cells: Uint8Array, x: number, y: number, z: number): number {
  const [a, e] = place(x, y, z);
  const a0 = Math.floor(a) % AZ, a1 = (a0 + 1) % AZ, e0 = Math.floor(e), u = a - Math.floor(a), v = e - e0;
  const at = (i: number, j: number) => reachOf(cells[j * AZ + i]!);
  return (at(a0, e0) * (1 - u) + at(a1, e0) * u) * (1 - v) + (at(a0, e0 + 1) * (1 - u) + at(a1, e0 + 1) * u) * v;
}
/** nearest cell */
export function cellAt(x: number, y: number, z: number): number {
  const [a, e] = place(x, y, z);
  return Math.round(e) * AZ + (Math.round(a) % AZ);
}

/** Moves the hair of one head (positions, normals, index changed in place) under a hat. `tail` = which tail a vertex belongs to, 0 = none. Returns the index without the triangles nobody can see. */
export function press(pos: Float32Array, nor: Float32Array, tail: ArrayLike<number>, index: ArrayLike<number>, fit: HatFit, skull: Uint8Array, slides?: Record<string, Slide>): number[] {
  const hidden = new Uint8Array(pos.length / 3);
  for (let i = 0; i < hidden.length; i++) {
    const p = i * 3;
    if (tail[i]) {
      const m = slides?.[tail[i]!];
      if (m && !m.length) hidden[i] = 2;
      else if (m) for (const [a, w] of [[pos, 1], [nor, 0]] as const) {
        const x = a[p]!, y = a[p + 1]!, z = a[p + 2]!;
        for (let k = 0; k < 3; k++) a[p + k] = m[k * 4]! * x + m[k * 4 + 1]! * y + m[k * 4 + 2]! * z + m[k * 4 + 3]! * w;
      }
      continue;
    }
    const x = pos[p]! - CENTRE[0], y = pos[p + 1]! - CENTRE[1], z = pos[p + 2]! - CENTRE[2], r = Math.hypot(x, y, z);
    hidden[i] = fit.floor && pos[p + 1]! < fit.floor ? 2 : fit.cells[cellAt(x, y, z)]! >> 7;
    const s = Math.min(r, reach(skull, x, y, z)), room = Math.max(0.001, reach(fit.cells, x, y, z) - s), t = (r - s) / room;
    if (t < 0.6) continue;
    // the last part of the room is shared by everything that would stick out: the order of the locks stays
    const k = (s + room * (1 - 0.4 * Math.exp(-(t - 0.6) / 0.4))) / r;
    pos[p] = CENTRE[0] + x * k; pos[p + 1] = CENTRE[1] + y * k; pos[p + 2] = CENTRE[2] + z * k;
  }
  const out: number[] = [];
  for (let i = 0; i < index.length; i += 3) {
    const a = index[i]!, b = index[i + 1]!, c = index[i + 2]!, x = hidden[a]!, y = hidden[b]!, z = hidden[c]!;
    if (!(x && y && z) && x < 2 && y < 2 && z < 2) out.push(a, b, c);
  }
  return out;
}

/** how far back things on the back reach, metres; what is not here leaves the hair alone */
const REAR: Record<number, number> = { 1: 0.29, 2: 0.24, 6: 0.35, 7: 0.23, 11: 0.26 };
const ease = (a: number, b: number, v: number) => { const k = Math.min(1, Math.max(0, (v - a) / (b - a))); return k * k * (3 - 2 * k); };
/** Long hair falls over a rucksack instead of into it: below the neck the whole layer moves back and keeps its thickness. */
export function drape(pos: Float32Array, back: number) {
  const rear = REAR[back];
  if (rear) for (let i = 0; i < pos.length; i += 3) if (pos[i + 2]! < 0) pos[i + 2]! -= (rear - 0.13) * (1 - ease(0.58, 0.71, pos[i + 1]!)) * (1 - ease(0.24, 0.36, Math.abs(pos[i]!))) * ease(0.02, 0.12, -pos[i + 2]!);
}
