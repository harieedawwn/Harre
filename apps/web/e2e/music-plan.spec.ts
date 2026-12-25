/** The composed order of the countdown tracks. Pure: no browser. */
import { existsSync } from "node:fs";
import { test, expect } from "@playwright/test";
import { TIMES as OFFER } from "../../../packages/core/src/quiz/times.ts";
import { BEDS, TIMES, TRACKS, trackFor } from "../src/sound/music/plan.ts";

const SEEDS = Array.from({ length: 60 }, (_, i) => i * 7919 + 482951 * 31);

test("every length on offer has a track of its own, and a file", () => {
  expect([...TIMES].sort((a, b) => a - b)).toEqual([...OFFER]);
  expect([...new Set(TRACKS.map((t) => t.secs))].sort((a, b) => a - b)).toEqual([...OFFER]);
  for (const id of [...TRACKS, ...Object.values(BEDS)].map((t) => t.id)) expect(existsSync(new URL(`../public/music/${id}.mp3`, import.meta.url)), id).toBe(true);
  for (const t of TRACKS) expect(t.secs - t.hit, t.id).toBeLessThanOrEqual(1.5);
  expect(trackFor(1, 0, 10, 45)).toBeNull();
});

test("never the same track twice in a row, all of a length are heard, the last question comes home", () => {
  const bad: string[] = [];
  for (const secs of OFFER) for (const seed of SEEDS) for (let count = 1; count <= 40; count++) {
    const own = TRACKS.filter((t) => t.secs === secs).length;
    const all = Array.from({ length: count }, (_, i) => trackFor(seed, i, count, secs)!);
    if (all.some((t) => t.secs !== secs)) bad.push(`${secs} s, seed ${seed}: another length`);
    if (own > 1) all.forEach((t, i) => { if (i && t === all[i - 1]) bad.push(`${secs} s, seed ${seed}: ${i} of ${count} repeats`); });
    if (count >= 9 && new Set(all).size !== own) bad.push(`${secs} s, seed ${seed}: ${count} questions use ${new Set(all).size} of ${own}`);
    if (all[count - 1] !== trackFor(seed, 0, 1, secs)) bad.push(`${secs} s, seed ${seed}: ${count} does not come home`);
  }
  expect(bad).toEqual([]);
});
