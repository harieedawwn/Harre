/** Where the prints lie on a table of this size: sizes follow the place, faces and names stay clear, the right edge keeps room for the tab. Pure. */
export interface Spot { x: number; y: number; w: number; h: number; /** degrees */ r: number }

/** width by place; the same place has the same size */
const SIZE = [0, 1, 0.66, 0.54] as const;
const TURN = [-1.4, 2.2, -2.8];
/** height of a print for its width: edge, picture 4:3, name */
const TALL = 0.03 + 0.94 * 0.75 + 0.165;
/** share of the width kept free on both sides, of the height above and below */
const SIDE = 0.02, ENDS = 0.03;

export function lay(W: number, H: number, places: readonly number[]): Spot[] {
  const n = places.length;
  if (!n || W < 40 || H < 40) return [];
  const k = places.map((p) => SIZE[Math.min(3, Math.max(1, p))]!), top = Math.max(...k), rel = k.map((x) => x / top), firsts = rel.filter((x) => x === 1).length;
  const w = W * (1 - 2 * SIDE), h = H * (1 - 2 * ENDS), put = (i: number, x: number, y: number, u: number): Spot => ({ x, y, w: u * rel[i]!, h: u * rel[i]! * TALL, r: TURN[i % 3]! * (n === 1 ? 0.6 : 1) });
  // a turned print is a little taller and wider than it is
  const air = 1.05;
  const row = (ids: number[], u: number) => ids.reduce((a, i) => a + rel[i]!, 0) * u;
  // side by side: second, first, third
  const line = n === 3 ? [1, 0, 2] : n === 2 ? [0, 1] : [0], u1 = Math.min(w / (rel.reduce((a, b) => a + b, 0) * (n > 1 ? 1.045 : 1)), h / (TALL * air));
  // the first above, the others below
  const u2 = n > 1 && firsts < n ? Math.min(w / air, h / (TALL * air * (1 + Math.max(...rel.slice(1)))), w / (rel.slice(1).reduce((a, b) => a + b, 0) * air)) : 0;
  // equal ones under each other in an upright window
  const u3 = n > 1 && firsts === n ? Math.min(w / air, h / (TALL * air * n)) : 0;
  // one first: large on the left, the second and the third on the right, one above the other
  const u4 = n === 3 && firsts === 1 && rel[0] === 1 ? Math.min(h / (TALL * air * (rel[1]! + rel[2]!)), h / (TALL * air), w / ((1 + rel[1]!) * air)) : 0;
  const best = Math.max(u1, u2, u3, u4), out: Spot[] = [];
  if (best === u4) {
    const a = put(0, 0, 0, u4), b = put(1, 0, 0, u4), c = put(2, 0, 0, u4), gap = Math.min((w - a.w - b.w) / 3, u4 * 0.12), spare = h - b.h - c.h;
    a.x = (W - a.w - gap - b.w) / 2;
    a.y = (H - a.h) / 2;
    b.x = c.x = a.x + a.w + gap;
    // not in one line: the third a little further out
    c.x += Math.min(b.w - c.w + gap * 0.5, W * (1 - SIDE) - c.x - c.w);
    b.y = ENDS * H + spare * 0.3;
    c.y = H * (1 - ENDS) - c.h - spare * 0.3;
    out.push(a, b, c);
  } else if (best === u1) {
    const total = row(line, u1), gap = n > 1 ? Math.min((w - total) / (n - 1), u1 * 0.05) : 0;
    let x = (W - total - gap * (n - 1)) / 2;
    for (const i of line) {
      const q = put(i, x, 0, u1), free = H - 2 * ENDS * H - q.h;
      // smaller ones lie a little lower, not in one line
      q.y = ENDS * H + free * (rel[i] === 1 ? 0.5 : i === 1 ? 0.62 : 0.78);
      out[i] = q;
      x += q.w + gap;
    }
  } else if (best === u2) {
    const a = put(0, (W - u2) / 2, 0, u2), low = Math.max(...rel.slice(1)) * u2 * TALL, spare = h - (a.h + low) * 1.03;
    a.y = ENDS * H + spare / 3;
    out[0] = a;
    const ids = rel.map((_, i) => i).slice(1), total = row(ids, u2), gap = Math.min((w - total) / Math.max(1, ids.length), u2 * 0.09);
    let x = (W - total - gap * (ids.length - 1)) / 2;
    for (const i of ids) {
      const q = put(i, x, 0, u2);
      q.y = H * (1 - ENDS) - spare / 3 - low + (low - q.h) * 0.6;
      out[i] = q;
      x += q.w + gap;
    }
  } else {
    const each = u3 * TALL, spare = (h - each * n) / (n + 1);
    for (let i = 0; i < n; i++) out[i] = put(i, (W - u3) / 2 + (i % 2 ? 1 : -1) * Math.min(0.02 * W, (w - u3) / 2), ENDS * H + spare + i * (each + spare), u3);
  }
  return out;
}
