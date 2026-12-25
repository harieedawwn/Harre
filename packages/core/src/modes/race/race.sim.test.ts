/** The numbers of pace.ts, proven by racing: lengths, who beats whom, and that the closed form is the same as running step by step. */
import { describe, expect, it } from "vitest";
import { seededRng } from "../../teams.js";
import { answered, BASE, crossing, isCold, LENGTHS, P_START, runAt, setOff, TOP, type Pace, type RaceLength } from "./pace.js";

const CHARS = 60;
interface Pupil { right: number; from: number; to: number }
const AVERAGE: Pupil = { right: 0.75, from: 5, to: 8 };
/** one pupil alone over `m` metres */
function race(who: Pupil, m: number, rnd: () => number) {
  let k = setOff(0, CHARS), n = 0;
  for (let t = 0; ; ) {
    const wait = 1000 * (who.from + rnd() * (who.to - who.from));
    const end = crossing(k, m);
    if (end <= t + wait) return { t: end / 1000, right: n };
    t += wait;
    const ok = rnd() < who.right;
    k = answered(k, t, ok, wait, CHARS, CHARS);
    if (ok) n++;
  }
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
const wins = (a: Pupil, b: Pupil, len: RaceLength, n = 1000) => {
  const rnd = seededRng(7);
  let w = 0;
  for (let i = 0; i < n; i++) if (race(a, LENGTHS[len].m, rnd).t < race(b, LENGTHS[len].m, rnd).t) w++;
  return w / n;
};

describe("race: the numbers", () => {
  it.each(Object.keys(LENGTHS) as RaceLength[])("%s: time and right answers of an average pupil are what the lobby says", (len) => {
    const rnd = seededRng(3), all = Array.from({ length: 2000 }, () => race(AVERAGE, LENGTHS[len].m, rnd)), t = mean(all.map((x) => x.t)), n = mean(all.map((x) => x.right));
    expect(Math.abs(t / LENGTHS[len].s - 1)).toBeLessThan(0.2);
    expect(Math.abs(n / LENGTHS[len].right - 1)).toBeLessThan(0.2);
  });
  it("90 % right beats 60 % in at least 95 % of the races, quick beats slow, always wrong comes last", () => {
    const at = (right: number): Pupil => ({ ...AVERAGE, right });
    for (const len of ["mid", "long"] as const) {
      const w = wins(at(0.9), at(0.6), len);
      expect(w).toBeGreaterThanOrEqual(0.95);
    }
    expect(wins({ right: 0.75, from: 3, to: 5 }, { right: 0.75, from: 9, to: 12 }, "mid")).toBeGreaterThan(0.9);
    for (const right of [0.25, 0.5, 0.75]) expect(wins(at(right), at(0), "mid", 300)).toBeGreaterThan(0.99);
  });
});

const near = (a: number, b: number, d: number) => expect(Math.abs(a - b)).toBeLessThan(d);
describe("race: the closed form", () => {
  it("equals running in small steps within 1 cm, with every kind of answer in between", () => {
    const rnd = seededRng(11);
    let low = 9, high = 0;
    for (let g = 0; g < 40; g++) {
      let k = setOff(0, 40), x = 0, t = 0;
      for (let q = 0; q < 12; q++) {
        const wait = Math.round(400 + rnd() ** 2 * 20_000), h = 2;
        for (let i = 0; i < wait; i += h) {
          const d = Math.min(h, wait - i), v = runAt(k, t + i + d / 2).v;
          low = Math.min(low, v), high = Math.max(high, v);
          x += (v * d) / 1000;
        }
        t += wait;
        near(runAt(k, t).x, x, 0.01);
        k = answered(k, t, rnd() < 0.6, wait, 40, 40);
        near(runAt(k, t).x, x, 0.01);
      }
    }
    expect(low).toBeGreaterThan(0.05);
    expect(high).toBeLessThan(TOP + 1e-9);
  });
  it("finds the moment of the crossing", () => {
    let k = setOff(5000, 0);
    for (const m of [0.5, 20, 300]) near(runAt(k, crossing(k, m)).x, m, 0.01);
    k = answered(k, 9000, false, 4000, 0, 0);
    near(runAt(k, crossing(k, 80)).x, 80, 0.01);
  });
});

describe("race: the rules", () => {
  const at = (k: Pace, s: number) => runAt(k, k.at + s * 1000);
  it("a right answer: +0.25 when quick (reading time does not count), falling to +0.1 at 15 s", () => {
    const k = setOff(0, 0);
    const gain = (ms: number, chars: number) => { const r = { ...k, idle: 1e9 }; return answered(r, ms, true, ms, chars, 0).p - P_START; };
    near(gain(3000, 0), 0.25, 1e-9);
    near(gain(5000 + 100 * 30, 100), 0.25, 1e-9);
    near(gain(10_000, 0), 0.175, 1e-9);
    near(gain(30_000, 0), 0.1, 1e-9);
  });
  it("a wrong one: 0.45 of the power, and a stumble of 0.8 s that never stops anybody", () => {
    const k = answered({ ...setOff(0, 0), p: 0.8, v: 4 }, 2000, false, 2000, 0, 0);
    near(k.p, 0.36, 1e-9);
    expect(at(k, 0.4).v).toBeLessThan(BASE);
    expect(at(k, 0.4).v).toBeGreaterThan(0.4 * BASE);
    expect(at(k, 1.6).v).toBeGreaterThan(2.7);
  });
  it("waiting: nothing for 6 s and the reading time, then half the power every 5 s; idle never stands still", () => {
    const k = setOff(0, 100);
    near(at(k, 9).p, P_START, 1e-9);
    near(at(k, 14).p, P_START / 2, 1e-9);
    near(at(k, 600).v, BASE, 0.001);
  });
  it("cold: the next right answer counts half, the one after it fully again", () => {
    const k = setOff(0, 0);
    expect([isCold(k, 5999), isCold(k, 6000)]).toEqual([false, true]);
    const p = runAt(k, 11_000).p, a = answered(k, 11_000, true, 4000, 0, 0);
    near(a.p, p + 0.125, 1e-9);
    const b = answered(a, 14_000, true, 3000, 0, 0);
    near(b.p, a.p + 0.25, 1e-9);
    // a wrong one does not warm anybody up
    expect(isCold(answered(k, 11_000, false, 4000, 0, 0), 12_000)).toBe(true);
  });
});
