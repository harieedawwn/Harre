import { describe, expect, it } from "vitest";
import { clearance } from "../picker/maps.js";
import { assignSeats, BODY, Flock } from "./flock.js";
import { HALL, hallPoint, hallSeats, micPlaces } from "./map.js";

const rng = (s: number) => () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
function deepest(f: Flock) {
  const l = [...f.all.values()];
  let d = 0;
  for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) d = Math.max(d, BODY - Math.hypot(l[i]!.x - l[j]!.x, l[i]!.z - l[j]!.z));
  return d;
}
function crowd(n: number, seed = 5) {
  const f = new Flock(HALL), r = rng(seed);
  for (let i = 0; i < n; i++) f.add(`p${i}`, hallPoint(r() * 255, r() * 255));
  return { f, r };
}

describe("walking in the hall", () => {
  it.each([1, 2, 3, 4, 5, 6])("45 people tapping about for 60 s: overlap under 5 cm, nobody stuck for 2 s, nobody in a wall (seed %i)", (seed) => {
    const { f, r } = crowd(45, seed);
    let worst = 0, longest = 0;
    const still = new Map<string, number>(), at = new Map<string, { x: number; z: number }>();
    for (let t = 0; t < 60 * 30; t++) {
      if (t % 9 === 0) f.send(`p${Math.floor(r() * 45)}`, r() < 0.25 ? { x: -4, z: 2 } : hallPoint(r() * 255, r() * 255)); // often all to one place
      f.step(1 / 30);
      worst = Math.max(worst, deepest(f));
      for (const w of f.all.values()) {
        expect(clearance(HALL, w.x, w.z)).toBeGreaterThan(0.2);
        const p = at.get(w.id) ?? { x: w.x, z: w.z };
        if (!w.walking || !at.has(w.id) || Math.hypot(p.x - w.x, p.z - w.z) > 0.25) (still.set(w.id, 0), at.set(w.id, { x: w.x, z: w.z }));
        else still.set(w.id, (still.get(w.id) ?? 0) + 1 / 30);
        longest = Math.max(longest, still.get(w.id)!);
      }
    }
    expect(worst).toBeLessThan(0.05);
    expect(longest).toBeLessThan(2);
    // when the tapping ends everybody arrives, each on a place of their own
    for (let t = 0; t < 12 * 30; t++) f.step(1 / 30);
    for (const w of f.all.values()) expect(w.walking).toBe(false);
    expect(deepest(f)).toBeLessThan(0.01);
  });

  it("two people who meet head on pass each other", () => {
    const f = new Flock(HALL);
    f.add("a", { x: -3, z: 0.6 });
    f.add("b", { x: 2, z: 0.6 });
    f.send("a", { x: 2, z: 0.6 });
    f.send("b", { x: -3, z: 0.6 });
    let t = 0;
    while (t < 8 && [...f.all.values()].some((w) => w.walking)) f.step(1 / 30), (t += 1 / 30);
    expect(t).toBeLessThan(5);
  });

  it.each([1, 7, 20, 45, 60])("%i people are all seated within 6 s, each on a seat of their own", (n) => {
    const { f } = crowd(n);
    const seats = hallSeats(n);
    expect(seats.length).toBeGreaterThanOrEqual(n);
    const who = assignSeats([...f.all.values()], seats);
    expect(who.size).toBe(n);
    for (const [id, s] of who) f.send(id, s, { exact: true, ghost: true, within: 5 });
    for (let t = 0; t < 5.6 * 30; t++) f.step(1 / 30);
    for (const w of f.all.values()) expect(w.walking).toBe(false);
    expect(deepest(f)).toBeLessThan(0.001);
  });

  it("four at the microphone have room", () => {
    const p = micPlaces(4);
    for (let i = 1; i < 4; i++) expect(Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.z - p[i - 1]!.z)).toBeGreaterThan(BODY);
  });
});
