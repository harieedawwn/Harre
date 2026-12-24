/** The rules of the hall both pictures share (3D and flat): where newcomers stand, what a tap means, who sits where. */
import { assignSeats, Flock, HALL, BLOCK, LAMP, STAGE, TIERS, SPEAK_H, hallPoint, hallSeats, inside, micPlaces, type HallHost, type HallPlace, type P2, type Walker } from "@harre/core";
import { hallBus } from "./bus";

const SPREAD = 2.39996;
const tiers = { x0: TIERS.x0, x1: TIERS.x1, z0: TIERS.z0, z1: TIERS.z0 + TIERS.deep * TIERS.n };
/** seats grow in steps, so that a latecomer does not move the whole class */
const STEPS = [8, 14, 20, 28, 36, 45, 56, 70];
const seatsFor = (n: number) => hallSeats(STEPS.find((x) => x >= n) ?? n);

export class Plan {
  readonly flock = new Flock(HALL);
  seated = false;
  private seat = new Map<string, P2>();
  private back = new Map<string, { p: P2; face: number }>();
  private mic: readonly string[] = [];
  /** sits down on arrival */
  readonly sits = new Set<string>();

  /** where people look: at a thing they gathered round, at the audience otherwise */
  private face = (q: P2): number => {
    if (inside(STAGE, q)) return SPEAK_H / 2;
    const c = { x: (BLOCK.x0 + BLOCK.x1) / 2, z: (BLOCK.z0 + BLOCK.z1) / 2 };
    if (inside(BLOCK, q)) return 0;
    if (Math.hypot(q.x - LAMP.x, q.z - LAMP.z) < 1.25) return Math.atan2(LAMP.x - q.x, LAMP.z - q.z);
    if (inside(BLOCK, q, 0.6)) return Math.atan2(c.x - q.x, c.z - q.z) * 0.8;
    return Math.sin(q.x * 7 + q.z * 3) * 0.35;
  };

  /** Someone new. Returns true when they were here before and simply stand there again. */
  add(id: string): boolean {
    const was = hallBus.stood.get(id), a = hallBus.asked.get(id), n = this.flock.all.size;
    const p = was ?? (a?.x !== undefined && a.z !== undefined ? hallPoint(a.x, a.z) : null);
    // the first ones stand together in the middle, the class grows outwards
    const r = 0.62 * Math.sqrt(n), k = n * SPREAD;
    const w = this.flock.add(id, p ?? { x: Math.sin(k) * r * 1.55 - 0.1, z: 0.85 + Math.cos(k) * r * 0.55 });
    w.h = w.face = was?.h ?? this.face(w);
    if (p && !was && inside(tiers, p)) this.sits.add(id);
    if (this.seated) {
      this.back.set(id, { p: { ...w.to }, face: w.face });
      this.put(id, this.freeSeat());
    }
    return !!p;
  }
  remove(id: string) {
    this.flock.remove(id);
    this.seat.delete(id);
    this.back.delete(id);
    this.sits.delete(id);
  }
  private freeSeat(): P2 {
    const taken = [...this.seat.values()], ok = (s: P2) => taken.every((t) => Math.hypot(t.x - s.x, t.z - s.z) > 0.5);
    return [...seatsFor(this.flock.all.size), ...hallSeats(84)].find(ok) ?? { x: 0, z: 1 };
  }
  /** straight onto a seat, no walk */
  private put(id: string, s: P2) {
    const w = this.flock.all.get(id)!;
    Object.assign(w, { x: s.x, z: s.z, to: { ...s }, fixed: true, walking: false, h: this.look(s), face: this.look(s) });
    this.seat.set(id, s);
    this.sits.add(id);
  }
  /** from a seat towards the stage, still showing their face to us */
  private look = (s: P2) => 0.18 + (s.x - TIERS.x0) * 0.045;

  /** a tap on the phone */
  go(id: string, x: number, z: number): Walker | null {
    if (this.seated) return null;
    const p = hallPoint(x, z);
    this.sits.delete(id);
    if (inside(tiers, p, 0.05)) {
      const others = [...this.flock.all.values()].filter((w) => w.id !== id);
      const s = hallSeats(84).filter((q) => inside(tiers, q) && others.every((w) => Math.hypot(w.to.x - q.x, w.to.z - q.z) > 0.55)).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0];
      if (s) {
        this.sits.add(id);
        return this.flock.send(id, s, { exact: true, face: this.look(s) });
      }
    }
    return this.flock.send(id, p, { face: this.face });
  }

  /** The teacher's part. Returns who has somewhere to go now. `now` = no walking (page opened, motion low). */
  hall(h: HallHost, now: boolean) {
    const f = this.flock;
    if (h.seated && !this.seated) {
      this.seated = true;
      this.back.clear();
      for (const w of f.all.values()) this.back.set(w.id, { p: { ...w.to }, face: w.face });
      const list = [...f.all.values()], seats = seatsFor(list.length).slice();
      this.seat = assignSeats(list, seats);
      const rows = [...new Set([...this.seat.values()].map((s) => s.z))].sort((a, b) => a - b);
      for (const [id, s] of this.seat) {
        if (now) this.put(id, s);
        else {
          this.sits.add(id);
          // the back row goes up first
          f.send(id, s, { exact: true, ghost: true, within: 4.9, wait: rows.indexOf(s.z) * 0.32 + (Math.abs(s.x * 13) % 0.3), face: this.look(s) });
        }
      }
    } else if (!h.seated && this.seated) {
      this.seated = false;
      this.sits.clear();
      this.mic = [];
      for (const [id, b] of this.back) {
        const w = f.all.get(id);
        if (!w) continue;
        w.fixed = false;
        if (now) Object.assign(w, { ...b.p, to: { ...b.p }, face: b.face, h: b.face, walking: false });
        else f.send(id, b.p, { exact: true, ghost: true, face: b.face, wait: 0.35 + (Math.abs(w.x * 17 + w.z * 5) % 0.9), within: 5 }), (w.fixed = false);
      }
      this.seat.clear();
    }
    const mic = h.speakers.filter((id) => f.all.has(id));
    if (mic.join() === this.mic.join()) return;
    const at = micPlaces(mic.length);
    for (const id of this.mic) if (!mic.includes(id) && f.all.has(id)) {
      const s = this.seat.get(id) ?? this.freeSeat();
      this.seat.set(id, s);
      if (now) this.put(id, s);
      else this.sits.add(id), f.send(id, s, { exact: true, ghost: true, within: 4, face: this.look(s) });
    }
    mic.forEach((id, i) => {
      this.sits.delete(id);
      const w = f.all.get(id)!;
      if (now) Object.assign(w, { ...at[i]!, to: { ...at[i]! }, fixed: true, walking: false, h: SPEAK_H, face: SPEAK_H });
      else if (Math.hypot(w.to.x - at[i]!.x, w.to.z - at[i]!.z) > 0.02) f.send(id, at[i]!, { exact: true, ghost: true, within: 4, face: SPEAK_H });
    });
    this.mic = mic;
  }
  /** the page moves on: the next lobby finds everybody here */
  keep() {
    for (const w of this.flock.all.values()) {
      const b = this.seated ? this.back.get(w.id) : null;
      hallBus.stood.set(w.id, b ? { ...b.p, h: b.face } : { ...w.to, h: w.face });
    }
  }
}
export type { HallPlace };
