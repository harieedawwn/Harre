/** The lens of the directors (race and tug): what it takes to have these points in the picture, and how it gets there without a jolt. Plain numbers, no three. */
export interface Frame { at: [number, number, number]; /** degrees */ az: number; el: number; /** metres */ d: number; fov: number }
type P = readonly [number, number, number];

/** critically damped: from where it is to where it should be, without a jolt */
export class Ease {
  v = 0;
  constructor(public x = 0) {}
  go(to: number, time: number, dt: number) {
    if (dt <= 0) return this.x;
    const w = 2 / time, q = w * dt, e = 1 / (1 + q + 0.48 * q * q + 0.235 * q * q * q), d = this.x - to, k = (this.v + w * d) * dt;
    this.v = (this.v - w * k) * e;
    return (this.x = to + (d + k) * e);
  }
  put(x: number) { this.x = x; this.v = 0; }
}

/** from this side every point is in a picture of w × h; the middle of them in its middle. `air` = room around them, `least` = never nearer */
export function frame(r: { w: number; h: number }, pts: readonly P[], az: number, el: number, fov: number, air: number, least = 3.6): Frame {
  const v = Math.tan((fov * Math.PI) / 360) / air, h = v * (r.w / r.h), a = (az * Math.PI) / 180, e = (el * Math.PI) / 180;
  const R = [Math.cos(a), 0, -Math.sin(a)], F = [Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)], U = [-Math.sin(a) * Math.sin(e), Math.cos(e), -Math.cos(a) * Math.sin(e)];
  const at = [0, 1, 2].map((i) => (Math.min(...pts.map((p) => p[i]!)) + Math.max(...pts.map((p) => p[i]!))) / 2) as [number, number, number];
  const dot = (p: P, q: readonly number[]) => (p[0] - at[0]) * q[0]! + (p[1] - at[1]) * q[1]! + (p[2] - at[2]) * q[2]!;
  let d = 5;
  for (let k = 0; k < 5; k++) {
    let need = least, l = Infinity, g = -Infinity, b = Infinity, t = -Infinity;
    for (const p of pts) {
      const x = dot(p, R), y = dot(p, U), w = dot(p, F);
      need = Math.max(need, w + Math.abs(x) / h, w + Math.abs(y) / v);
    }
    d = need;
    for (const p of pts) { const q = d - dot(p, F), x = dot(p, R) / q, y = dot(p, U) / q; (l = Math.min(l, x)), (g = Math.max(g, x)), (b = Math.min(b, y)), (t = Math.max(t, y)); }
    for (let i = 0; i < 3; i++) at[i]! += (((l + g) / 2) * R[i]! + ((b + t) / 2) * U[i]!) * d * 0.9;
  }
  return { at, az, el, d, fov };
}
/** the seven numbers of a picture, each on its way to where it should be */
export class Lens {
  private e = { x: new Ease(), y: new Ease(), z: new Ease(), az: new Ease(), el: new Ease(), d: new Ease(), fov: new Ease() };
  put(f: Frame) {
    const e = this.e;
    e.x.put(f.at[0]), e.y.put(f.at[1]), e.z.put(f.at[2]), e.az.put(f.az), e.el.put(f.el), e.d.put(f.d), e.fov.put(f.fov);
  }
  /** what the picture is about takes it along */
  shift(x: number) { this.e.x.x += x; }
  /** `time` = seconds for most of a move, `turn` for the angles */
  go(f: Frame, time: number, turn: number, dt: number): Frame {
    const e = this.e;
    return { at: [e.x.go(f.at[0], time, dt), e.y.go(f.at[1], time, dt), e.z.go(f.at[2], time, dt)], az: e.az.go(f.az, turn, dt), el: e.el.go(f.el, turn, dt), d: e.d.go(f.d, time, dt), fov: e.fov.go(f.fov, time, dt) };
  }
}
