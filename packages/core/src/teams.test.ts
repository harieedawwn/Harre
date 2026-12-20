import { describe, expect, it } from "vitest";
import { assignTeams, rankScores, rebalance, teamAverage, teamSizes } from "./teams.js";

describe("teams", () => {
  it("balanced over 1000 seeds: sizes differ by at most 1, everyone placed", () => {
    for (let seed = 0; seed < 1000; seed++) {
      const n = 1 + (seed % 60);
      const count = 2 + (seed % 5);
      const ids = Array.from({ length: n }, (_, i) => `p${i}`);
      const a = assignTeams(ids, count, seed);
      expect(Object.keys(a)).toHaveLength(n);
      const sizes = teamSizes(a, ids, count);
      expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
      expect(sizes.reduce((x, y) => x + y, 0)).toBe(n);
    }
  });
  it("is seeded: same seed same deal, another seed another deal", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `p${i}`);
    expect(assignTeams(ids, 4, 7)).toEqual(assignTeams(ids, 4, 7));
    expect(assignTeams(ids, 4, 7)).not.toEqual(assignTeams(ids, 4, 8));
  });
  it("rebalance fixes a lopsided room", () => {
    const ids = ["a", "b", "c", "d", "e", "f", "g"];
    const t: Record<string, number> = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 1, g: 2 };
    rebalance(t, ids, 3);
    const s = teamSizes(t, ids, 3);
    expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
  });
  it("team average table: size does not decide the winner", () => {
    expect(teamAverage([])).toBe(0);
    expect(teamAverage([1000])).toBe(1000);
    expect(teamAverage([1000, 0])).toBe(500); // a miss counts 0
    expect(teamAverage([900, 800, 0, 0])).toBe(425);
    expect(teamAverage([1000, 1000, 1000, 1000, 1000])).toBe(teamAverage([1000]));
    expect(teamAverage([999, 998])).toBe(999); // rounds
  });
  it("competition ranking of team scores", () => {
    expect(rankScores([500, 900, 500, 100])).toEqual([2, 1, 2, 4]);
  });
});
