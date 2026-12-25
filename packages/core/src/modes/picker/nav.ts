/**
 * Walking: routes around obstacles as smooth curves, and speed/heading along them as a pure function of time.
 * Both core (when does the seeker arrive?) and the host scene (where is it now?) use exactly this code.
 */
import { clearance, type P2, type PickerMap } from "./maps.js";

/** half width of a character plus a little air */
export const BODY_R = 0.26;
const CELL = 0.2;
const TAU = Math.PI * 2;
export const ACCEL_S = 0.25;
export const BRAKE_S = 0.2;
/** walking curves stay below this turn rate; standing turns peak a little under 540°/s */
const CURVE_RATE = 5.2;
const TURN_PEAK = 8.2;

export const wrapPi = (a: number) => a - TAU * Math.round(a / TAU);
export const headingTo = (a: P2, b: P2) => Math.atan2(b.x - a.x, b.z - a.z);

// ---------- route ----------
interface Grid {
  w: number;
  h: number;
  /** clearance per cell */
  d: Float32Array;
}
const grids = new WeakMap<PickerMap, Grid>();
/** how much room there is everywhere on a map; made once, best before the first walk is asked for */
export function gridOf(m: PickerMap): Grid {
  let g = grids.get(m);
  if (!g) {
    const w = Math.ceil((m.bounds.x1 - m.bounds.x0) / CELL) + 1;
    const h = Math.ceil((m.bounds.z1 - m.bounds.z0) / CELL) + 1;
    const d = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) d[j * w + i] = clearance(m, m.bounds.x0 + i * CELL, m.bounds.z0 + j * CELL);
    grids.set(m, (g = { w, h, d }));
  }
  return g;
}

function clearLine(m: PickerMap, a: P2, b: P2, r: number): boolean {
  const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.08);
  for (let i = 1; i < n; i++) if (clearance(m, a.x + ((b.x - a.x) * i) / n, a.z + ((b.z - a.z) * i) / n) < r) return false;
  return true;
}

/** Cells of the shortest walk (A*, 8 neighbours, hugging walls costs extra). Null when unreachable. */
function astar(m: PickerMap, a: P2, b: P2): P2[] | null {
  const g = gridOf(m);
  const b0 = m.bounds;
  const free = (k: number) => g.d[k]! >= BODY_R;
  const near = (p: P2): number => {
    const ci = Math.round((p.x - b0.x0) / CELL);
    const cj = Math.round((p.z - b0.z0) / CELL);
    let best = -1;
    let bd = Infinity;
    for (let r = 0; r <= 5 && best < 0; r++)
      for (let j = cj - r; j <= cj + r; j++)
        for (let i = ci - r; i <= ci + r; i++) {
          if (i < 0 || j < 0 || i >= g.w || j >= g.h || !free(j * g.w + i)) continue;
          const q = Math.hypot(b0.x0 + i * CELL - p.x, b0.z0 + j * CELL - p.z);
          if (q < bd) (bd = q), (best = j * g.w + i);
        }
    return best;
  };
  const s = near(a);
  const t = near(b);
  if (s < 0 || t < 0) return null;
  const N = g.w * g.h;
  const cost = new Float32Array(N).fill(Infinity);
  const from = new Int32Array(N).fill(-1);
  const done = new Uint8Array(N);
  const heap: [number, number][] = [];
  const push = (f: number, k: number) => {
    let i = heap.push([f, k]) - 1;
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (heap[p]![0] <= heap[i]![0]) break;
      [heap[p], heap[i]] = [heap[i]!, heap[p]!];
      i = p;
    }
  };
  const pop = () => {
    const top = heap[0]!;
    const last = heap.pop()!;
    if (heap.length) {
      heap[0] = last;
      for (let i = 0; ; ) {
        const l = 2 * i + 1;
        if (l >= heap.length) break;
        const c = l + 1 < heap.length && heap[l + 1]![0] < heap[l]![0] ? l + 1 : l;
        if (heap[i]![0] <= heap[c]![0]) break;
        [heap[c], heap[i]] = [heap[i]!, heap[c]!];
        i = c;
      }
    }
    return top;
  };
  const tx = t % g.w;
  const tz = Math.floor(t / g.w);
  const H = (k: number) => Math.hypot((k % g.w) - tx, Math.floor(k / g.w) - tz) * CELL;
  cost[s] = 0;
  push(H(s), s);
  while (heap.length) {
    const k = pop()[1];
    if (done[k]) continue;
    done[k] = 1;
    if (k === t) break;
    const x = k % g.w;
    const z = Math.floor(k / g.w);
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue;
        const i = x + di;
        const j = z + dj;
        if (i < 0 || j < 0 || i >= g.w || j >= g.h) continue;
        const q = j * g.w + i;
        if (done[q] || !free(q)) continue;
        if (di && dj && (!free(z * g.w + i) || !free(j * g.w + x))) continue;
        const c = cost[k]! + Math.hypot(di, dj) * CELL * (1 + 1.2 * Math.max(0, 0.6 - g.d[q]!));
        if (c < cost[q]!) {
          cost[q] = c;
          from[q] = k;
          push(c + H(q), q);
        }
      }
  }
  if (!done[t]) return null;
  const out: P2[] = [];
  for (let k = t; k >= 0; k = from[k]!) out.push({ x: b0.x0 + (k % g.w) * CELL, z: b0.z0 + Math.floor(k / g.w) * CELL });
  return out.reverse();
}

const STEP = 0.05;
function resample(pts: readonly P2[]): P2[] {
  const out: P2[] = [pts[0]!];
  let L = 0;
  for (let i = 1; i < pts.length; i++) L += Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
  const n = Math.max(1, Math.round(L / STEP));
  const st = L / n;
  let acc = 0;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1]!;
    const b = pts[i]!;
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    while (d > 0 && acc + d >= st * out.length - 1e-9 && out.length < n) {
      const k = (st * out.length - acc) / d;
      out.push({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
    }
    acc += d;
  }
  out.push(pts[pts.length - 1]!);
  return out;
}

/** Smooth, obstacle-free curve from a to b, a point every ~5 cm. Falls back to a straight line only if b is walled in. */
export function route(m: PickerMap, a: P2, b: P2): P2[] {
  if (Math.hypot(b.x - a.x, b.z - a.z) < 0.02) return [a, b];
  let raw: P2[];
  if (clearLine(m, a, b, BODY_R)) raw = [a, b];
  else {
    const cells = astar(m, a, b);
    if (!cells) return resample([a, b]);
    // pull the string tight
    const pts = [a, ...cells, b];
    raw = [a];
    let i = 0;
    while (i < pts.length - 1) {
      let j = pts.length - 1;
      while (j > i + 1 && !clearLine(m, pts[i]!, pts[j]!, BODY_R + 0.04)) j--;
      raw.push(pts[j]!);
      i = j;
    }
  }
  let p = resample(raw);
  // relax corners into curves while obstacles push back
  const n = p.length;
  const push = (q: P2): P2 => {
    const d = clearance(m, q.x, q.z);
    const need = BODY_R + 0.05;
    if (d >= need) return q;
    const e = 0.02;
    const gx = clearance(m, q.x + e, q.z) - clearance(m, q.x - e, q.z);
    const gz = clearance(m, q.x, q.z + e) - clearance(m, q.x, q.z - e);
    const l = Math.hypot(gx, gz) || 1;
    return { x: q.x + (gx / l) * (need - d) * 0.6, z: q.z + (gz / l) * (need - d) * 0.6 };
  };
  if (raw.length > 2)
    for (const w of [9, 7, 5, 4, 3, 2]) {
      const src = p;
      for (let rep = 0; rep < 3; rep++) {
        const q = p;
        p = q.map((_, i) => {
          if (i === 0 || i === n - 1) return q[i]!;
          const r = Math.min(w, i, n - 1 - i);
          let x = 0;
          let z = 0;
          for (let k = -r; k <= r; k++) (x += q[i + k]!.x), (z += q[i + k]!.z);
          return { x: x / (2 * r + 1), z: z / (2 * r + 1) };
        });
        // only the middle is pushed: the ends stand where the map put them
        p = p.map((q2, i) => (i < 4 || i > n - 5 ? q2 : push(q2)));
      }
      if (p.some((q2, i) => i > 3 && i < n - 4 && clearance(m, q2.x, q2.z) < BODY_R - 0.06)) p = src;
    }
  return resample(p);
}

export function routeLength(p: readonly P2[]): number {
  let L = 0;
  for (let i = 1; i < p.length; i++) L += Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.z - p[i - 1]!.z);
  return L;
}

// ---------- speed along a route ----------
/** One walk: a standing turn, then the curve with eased start and stop. Times in seconds from the start of the leg. */
export interface Leg {
  pts: P2[];
  /** heading per point (tangent), unwrapped */
  hd: Float64Array;
  /** time per point, after the turn */
  t: Float64Array;
  /** speed per point */
  v: Float64Array;
  /** distance per point */
  s: Float64Array;
  /** heading before the leg */
  h0: number;
  turn: number;
  dur: number;
}

/** Seconds for a standing turn; eased with smoothstep, so its peak rate is 1.5 × the mean. */
export const turnTime = (a: number) => (Math.abs(a) < 0.03 ? 0 : Math.max(0.12, (1.5 * Math.abs(a)) / TURN_PEAK));

export function planLeg(pts: P2[], h0: number, cruise: number): Leg {
  const n = pts.length;
  const s = new Float64Array(n);
  for (let i = 1; i < n; i++) s[i] = s[i - 1]! + Math.hypot(pts[i]!.x - pts[i - 1]!.x, pts[i]!.z - pts[i - 1]!.z);
  const L = s[n - 1]!;
  const hd = new Float64Array(n);
  if (L < 0.02) return { pts, hd: hd.fill(h0), t: new Float64Array(n), v: new Float64Array(n), s, h0, turn: 0, dur: 0 };
  const W = 3;
  for (let i = 0; i < n; i++) hd[i] = headingTo(pts[Math.max(0, i - W)]!, pts[Math.min(n - 1, i + W)]!);
  for (let i = 1; i < n; i++) hd[i] = hd[i - 1]! + wrapPi(hd[i]! - hd[i - 1]!);
  // speed limits: cruise, curvature, then ramps up and down
  const v = new Float64Array(n);
  const acc = cruise / ACCEL_S;
  const brk = cruise / BRAKE_S;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2);
    const b = Math.min(n - 1, i + 2);
    const k = Math.abs(hd[b]! - hd[a]!) / Math.max(1e-6, s[b]! - s[a]!);
    v[i] = Math.min(cruise, CURVE_RATE / Math.max(k, 1e-6));
  }
  const v0 = 0.12 * cruise;
  v[0] = Math.min(v[0]!, v0);
  v[n - 1] = Math.min(v[n - 1]!, v0);
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * acc * (s[i]! - s[i - 1]!)));
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * brk * (s[i + 1]! - s[i]!)));
  const t = new Float64Array(n);
  for (let i = 1; i < n; i++) t[i] = t[i - 1]! + (2 * (s[i]! - s[i - 1]!)) / (v[i]! + v[i - 1]!);
  const turn = turnTime(wrapPi(hd[0]! - h0));
  return { pts, hd, t, v, s, h0, turn, dur: turn + t[n - 1]! };
}

export interface Pose {
  x: number;
  z: number;
  /** radians, 0 = toward the audience, unwrapped within a leg */
  h: number;
  /** m/s */
  v: number;
  /** metres walked since the start of the leg */
  s: number;
  /** standing turn in progress: radians/s */
  w: number;
}
const smooth = (k: number) => k * k * (3 - 2 * k);

export function sampleLeg(l: Leg, t: number): Pose {
  const n = l.pts.length;
  const p0 = l.pts[0]!;
  if (t < l.turn) {
    const d = wrapPi(l.hd[0]! - l.h0);
    const k = Math.max(0, t / l.turn);
    return { x: p0.x, z: p0.z, h: l.h0 + d * smooth(k), v: 0, s: 0, w: (d * 6 * k * (1 - k)) / l.turn };
  }
  const q = Math.min(t - l.turn, l.t[n - 1]!);
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (l.t[mid]! <= q) lo = mid;
    else hi = mid;
  }
  const dt = l.t[hi]! - l.t[lo]!;
  const u = dt > 0 ? (q - l.t[lo]!) / dt : 1;
  // constant acceleration inside the piece
  const va = l.v[lo]!;
  const vb = l.v[hi]!;
  const ds = l.s[hi]! - l.s[lo]!;
  const f = ds > 0 ? Math.min(1, (va * u * dt + 0.5 * (vb - va) * u * u * dt) / ds) : 1;
  const a = l.pts[lo]!;
  const b = l.pts[hi]!;
  return { x: a.x + (b.x - a.x) * f, z: a.z + (b.z - a.z) * f, h: l.hd[lo]! + (l.hd[hi]! - l.hd[lo]!) * f, v: t - l.turn > l.t[n - 1]! ? 0 : va + (vb - va) * u, s: l.s[lo]! + ds * f, w: 0 };
}
