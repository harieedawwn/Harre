/**
 * How fast somebody runs (docs/spec/modes.md "race"), and nothing else. No imports: the room, the projector and the phones
 * compute the same place from the same six numbers, so nobody has to send positions.
 *
 * Speed follows the power p (0 … 1): BASE + (TOP − BASE) × p. Between two answers p stands still and then sinks. A change of speed
 * takes a moment (EASE), a stumble is a dip in it. All of that has a closed integral: `runAt` needs no steps.
 */
/** metres a second */
export const TOP = 4.8, BASE = 0.35 * TOP;
export const P_START = 0.35;
/** what a right answer adds: QUICK up to QUICK_S after the question was shown (and read), SLOW from SLOW_S on */
const QUICK = 0.25, SLOW = 0.1, QUICK_S = 5, SLOW_S = 15;
/** what a wrong one leaves */
const LEFT = 0.45;
export const STUMBLE_S = 0.8;
/** without an answer for so long (and the time to read) p sinks, half of it every HALF_S */
const PATIENCE_S = 6, HALF_S = 5;
/** the right answer after such a wait */
const COLD = 0.5;
const READ_MS = 30;
/** seconds until most of a change of speed has happened */
const EASE = 0.35;
/** the slowest moment of a stumble */
const DIP = 0.5 * BASE;

/** Metres to run, and the right answers an average pupil needs for them: measured by race.sim.test.ts, which fails when they are off. */
export const LENGTHS = { short: { m: 97, right: 3, s: 30 }, mid: { m: 325, right: 10, s: 90 }, long: { m: 557, right: 17, s: 150 } } as const;
export type RaceLength = keyof typeof LENGTHS;

/** Somebody's run since their last answer. Times are server ms. */
export interface Pace {
  at: number;
  /** metres and speed at that moment */
  x: number;
  v: number;
  p: number;
  /** from here on p sinks */
  idle: number;
  /** the last answer was wrong */
  trip: boolean;
  /** waited too long and has not made up for it */
  cold: boolean;
}

export const readTime = (chars: number): number => READ_MS * chars;
const speed = (p: number) => BASE + (TOP - BASE) * p;

/** `chars` = letters of the question now on the phone */
export const setOff = (at: number, chars: number): Pace => ({ at, x: 0, v: BASE, p: P_START, idle: at + PATIENCE_S * 1000 + readTime(chars), trip: false, cold: false });

/** Place, speed and power at `now`; before the start and in the past of `at`: as at `at`. */
export function runAt(r: Pace, now: number): { x: number; v: number; p: number } {
  const t = Math.max(0, now - r.at) / 1000, full = Math.max(0, Math.min(t, (r.idle - r.at) / 1000)), sink = t - full;
  const left = 2 ** (-sink / HALF_S), p = r.p * left, goal = speed(r.p), gap = r.v - goal, fade = Math.exp(-t / EASE);
  let x = r.x + BASE * t + (TOP - BASE) * r.p * (full + (HALF_S / Math.LN2) * (1 - left)) + gap * EASE * (1 - fade);
  let v = speed(p) + gap * fade;
  if (r.trip) {
    const u = Math.min(1, t / STUMBLE_S), dip = goal - DIP;
    x -= ((dip * STUMBLE_S) / Math.PI) * (1 - Math.cos(Math.PI * u));
    if (u < 1) v -= dip * Math.sin(Math.PI * u);
  }
  return { x, v, p };
}

export const isCold = (r: Pace, now: number): boolean => r.cold || now >= r.idle;

/** What an answer does. `elapsed` = ms since the phone showed the question; `chars` of this question and of the next one. */
export function answered(r: Pace, now: number, ok: boolean, elapsed: number, chars: number, next: number): Pace {
  const { x, v, p } = runAt(r, now), cold = isCold(r, now);
  const late = Math.max(0, Math.min(1, ((elapsed - readTime(chars)) / 1000 - QUICK_S) / (SLOW_S - QUICK_S)));
  const gain = (QUICK + (SLOW - QUICK) * late) * (cold ? COLD : 1);
  return { at: now, x, v, p: ok ? Math.min(1, p + gain) : p * LEFT, idle: now + PATIENCE_S * 1000 + readTime(next), trip: !ok, cold: cold && !ok };
}

/** When they are `m` metres from the start if nothing else happens: everybody always moves on, so there is exactly one such moment. */
export function crossing(r: Pace, m: number): number {
  if (r.x >= m) return r.at;
  let a = 0, b = 1000;
  while (runAt(r, r.at + b).x < m) (a = b), (b *= 2);
  while (b - a > 0.5) {
    const c = (a + b) / 2;
    if (runAt(r, r.at + c).x < m) a = c;
    else b = c;
  }
  return Math.round(r.at + b);
}

/** Who is where: over the line by time, then by distance. The same for the room, the projector and the phones. */
export function standings<T extends { k: Pace; done: number | null }>(all: readonly T[], now: number): { r: T; x: number; place: number }[] {
  const rows = all.map((r) => ({ r, x: runAt(r.k, r.done === null ? now : Math.min(now, r.done)).x, place: 0 }));
  rows.sort((a, b) => (a.r.done ?? Infinity) - (b.r.done ?? Infinity) || b.x - a.x || 0);
  rows.forEach((r, i) => {
    const q = rows[i - 1];
    r.place = q && q.r.done === r.r.done && (r.r.done !== null || q.x === r.x) ? q.place : i + 1;
  });
  return rows;
}
