/** The composed order and the cuts of the countdown tracks. Pure: no browser. */
import { test, expect } from "@playwright/test";
import { CROSS, familyFor, MIN_SECS, musicFor, piecesFor, type Family } from "../src/sound/music/plan.ts";

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 482951 * 31);

test("never the same theme twice in a row, and the last question comes home", () => {
  const bad: string[] = [];
  for (const seed of SEEDS) for (let count = 1; count <= 60; count++) {
    const all = Array.from({ length: count }, (_, i) => familyFor(seed, i, count));
    all.forEach((f, i) => { if (i && f === all[i - 1]) bad.push(`seed ${seed}: ${i} of ${count} repeats`); });
    if (all[count - 1] !== familyFor(seed, 0, 99)) bad.push(`seed ${seed}: ${count} does not come home`);
  }
  expect(bad).toEqual([]);
});

test("the pieces close on the last instant for 8 to 240 s, without a gap", () => {
  for (const family of ["A", "B", "C", "D"] as Family[]) for (let secs = MIN_SECS; secs <= 240; secs++) {
    const p = piecesFor(family, secs), last = p[p.length - 1]!, at = `${family} ${secs} s`;
    expect(last.to, at).toBeNull();
    expect(last.at - last.from + last.track.hit, at).toBeCloseTo(secs, 6);
    expect(p[0]!.at, at).toBeLessThanOrEqual(2.8);
    for (const [i, x] of p.entries()) {
      expect(x.from, at).toBeGreaterThanOrEqual(0);
      if (x.to === null) continue;
      expect(x.to, `${at}: no closing hit in the middle`).toBeLessThan(x.track.hit);
      expect(x.at + x.to - x.from - p[i + 1]!.at, at).toBeCloseTo(CROSS, 6);
    }
  }
  expect(musicFor(1, 0, 10, 5)).toEqual([]);
});
