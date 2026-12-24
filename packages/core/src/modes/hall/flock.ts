/**
 * Everybody in the hall on their feet: who stands where, and how they get there without walking into each other.
 * A place is taken the moment somebody sets out for it, so no two people ever stand in one spot. Walkers follow `route()`,
 * turn aside for what is ahead, and whoever stands in the way steps back for a moment. Plain maths: no 3D, no clock.
 */
import { clearance, heightAt, type P2, type PickerMap } from "../picker/maps.js";
import { headingTo, route, wrapPi } from "../picker/nav.js";

/** two people closer than this touch */
export const BODY = 0.54;
/** free space a standing person claims */
const ROOM = 0.68;
const WALK = 1.45, RUN = 2.7;
const TURN = 8;

export interface Walker {
  id: string;
  x: number;
  z: number;
  /** heading, speed, metres walked so far and turning rate, as an avatar is driven */
  h: number;
  v: number;
  dist: number;
  w: number;
  /** the place that is theirs */
  to: P2;
  /** where to look once there */
  face: number;
  /** on a seat or at the microphone: nobody pushes them */
  fixed: boolean;
  walking: boolean;
  path: P2[];
  i: number;
  max: number;
  /** seconds without getting nearer, and the distance that was left */
  stuck: number;
  left: number;
  /** how firmly the others make way */
  firm: number;
  wait: number;
  /** passes through others: the class sitting down or getting up */
  ghost: boolean;
  tries: number;
}

export class Flock {
  readonly all = new Map<string, Walker>();
  constructor(readonly map: PickerMap) {}

  /** nearest spot to `p` where a person has room; `not` = who is asking */
  free(p: P2, not?: string, room = ROOM): P2 {
    const b = this.map.bounds;
    const c = { x: Math.min(b.x1 - 0.35, Math.max(b.x0 + 0.35, p.x)), z: Math.min(b.z1 - 0.3, Math.max(b.z0 + 0.35, p.z)) };
    const ok = (q: P2) => {
      if (clearance(this.map, q.x, q.z) < 0.3 || q.x < b.x0 + 0.3 || q.x > b.x1 - 0.3 || q.z < b.z0 + 0.3 || q.z > b.z1 - 0.25) return false;
      // not with one foot on an edge
      const y = heightAt(this.map, q.x, q.z);
      for (const [dx, dz] of [[0.17, 0], [-0.17, 0], [0, 0.15], [0, -0.15]] as const) if (Math.abs(heightAt(this.map, q.x + dx, q.z + dz) - y) > 0.03) return false;
      for (const o of this.all.values()) if (o.id !== not && Math.hypot(o.to.x - q.x, o.to.z - q.z) < room) return false;
      return true;
    };
    for (let r = 0; r < 14; r += 0.16) {
      const n = r ? Math.max(6, Math.round((r * 6.28) / 0.22)) : 1;
      let best: P2 | null = null, bd = Infinity;
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 6.283 + r * 2.4;
        const q = { x: c.x + Math.cos(a) * r, z: c.z + Math.sin(a) * r };
        const w = this.all.get(not ?? "");
        // of the places equally near the one on this side of it
        const d = w ? Math.hypot(q.x - w.x, q.z - w.z) : Math.abs(q.x);
        if (d < bd && ok(q)) (best = q), (bd = d);
      }
      if (best) return best;
    }
    return room > 0.56 ? this.free(p, not, 0.56) : c;
  }

  add(id: string, p: P2, face = 0): Walker {
    const to = this.free(p, id);
    const w: Walker = { id, x: to.x, z: to.z, h: face, v: 0, dist: 0, w: 0, to, face, fixed: false, walking: false, path: [], i: 0, max: WALK, stuck: 0, left: 0, firm: 1, wait: 0, ghost: false, tries: 0 };
    this.all.set(id, w);
    return w;
  }
  remove(id: string) {
    this.all.delete(id);
  }

  /** Walk there, or as near as there is room. `exact` = a seat or the microphone: theirs, whoever stands around. `within` = seconds. */
  send(id: string, p: P2, o: { face?: number | ((q: P2) => number); exact?: boolean; within?: number; wait?: number; ghost?: boolean } = {}): Walker | null {
    const w = this.all.get(id);
    if (!w) return null;
    w.to = o.exact ? { ...p } : this.free(p, id);
    w.face = typeof o.face === "function" ? o.face(w.to) : (o.face ?? 0);
    w.fixed = !!o.exact;
    w.ghost = !!o.ghost;
    w.wait = o.wait ?? 0;
    w.tries = 0;
    this.plan(w);
    const len = this.rest(w);
    w.max = o.within ? Math.min(3.8, Math.max(WALK, len / Math.max(0.6, o.within - w.wait - 0.5))) : len > 3.2 ? RUN : WALK;
    return w;
  }
  private plan(w: Walker) {
    w.path = w.ghost ? [{ x: w.x, z: w.z }, w.to] : route(this.map, w, w.to);
    w.i = 0;
    w.walking = Math.hypot(w.to.x - w.x, w.to.z - w.z) > 0.05;
    w.stuck = 0;
    w.firm = 1;
    w.left = Infinity;
  }
  private rest(w: Walker): number {
    let L = 0, a: P2 = w;
    for (let i = Math.max(1, w.i); i < w.path.length; i++) (L += Math.hypot(w.path[i]!.x - a.x, w.path[i]!.z - a.z)), (a = w.path[i]!);
    return L;
  }

  step(dt: number) {
    // small steps: a slow machine must not walk through people
    for (let n = Math.ceil(dt / 0.034), i = 0; i < n; i++) this.tick(dt / n);
  }
  private tick(dt: number) {
    if (dt <= 0) return;
    const list = [...this.all.values()];
    const want = new Map<Walker, P2>();
    for (const w of list) {
      let vx = 0, vz = 0;
      if (w.wait > 0) w.wait -= dt;
      else if (w.walking) {
        // a point a little further down the path
        const P = w.path;
        while (w.i < P.length - 1 && Math.hypot(P[w.i]!.x - w.x, P[w.i]!.z - w.z) < 0.34) w.i++;
        const q = P[w.i] ?? w.to, d = Math.hypot(q.x - w.x, q.z - w.z), end = Math.hypot(w.to.x - w.x, w.to.z - w.z);
        const L = w.i >= P.length - 1 ? end : end + 0.3;
        const sp = Math.min(w.max, Math.max(w.v, 0.5) + (w.max / 0.25) * dt, Math.sqrt(2 * 5 * L) + 0.12);
        vx = d > 1e-4 ? ((q.x - w.x) / d) * sp : 0;
        vz = d > 1e-4 ? ((q.z - w.z) / d) * sp : 0;
        if (!w.ghost) {
          let side = 0, brake = 1;
          for (const o of list) {
            if (o === w || o.ghost) continue;
            const dx = o.x - w.x, dz = o.z - w.z, D = Math.hypot(dx, dz);
            if (D > 1.25 || D < 1e-4) continue;
            const f = (dx * vx + dz * vz) / (D * (sp || 1)); // 1 = right ahead
            if (f < 0.35 || end < D * 0.8) continue;
            const s = (dx * vz - dz * vx) / (D * (sp || 1)); // which side they are on
            const near = 1 - (D - BODY) / (1.25 - BODY);
            // both keep to the same hand when they meet head on
            side += (Math.abs(s) < 0.14 ? 1 : -Math.sign(s)) * -1 * near * f;
            if (o.walking) brake = Math.min(brake, 1 - (0.5 * Math.max(0, near) * f) / w.firm);
          }
          const k = Math.max(-1.15, Math.min(1.15, side * 1.25)), c = Math.cos(k), n = Math.sin(k);
          [vx, vz] = [(vx * c - vz * n) * brake, (vx * n + vz * c) * brake];
        }
      } else {
        // somebody wants through: a step to the side; afterwards back to the own place
        const dx = w.to.x - w.x, dz = w.to.z - w.z, d = Math.hypot(dx, dz);
        let crowded = false;
        if (!w.fixed)
          for (const o of list) {
            if (!o.walking || o.ghost || o.wait > 0) continue;
            const q = o.path[Math.min(o.path.length - 1, o.i + 8)] ?? o.to, ux = q.x - o.x, uz = q.z - o.z, l = Math.hypot(ux, uz) || 1;
            const px = w.x - o.x, pz = w.z - o.z, D = Math.hypot(px, pz), ahead = (px * ux + pz * uz) / l;
            if (Math.hypot(o.x - w.to.x, o.z - w.to.z) < BODY + 0.3) crowded = true;
            if (D > 0.85 || ahead < 0.1) continue;
            const off = (px * uz - pz * ux) / l, s = off >= 0 ? 1 : -1, k = (1 - Math.abs(off) / 0.7) * 1.5;
            if (k > 0) (vx += (uz / l) * s * k), (vz -= (ux / l) * s * k);
          }
        const m = Math.hypot(vx, vz);
        if (m > 1.6) (vx *= 1.6 / m), (vz *= 1.6 / m);
        if (m === 0 && !crowded && d > 0.05) (vx = (dx / d) * Math.min(0.9, d * 4)), (vz = (dz / d) * Math.min(0.9, d * 4));
      }
      want.set(w, { x: w.x + vx * dt, z: w.z + vz * dt });
    }
    const from = new Map(list.map((w) => [w, { x: w.x, z: w.z }]));
    for (const w of list) Object.assign(w, want.get(w)!);
    // nobody inside anybody: whoever stands gives way more than whoever walks
    const give = (w: Walker) => (w.fixed && !w.walking ? 0.02 : (w.walking ? 0.55 : 1) / w.firm);
    for (let it = 0; it < 6; it++) {
      let any = false;
      for (let i = 0; i < list.length; i++)
        for (let j = i + 1; j < list.length; j++) {
          const a = list[i]!, b = list[j]!;
          if (a.ghost || b.ghost || (a.fixed && b.fixed)) continue;
          let dx = b.x - a.x, dz = b.z - a.z, d = Math.hypot(dx, dz);
          if (d >= BODY) continue;
          if (d < 1e-3) (dx = 0.01 * (i % 2 ? 1 : -1)), (dz = 0.01), (d = 0.0141);
          any = true;
          const ga = give(a), gb = give(b), k = (BODY + 0.004 - d) / d / (ga + gb);
          a.x -= dx * k * ga; a.z -= dz * k * ga;
          b.x += dx * k * gb; b.z += dz * k * gb;
        }
      for (const w of list) if (!w.ghost && !(w.fixed && !w.walking)) this.walls(w);
      if (!any) break;
    }
    for (const w of list) {
      const p = from.get(w)!, dx = w.x - p.x, dz = w.z - p.z, moved = Math.hypot(dx, dz);
      w.dist += moved;
      const v = moved / dt;
      w.v += (v - w.v) * Math.min(1, dt * 14);
      if (w.v < 0.05 && !w.walking) w.v = 0;
      let h = w.h;
      if (w.walking && w.wait <= 0) {
        const q = w.path[w.i] ?? w.to;
        // look where the feet go, but never spin on a shove
        h = moved > 0.3 * w.max * dt ? Math.atan2(dx, dz) : headingTo(w, q);
        const left = Math.hypot(w.to.x - w.x, w.to.z - w.z), rest = left + 0.02 * (w.path.length - w.i);
        if (left < 0.06) this.arrive(w);
        else if (rest < w.left - 0.05) (w.left = rest), (w.stuck = 0);
        else if ((w.stuck += dt) > 0.35) this.unstick(w);
      } else if (!w.walking && w.v < 0.3) h = w.face;
      const turn = wrapPi(h - w.h), s = Math.sign(turn) * Math.min(Math.abs(turn), TURN * dt * Math.min(1, 0.25 + Math.abs(turn) * 1.6));
      w.h += s;
      w.w = s / dt;
    }
  }
  private arrive(w: Walker) {
    w.walking = false;
    w.firm = 1;
    if (w.ghost) (w.x = w.to.x), (w.z = w.to.z), (w.ghost = false);
  }
  private unstick(w: Walker) {
    w.stuck = 0;
    w.left = Infinity;
    w.tries++;
    // near enough: this is the place now, unless somebody already has it
    if (!w.fixed && w.tries > 2) {
      const q = this.free(w, w.id, 0.56);
      if (Math.hypot(q.x - w.x, q.z - w.z) < 0.5) w.to = q;
    }
    w.path = route(this.map, w, w.to);
    w.i = 0;
    // two who block each other must not grow equally firm
    let k = 0;
    for (const c of w.id) k = (k * 31 + c.charCodeAt(0)) % 97;
    w.firm = Math.min(14, w.firm * (w.tries % 3 === 0 ? 0.3 : 1.6 + k / 40));
  }
  private walls(w: Walker) {
    const d = clearance(this.map, w.x, w.z), need = 0.27;
    if (d >= need) return;
    const e = 0.02;
    const gx = clearance(this.map, w.x + e, w.z) - clearance(this.map, w.x - e, w.z), gz = clearance(this.map, w.x, w.z + e) - clearance(this.map, w.x, w.z - e), l = Math.hypot(gx, gz) || 1;
    w.x += (gx / l) * (need - d);
    w.z += (gz / l) * (need - d);
  }
}

/** Who sits where: the nearest to the back wall go up first, and in a row nobody crosses anybody. id → seat */
export function assignSeats(people: readonly { id: string; x: number; z: number }[], seats: readonly P2[]): Map<string, P2> {
  const rows = new Map<number, P2[]>();
  for (const s of seats.slice(0, people.length)) rows.set(s.z, [...(rows.get(s.z) ?? []), s]);
  const byZ = [...people].sort((a, b) => a.z - b.z || a.x - b.x), out = new Map<string, P2>();
  for (const [, row] of [...rows].sort((a, b) => a[0] - b[0])) {
    const who = byZ.splice(0, row.length).sort((a, b) => a.x - b.x);
    [...row].sort((a, b) => a.x - b.x).forEach((s, i) => out.set(who[i]!.id, s));
  }
  return out;
}
