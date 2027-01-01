/**
 * When a helper steps in for one of the three, and when it goes again (docs/spec/tea.md "Helpers"). Pure; `t` is match time in ms.
 * Somebody who leaves again and again, sits idle or answers wrong on purpose must gain nothing and cost the team little: each time the helper comes sooner,
 * and after the first time it goes only when something has really been done. Measured in tea.sim.test.ts.
 */
import { SEATS, TANK_FULL, tanksOf, TRAY, BAGS, sameDrink } from "./rules.js";
import { guests, HELP_AFTER_MS, nudge, type Hand, type Shop } from "./shop.js";

/** with a line, but nothing done although there is something to do: the first time, the second, from then on */
export const IDLE_MS = [15_000, 6000, 3000] as const;
/** nothing but wrong answers for this long */
const WRONG_MS = 10_000;
/** the line has to hold this long before the helper goes */
export const BACK_MS = 2000;
/** after each thing the player gets done the helper waits this long */
const YIELD_MS = 7000;

export interface Watch {
  /** the line is there since; null = nobody is there */
  on: number | null;
  /** the last thing done, or the last moment with nothing to do */
  since: number;
  /** when the helper begins; null = there is none */
  start: number | null;
  begun: boolean;
  /** it came because nobody was there */
  gone: boolean;
  /** how often one has begun for somebody who was there, and what the player has done since the last time */
  n: number;
  did: number;
  /** the last answer was wrong: now only a right one shows that somebody is at work */
  bad: boolean;
}
export const newWatch = (on: boolean): Watch => ({ on: on ? 0 : null, since: 0, start: null, begun: false, gone: false, n: 0, did: 0, bad: false });

/** a helper for a lost line goes at the first thing the player does; one for somebody who did nothing too, but the second time only after two right answers (or drinks sold), and so on */
const enough = (w: Watch) => w.did >= (w.gone ? 1 : Math.min(Math.max(1, w.n), 5));
const patience = (w: Watch) => Math.min(w.bad ? WRONG_MS : Infinity, IDLE_MS[Math.min(w.n, IDLE_MS.length - 1)]!);
/** is there anything to do at this station? */
function work(s: Shop, i: number): boolean {
  const n = (at: string) => s.cups.filter((c) => c.at === at).length;
  if (i === 0) return s.tanks.some((x) => x < TANK_FULL);
  if (i === 1) return n("tray") > 0 || (n("tray") < TRAY && guests(s).some((g) => g.made === null && tanksOf(g).every((k) => s.tanks[k]! >= 1)));
  return (n("mach") > 0 && n("bag") < BAGS) || (n("belt") > 0 && !n("mach")) || s.cups.some((c) => c.at === "bag" && s.seats.slice(0, SEATS).some((g) => g && sameDrink(g, c)));
}
function come(s: Shop, i: number, w: Watch, at: number, gone = false) {
  w.gone = gone;
  w.start = at;
  w.begun = false;
  s.hands[i] = { at, job: null };
}
function go(s: Shop, i: number, w: Watch, t: number) {
  const job = s.hands[i]?.job;
  // a cup the helper was pouring is not begun any more; one the player has begun stays
  if (job?.k === "brew" && s.brew === job.drink.tea) s.brew = null;
  s.hands[i] = null;
  w.start = null;
  w.begun = false;
  w.since = t;
  nudge(s, t);
}

/** The line, and the clock. Returns whether a helper has come or gone. */
export function look(s: Shop, i: number, w: Watch, online: boolean, t: number, wait = HELP_AFTER_MS): boolean {
  const had = !!s.hands[i];
  if (online !== (w.on !== null)) w.on = online ? t : null;
  if (!work(s, i)) w.since = t;
  if (w.start !== null && !w.begun && t >= w.start) (w.begun = true), (w.n += w.gone ? 0 : 1), (w.did = 0);
  const idle = t - w.since >= patience(w);
  if (w.start === null) {
    if (!online) come(s, i, w, t + wait, true);
    else if (idle) come(s, i, w, t);
  } else if (!w.begun) {
    if (idle && w.start > t) come(s, i, w, t); // off and on again, and nothing done meanwhile
    else if (online && !idle) go(s, i, w, w.since);
  } else if (online && enough(w) && t - w.on! >= BACK_MS) go(s, i, w, t);
  return had !== !!s.hands[i];
}
/** The player has done something. `got` = a right answer or a drink sold, `wrong` = a wrong answer; neither = something by hand */
export function acted(helper: Hand | null, w: Watch, t: number, got: boolean, wrong = false) {
  if (got || wrong) w.bad = wrong;
  // the hose in another tank, a first drop: enough for somebody who has not needed help yet
  if (got || (!w.bad && !w.n)) w.since = t;
  if (got || (!w.bad && w.n <= 1)) w.did++;
  // two at one station are not quicker than one: the helper lets them work
  if (got && helper && helper.at !== null) helper.at = Math.max(helper.at, t + YIELD_MS);
}
/** when to look again although nothing happens */
export function nextLook(s: Shop, i: number, w: Watch): number {
  if (w.on === null) return Infinity;
  if (w.start === null) return work(s, i) ? w.since + patience(w) : Infinity;
  return w.begun && enough(w) ? w.on + BACK_MS : Infinity;
}
