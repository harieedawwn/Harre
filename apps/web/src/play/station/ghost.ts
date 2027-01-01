/**
 * A hand that plays a station by itself, so that it looks like somebody at work: it goes to a thing, takes it, carries it, lets go. It uses the fingers of
 * the room (`World.take`), or the desk alone where there is no 3D. What it does next comes from a `Brain`: a made-up player (`worker`), or what
 * a real one has just done (host/tea/replay.ts).
 */
import type { TeaCup, TeaGuest } from "@harre/core";
import { BAGS, sameDrink, TANK_FULL, tanksOf, TRAY } from "@harre/core/modes/tea/rules.js";
import { ENOUGH, type Desk } from "./desk";
import type { P3, Pose, World } from "./world";

/** how each thing is held, and where its middle is from the middle of its place */
const HOLD: Record<string, { pose: Pose; off: P3 }> = {
  tap: { pose: "press", off: [0, -0.12, 0.2] }, bowl: { pose: "carry", off: [0, 0.05, 0.1] }, bottle: { pose: "hold", off: [0, -0.05, 0.1] }, lever: { pose: "grip", off: [0, 0.35, 0.1] },
  tank: { pose: "grip", off: [0, 0.55, 0.3] }, pump: { pose: "grip", off: [0, 0.45, 0.1] }, cup: { pose: "hold", off: [0, 0, 0.12] }, button: { pose: "press", off: [0, 0.12, 0.12] }, bag: { pose: "hold", off: [0, 0.05, 0.15] },
};
/** seconds to wait, or what to wait for (at most `PATIENCE`) */
type Wait = number | (() => boolean);
export type Move = Generator<Wait, void, void>;
/** what comes next; null = nothing now, asked again at the next picture */
export type Brain = (g: Ghost) => Move | null;
const PATIENCE = 4;

export class Ghost {
  private move: Move | null = null;
  private wait: Wait = 0;
  private since = 0;
  private seed = 11;
  constructor(readonly desk: Desk, readonly world: World | null, private brain: Brain) { if (world) world.ghost = { lead: null }; }
  get busy() { return this.move !== null; }
  /** seconds of the clock the picture runs on */
  tick(dt: number) {
    this.since += dt;
    if (this.move && (typeof this.wait === "number" ? this.since < this.wait : !this.wait() && this.since < PATIENCE)) return;
    if (!this.move) { this.move = this.brain(this); if (!this.move) return; }
    const r = this.move.next(); this.since = 0;
    if (r.done) { this.move = null; this.wait = 0; } else this.wait = r.value;
  }
  /** lets go of everything: somebody else plays on */
  stop() {
    this.move = null; this.desk.pourOff(); this.desk.squirtOff();
    if (this.world) { this.world.letGo(); this.world.ghost = null; }
  }
  /** about so long, never twice the same */
  private about(s: number) { this.seed = (this.seed * 16807) % 2147483647; return s * (0.85 + (0.35 * this.seed) / 2147483647); }

  // ---------- one hand, one thing
  private *reach(act: string, i: number): Move {
    const w = this.world, s = w?.spot(act, i), h = HOLD[act];
    if (!w?.ghost) return yield 0.2;
    if (s && h) w.ghost.lead = { pose: h.pose, at: [s.x + h.off[0], s.y + h.off[1], s.z + h.off[2]] };
    yield this.about(0.34);
  }
  private *carry(act: string, i: number, secs: number, up = 0): Move {
    const w = this.world; if (!w) return;
    const n = Math.round(secs * 30), s = w.spot(act, i);
    for (let k = 1; s && k <= n; k++) { w.carry([s.x, s.y + up, s.z], k / n); yield secs / n; }
    yield 0.12;
  }
  private rest() { if (this.world?.ghost) this.world.ghost.lead = null; }
  /** takes it, pulls it down by so much, lets go */
  private *handle(act: string, flat: () => unknown): Move {
    const w = this.world; yield* this.reach(act, 0);
    if (!w) return void flat();
    const s = w.spot(act, 0); if (!s || !w.take(act, 0)) return;
    if (act === "button") yield 0.16; else for (let k = 1; k <= 10; k++) { w.carry([s.x, s.y - 0.5, s.z], k / 10); yield 0.03; }
    yield 0.1; w.letGo(); this.rest();
  }

  // ---------- the movements of the three stations
  *plug(i: number): Move { yield* this.reach("tank", i); if (this.world) { this.world.take("tank", i); yield 0.4; this.world.letGo(); this.rest(); } else this.desk.plug(i); yield this.about(0.25); }
  pump = () => this.handle("pump", () => this.desk.pull());
  lever = () => this.handle("lever", () => this.desk.pull());
  button = () => this.handle("button", () => this.desk.pull());
  *pour(i: number): Move {
    const d = this.desk; yield* this.reach("tap", i);
    if (this.world ? !this.world.take("tap", i) : !d.pourOn(i)) return;
    yield () => d.pouring === null; yield 0.06; this.world?.letGo(); d.pourOff(); this.rest(); yield 0.1;
  }
  *drop(i: number): Move {
    const w = this.world; yield* this.reach("bowl", i);
    if (w) { if (!w.take("bowl", i)) return; yield 0.12; yield* this.carry("cup", 0, this.about(0.48), 0.5); w.letGo(); this.rest(); } else this.desk.drop(i);
    yield this.about(0.4);
  }
  *cover(i: number): Move {
    const d = this.desk, id = d.make.id; yield* this.reach("bottle", i);
    if (this.world ? !this.world.take("bottle", i) : !d.squirtOn(i)) return;
    yield () => d.make.done || d.make.id !== id; yield 0.1; this.world?.letGo(); this.rest(); yield () => d.make.id !== id; yield this.about(0.2);
  }
  *trash(): Move { const w = this.world; if (w) { if (w.take("cup", 0)) { yield 0.1; yield* this.carry("lever", 0, 0.4, 0.6); w.letGo(); } } else this.desk.trash(); yield 0.4; }
  *pack(c: TeaCup): Move {
    const w = this.world; yield* this.reach("cup", c.id);
    if (w) { if (!w.take("cup", c.id)) return; yield 0.1; yield* this.carry("machine", 0, this.about(0.55), 0.95); w.letGo(); this.rest(); } else this.desk.put(c);
    yield 0.2;
  }
  *give(c: TeaCup, seat: number): Move {
    const w = this.world; yield* this.reach("bag", c.id);
    if (w) { if (!w.take("bag", c.id)) return; yield 0.1; yield* this.carry("seat", seat, this.about(0.65)); yield 0.1; w.letGo(); this.rest(); } else this.desk.give(c, seat);
    yield this.about(0.4);
  }
}

/** a made-up player at this station: the next sensible thing. Questions are somebody else's (`gate` is open until they are answered) */
export const worker: Brain = (g) => {
  const d = g.desk, s = d.shop(), open = d.orders();
  if (!d.room.running() || d.gate || d.pumping || d.jammed()) return null;
  if (d.st === "kho") {
    const worth = (i: number) => s.tanks[i]! - 1.7 * open.filter((o) => tanksOf(o).includes(i)).length;
    const best = s.tanks.map((_, i) => i).filter((i) => s.tanks[i]! <= TANK_FULL - 2).sort((a, b) => worth(a) - worth(b))[0];
    if (best === undefined) return null;
    return s.plug !== null && s.tanks[s.plug]! <= TANK_FULL - 2 && worth(s.plug) <= worth(best) + 2 ? g.pump() : g.plug(best);
  }
  if (d.st === "pha") {
    const m = d.make, tray = d.cups("tray").length;
    if (m.done || m.bad !== null) return null;
    if (m.tea !== null) {
      // a cup that was begun is finished for whoever wants its tea
      const has = (o: TeaGuest) => d.stock(4 + o.top) >= +(m.top !== o.top) && d.stock(8 + o.cov) >= +(m.cov !== o.cov);
      const fits = open.filter((o) => o.tea === m.tea && (m.top === null || o.top === m.top) && (m.cov === null || o.cov === m.cov)), o = fits.find(has);
      if (!fits.length) return g.trash();
      if (m.level < ENOUGH) return g.pour(m.tea);
      if (!o) return null;
      return m.top === null ? g.drop(o.top) : g.cover(o.cov);
    }
    const o = tray < TRAY ? open.find((x) => tanksOf(x).every((i) => s.tanks[i]! >= 1)) : undefined;
    if (tray && (!o || tray >= 2 || !d.cups("belt").length)) return g.lever();
    return o ? g.pour(o.tea) : null;
  }
  if (d.cups("mach").length) return d.ready() && d.cups("bag").length < BAGS ? g.button() : null;
  for (const c of d.cups("bag")) { const k = s.seats.findIndex((x) => x && x.sat !== null && d.room.now() >= x.sat && sameDrink(x, c)); if (k >= 0) return g.give(c, k); }
  const belt = d.cups("belt"), c = belt.find((x) => s.seats.some((y) => y && sameDrink(x, y))) ?? belt[0];
  return c ? g.pack(c) : null;
};
