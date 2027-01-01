/**
 * The director of a tug with a long rope: which shot, which team, who. It goes by what happens (a heave, the flag changing sides, a win
 * in reach, the last seconds) and by who has not been seen from near yet. Pure, so whole matches can be tried without a picture;
 * live/tug.ts frames what it says. Something bigger may cut in after MIN seconds, everything else waits for HOLD.
 */
import type { Shots } from "../race/shots";

export const SHOTS = ["whole", "flag", "row", "low", "anchor", "face"] as const;
export type Shot = (typeof SHOTS)[number];
export const TUG: Shots = { id: "tug", list: SHOTS, wide: ["whole", "flag", "low", "anchor"], near: "face" };
type Side = 0 | 1;
/** `x` = metres from the flag, always positive; in the order of the row */
export interface Puller { id: string; side: Side; x: number; /** has been near on the screen */ seen: boolean; /** nobody stands between them and the camera */ open: boolean }
export interface Match { pos: number; force: readonly [number, number]; /** 0 … 1: how near the end is */ tense: number; men: readonly Puller[] }

const MIN = 3, HOLD = 5;
/** the whole picture or the flag comes back at least this often */
const BACK = 20;
/** metres of a row in the picture to both sides of its middle; metres a second of the ride, and the longest one */
export const HALF = 1.45;
const SPEED = 0.8, RIDE = 7.2;
/** the front ones of a team: with the flag in the picture they are seen */
export const FRONT = 3;
/** seconds of each shot when nothing happens */
const LAST: Record<Shot, number> = { whole: 6, flag: 7, row: 9, low: 7, anchor: 5.5, face: 5.5 };
/** seen from where (degrees toward the flag of that team) and how large people are: two shots one after the other differ in one of them */
const LOOK: Record<Shot, readonly [number, number]> = { whole: [30, 0.3], flag: [0, 1], row: [24, 1.8], low: [62, 1.2], anchor: [10, 1.9], face: [18, 2.2] };
const wide = (s: Shot) => s === "whole" || s === "flag";

export interface Plan { shot: Shot; side: Side; /** whom it is about; for a ride those it passes */ who: string[]; /** a ride along the row, metres from the flag */ from: number; to: number; secs: number; prio: number }

export class Director {
  plan: Plan = { shot: "whole", side: 0, who: [], from: 0, to: 0, secs: LAST.whole, prio: 0 };
  /** chosen by hand: the camera stays there */
  hand: Shot | null = null;
  /** followed by hand */
  focus: string | null = null;
  since = -Infinity;
  /** when the whole picture or the flag was last on */
  private based = 0;
  private turn = 0;
  private bases = 0;
  /** which team leads, once the flag is clearly on its side */
  private ahead: Side | null = null;
  private tired: [boolean, boolean] = [true, true];
  private close = false;
  private late = false;
  /** something that happened and has not been shown yet */
  private news: { at: number; plan: () => Plan } | null = null;
  private prev: Plan | null = null;

  get shot() { return this.plan.shot; }

  /** true = cut */
  update(t: number, m: Match): boolean {
    if (!m.men.length) return false;
    this.watch(t, m);
    if (wide(this.shot)) this.based = t;
    if (this.hand || this.focus) {
      const p = this.byHand(m), now = this.plan;
      if (this.since > -Infinity && p.shot === now.shot && p.side === now.side && (p.shot === "row" ? Math.abs(p.from - now.from) < 0.05 : p.who[0] === now.who[0])) return (now.who = p.who), false;
      return this.cut(t, p);
    }
    if (this.since === -Infinity) return this.cut(t, this.of("whole", 0, m, 2));
    const held = t - this.since, p = this.plan;
    if (this.news && t - this.news.at > 4) this.news = null;
    if (this.news && held >= MIN) {
      const next = this.news.plan();
      // nothing to cut to when the picture shows it already
      const back = wide(next.shot) || t - this.based + next.secs <= BACK;
      if (back && next.shot !== p.shot && next.prio > p.prio && !(wide(p.shot) && wide(next.shot)) && apart(p, next)) return (this.news = null), this.cut(t, next);
      if (wide(p.shot) && wide(next.shot)) this.news = null;
    }
    // somebody of this shot has gone
    if (!p.who.some((id) => m.men.some((x) => x.id === id)) && held >= MIN) return this.cut(t, this.next(t, m));
    if (held < Math.max(HOLD, this.news ? HOLD : this.close || this.late ? Math.min(p.secs, 6) : p.secs)) return false;
    return this.cut(t, this.next(t, m));
  }
  /** back to the shots by themselves, or this one from the next picture on */
  choose(shot: Shot | null, focus: string | null) {
    this.hand = shot;
    this.focus = focus;
    if (!shot && !focus) this.since = Math.min(this.since, -99);
  }
  private cut(t: number, p: Plan): boolean {
    this.prev = this.plan;
    this.plan = p;
    this.since = t;
    return true;
  }

  private watch(t: number, m: Match) {
    const tell = (plan: () => Plan) => (this.news = { at: t, plan }), lead: Side = m.pos < 0 ? 0 : 1, far = Math.abs(m.pos);
    for (const i of [0, 1] as const) {
      if (m.force[i] < 0.3) this.tired[i] = true;
      else if (m.force[i] > 0.62 && this.tired[i]) {
        this.tired[i] = false;
        tell(() => this.of(this.turn++ % 2 ? "face" : "low", i, m, 1));
      }
    }
    if (far > 4 && lead !== this.ahead) {
      if (this.ahead !== null) tell(() => this.of("flag", lead, m, 2));
      this.ahead = lead;
    }
    if (!this.late && m.tense > 0) (this.late = true), tell(() => this.of("whole", lead, m, 2));
    if (!this.close && far > 78) (this.close = true), tell(() => this.of("flag", lead, m, 3));
    else if (this.close && far < 62) this.close = false;
  }

  private next(t: number, m: Match): Plan {
    const now = this.plan;
    if (!wide(now.shot)) {
      const more = this.detail(m);
      // one more from near, if the flag is still back in time
      if (t - this.based + more.secs + 1 <= BACK && !this.close && (more.shot !== now.shot || more.shot === "row") && apart(now, more)) return more;
      const flag = this.close || this.late || this.bases++ % 2 === 0;
      return this.of(flag ? "flag" : "whole", now.side, m);
    }
    for (let k = 0; k < 4; k++) { const d = this.detail(m); if (apart(now, d)) return d; }
    return this.of(now.shot === "whole" ? "flag" : "whole", now.side, m);
  }
  /** from near: whoever has not been seen yet, else in turn */
  private detail(m: Match): Plan {
    const last = wide(this.shot) ? this.prev : this.plan, n = this.turn++;
    const left = ([0, 1] as const).map((i) => m.men.filter((x) => x.side === i && !x.seen));
    const other: Side = last?.side ? 0 : 1;
    const side: Side = left[0]!.length || left[1]!.length ? (left[other]!.length >= (last && last.shot === "row" ? 1 : left[1 - other]!.length) ? other : ((1 - other) as Side)) : other;
    const list = left[side]!;
    if (list.length > 2) return this.ride(side, list[0]!.x, list.at(-1)!.x, m);
    const row = m.men.filter((x) => x.side === side);
    if (list.length) return list.at(-1) === row.at(-1) && row.length > 2 ? this.of("anchor", side, m) : this.of("face", side, m, 0, list[0]!.id);
    const hard: Side = m.force[0] >= m.force[1] ? 0 : 1;
    switch (n % 5) {
      case 0: return this.of("low", side, m);
      case 1: return Math.abs(m.force[0] - m.force[1]) < 0.25 ? this.of("face", hard, m) : this.of("face", hard, m, 0, m.men.filter((x) => x.side === hard && x.open)[n % 4]?.id);
      case 2: return row.length > 5 ? this.ride(side, FRONT, row.at(-1)!.x, m) : this.of("low", side, m);
      case 3: return this.of("anchor", side, m);
      default: { const l = row.filter((x) => x.open); return this.of("face", side, m, 0, l[(n * 7) % l.length]?.id); }
    }
  }
  /** slowly along the row; away from the flag and back in turn */
  private ride(side: Side, a: number, b: number, m: Match): Plan {
    const row = m.men.filter((x) => x.side === side), end = row.at(-1)!.x, lo = Math.min(a + HALF * 0.55, Math.max(row[0]!.x + HALF, end - HALF)), hi = Math.max(lo, Math.min(b, end) - HALF * 0.55);
    const to = Math.min(hi, lo + RIDE), secs = Math.max(6, Math.min(LAST.row, (to - lo) / SPEED));
    return { shot: "row", side, who: row.filter((x) => x.x > lo - HALF && x.x < to + HALF).map((x) => x.id), from: lo, to, secs, prio: 0 };
  }
  /** `id` = who a face is; without it the two at the flag look at each other */
  private of(shot: Shot, side: Side, m: Match, prio = 0, id?: string): Plan {
    let row = m.men.filter((x) => x.side === side);
    if (!row.length) (side = (1 - side) as Side), (row = m.men.filter((x) => x.side === side));
    const front = ([0, 1] as const).flatMap((i) => m.men.filter((x) => x.side === i).slice(0, shot === "face" ? 1 : FRONT)), ids = (l: readonly Puller[]) => l.map((x) => x.id);
    if (shot === "row") return { ...this.ride(side, 0, Infinity, m), prio };
    const who = shot === "whole" ? ids(m.men) : shot === "flag" ? ids(front) : shot === "low" ? ids(row.slice(0, 5)) : shot === "anchor" ? ids(row.slice(-1)) : id ? [id] : ids(front);
    return { shot, side, who, from: 0, to: 0, secs: LAST[shot], prio };
  }
  private byHand(m: Match): Plan {
    const f = m.men.find((x) => x.id === this.focus), shot = this.hand ?? (wide(this.shot) ? "face" : this.shot), side = f?.side ?? this.plan.side;
    if (!f) return shot === this.plan.shot && shot !== "whole" && shot !== "flag" && this.since > -Infinity ? { ...this.plan, who: this.plan.who.filter((id) => m.men.some((x) => x.id === id)).length ? this.plan.who : this.of(shot, side, m).who } : this.of(shot, side, m, 9);
    // whoever is followed stays in the middle
    if (shot === "row") return { ...this.of("row", side, m, 9), from: f.x, to: f.x, who: [f.id] };
    return this.of(shot, side, m, 9, f.id);
  }
}
/** a cut between these two looks like a cut: another size, or at least 30 degrees */
export function apart(a: Plan, b: Plan): boolean {
  const two = (k: Plan) => k.shot === "face" && k.who.length > 1, of = (k: Plan) => (two(k) ? ([0, 1.7] as const) : LOOK[k.shot]), turn = (k: Plan, az: number) => (k.side ? -az : az), [x, p] = of(a), [y, q] = of(b);
  return Math.max(p / q, q / p) >= 1.4 || Math.abs(turn(a, x) - turn(b, y)) >= 30;
}
