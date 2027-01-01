/**
 * The director of the race: which shot, and who it is about. Pure, so it can be tried on whole races without a picture; live/race.ts
 * frames what it says. Something bigger may cut in after MIN seconds, everything else waits for HOLD.
 */
export const SHOTS = ["side", "front", "chase", "high", "duel", "line"] as const;
export type Shot = (typeof SHOTS)[number];
export interface Mark { id: string; /** metres, metres a second */ x: number; v: number; done: boolean; /** when they last stumbled */ trip?: number }

const MIN = 3, HOLD = 5, REST = 9;
/** two this close are a duel; near the end it is what everybody wants to see */
const DUEL_M = 1.5, LATE = 0.65;
/** seconds before a runner is at the line that the camera has to be there */
const AHEAD = 4.5;
/** the group a shot is about: metres behind its first one, and how many */
const GROUP: Record<Shot, readonly [number, number]> = { side: [6, 5], front: [3.2, 3], chase: [5, 4], high: [30, 8], duel: [0, 2], line: [0, 8] };
const ROUND: readonly Shot[] = ["side", "front", "side", "chase", "side", "high"];

export class Director {
  shot: Shot = "high";
  /** ids; empty only when nobody runs */
  who: string[] = [];
  /** chosen by hand: the camera stays there */
  hand: Shot | null = null;
  /** followed by hand */
  focus: string | null = null;
  since = -Infinity;
  private prio = 0;
  private turn = 0;
  /** who leads, once that has held for a moment: the white name follows it */
  lead = "";
  private next = "";
  private nextAt = 0;
  private leadAt = -Infinity;
  private places = new Map<string, { at: number; place: number }[]>();
  private crossed = -Infinity;
  private home = 0;
  private duelAt = -Infinity;

  /** `men` in the order of the race. true = cut */
  update(t: number, men: readonly Mark[], track: number): boolean {
    if (!men.length) return false;
    const run = men.filter((m) => !m.done);
    this.watch(t, men, run);
    if (this.hand || this.focus) {
      const shot = this.hand ?? this.shot;
      const who = this.group(shot, run, men, track);
      if (shot === this.shot && who[0] === this.who[0]) return (this.who = this.keep(who, men)), false;
      return this.cut(t, shot, who, 9);
    }
    const held = t - this.since, w = this.want(t, run, men, track);
    if (this.since === -Infinity) return this.cut(t, w.shot, w.who, w.prio);
    const bigger = w.prio > this.prio, may = held >= (bigger ? MIN : w.prio ? HOLD : REST);
    if (may && w.shot !== this.shot) return this.cut(t, w.shot, w.who, w.prio);
    // somebody else from the same side would look like a mistake: seen from the side instead
    if (may && w.prio > 0 && w.shot !== "line" && w.who[0] !== this.who[0]) return this.cut(t, this.shot === "side" ? "front" : "side", w.who, w.prio);
    const now = this.group(this.shot, run, men, track);
    // the shot stays with the one it was made for as long as that makes sense
    this.who = this.shot === "line" || this.shot === "high" ? now : this.keep(this.who.length ? this.who : now, men);
    if (!this.who.length) this.who = now;
    return false;
  }
  /** the shot begins anew with the next picture */
  choose(shot: Shot | null, focus: string | null) {
    this.hand = shot;
    this.focus = focus;
    if (!shot && !focus) this.since = Math.min(this.since, -HOLD), this.prio = 0;
  }
  private cut(t: number, shot: Shot, who: string[], prio: number): boolean {
    if (shot === "duel") this.duelAt = t;
    this.shot = shot;
    this.who = who;
    this.prio = prio;
    this.since = t;
    return true;
  }

  private watch(t: number, men: readonly Mark[], run: readonly Mark[]) {
    const first = run[0]?.id ?? "";
    if (men.length - run.length !== this.home) (this.home = men.length - run.length), (this.crossed = t), (this.lead = first);
    if (first !== this.lead) {
      if (first !== this.next) (this.next = first), (this.nextAt = t);
      else if (t - this.nextAt > 0.8) (this.lead = first), (this.leadAt = t);
    } else this.next = "";
    men.forEach((m, place) => {
      const l = this.places.get(m.id) ?? [];
      this.places.set(m.id, l);
      if (!l.length || t - l[l.length - 1]!.at > 1) l.push({ at: t, place });
      while (l.length && t - l[0]!.at > 7) l.shift();
    });
  }
  private want(t: number, run: readonly Mark[], men: readonly Mark[], track: number): { shot: Shot; who: string[]; prio: number } {
    const of = (shot: Shot, prio: number, first?: Mark) => ({ shot, prio, who: this.group(shot, run, men, track, first) });
    const a = run[0], eta = a ? (track - a.x) / Math.max(1, a.v) : Infinity;
    if (!a || eta < (this.shot === "line" ? AHEAD + 2 : AHEAD) || (this.home > 0 && t - this.crossed < 3.5)) return of("line", 4);
    if (t < MIN) return of("high", 3);
    const near = eta < AHEAD + MIN + 1; // a new shot now would be in the way of the line
    if (near) return { shot: this.shot, who: this.who, prio: this.prio };
    if (a.x > LATE * track && run[1] && a.x - run[1].x < DUEL_M && (this.shot === "duel" ? t - this.since < REST : t - this.duelAt > REST + HOLD)) return of("duel", 3);
    if (t - this.leadAt < 2) return of("front", 2);
    const up = run.find((m, i) => i < 4 && (this.places.get(m.id)?.[0]?.place ?? 0) - men.indexOf(m) >= 2);
    if (up && this.prio < 1) return of("front", 1, up);
    // one of the first three trips and nobody would see it
    const fell = run.slice(0, 3).find((m) => t - (m.trip ?? -9) < 0.5 && !this.who.includes(m.id));
    if (fell && this.prio < 1) return of(this.shot === "front" ? "side" : "front", 1, fell);
    if (t - this.since >= REST || this.shot === "line" || (this.shot === "high" && t - this.since >= MIN)) {
      let shot = this.shot === "high" || this.shot === "line" ? "side" : ROUND[(this.turn = (this.turn + 1) % ROUND.length)]!;
      // from behind, a leader far ahead would be the smallest one in the picture
      if (shot === "chase" && (!run[1] || a.x - run[1].x > 5)) shot = this.shot === "side" ? "front" : "side";
      return { ...of(shot === this.shot ? "side" : shot, 0), prio: this.shot === "high" || this.shot === "line" ? 1 : 0 };
    }
    return { shot: this.shot, who: this.who, prio: this.prio };
  }

  private group(shot: Shot, run: readonly Mark[], men: readonly Mark[], track: number, first?: Mark): string[] {
    const all = run.length ? run : men, a = first ?? all.find((m) => m.id === this.focus) ?? all[0]!, [back, n] = GROUP[shot];
    if (shot === "line") {
      const at = men.filter((m) => m.done || m.x > track - 0.6);
      return at.slice(-3).map((m) => m.id);
    }
    if (shot === "duel") {
      // the two closest to each other, or whoever is closest to the one followed
      let best: [Mark, Mark] | null = null;
      const l = all.length > 1 ? all : men;
      for (let i = 1; i < l.length; i++) for (const p of [[l[i - 1]!, l[i]!] as [Mark, Mark]]) if ((!this.focus || p.some((m) => m.id === this.focus)) && (!best || p[0].x - p[1].x < best[0].x - best[1].x)) best = p;
      return best && best[0].x - best[1].x < 8 ? best.map((m) => m.id) : [a.id];
    }
    if (this.focus && shot !== "high") return shot === "chase" ? [a.id, ...all.filter((m) => m !== a && m.x > a.x && m.x - a.x < back).slice(0, 3).map((m) => m.id)] : [a.id];
    return [a.id, ...all.filter((m) => m !== a && m.x <= a.x + 0.8 && a.x - m.x < back).map((m) => m.id)].slice(0, n);
  }
  /** nobody new comes in; whoever falls far behind is let go */
  private keep(who: readonly string[], men: readonly Mark[]): string[] {
    const l = who.flatMap((id) => men.find((m) => m.id === id) ?? []).sort((a, b) => b.x - a.x), back = GROUP[this.shot][0] + (this.shot === "duel" ? 4 : this.shot === "chase" ? 1 : 2);
    return l.filter((m) => l[0]!.x - m.x < back).map((m) => m.id);
  }
}

// ---------- by hand ----------
/** the shots of a mode with a director: their names in order of the keys, which one to take for somebody out of a picture of everybody */
export interface Shots { id: "race" | "tug"; list: readonly string[]; /** these show everybody */ wide: readonly string[]; near: string }
export const RACE: Shots = { id: "race", list: SHOTS, wide: ["high", "line"], near: "side" };
/** What the host has chosen; the keys and the panel write it, the scene reads it and says which shot is on. Race and tug. */
const ears = new Set<() => void>();
export const cam = {
  of: RACE,
  hand: null as string | null,
  focus: null as string | null,
  /** on the screen now */
  shot: "high",
  /** whom ← and → start from when nobody is followed; "" = the first */
  who: "",
  /** in the order of the race, or along the rope from left to right; from the scene */
  order: [] as string[],
  version: 0,
  /** a scene with a camera runs */
  on3D: false,
  on(f: () => void) { ears.add(f); return () => void ears.delete(f); },
  set(hand: string | null, focus: string | null) { this.hand = hand; this.focus = focus; this.tell(); },
  auto() { this.set(null, null); },
  /** the next one (+1 = behind, to the right) */
  step(by: 1 | -1) {
    if (!this.order.length) return;
    const at = this.order.indexOf(this.focus ?? this.who), i = at < 0 ? (by > 0 ? Math.min(1, this.order.length - 1) : 0) : Math.max(0, Math.min(this.order.length - 1, at + by));
    this.set(this.hand ?? (this.of.wide.includes(this.shot) ? this.of.near : this.shot), this.order[i]!);
  },
  seen(shot: string) { if (shot !== this.shot) (this.shot = shot), this.tell(); },
  live(on: boolean, of = RACE) { this.on3D = on; this.of = of; this.who = ""; this.tell(); },
  tell() { this.version++; ears.forEach((f) => f()); },
};
