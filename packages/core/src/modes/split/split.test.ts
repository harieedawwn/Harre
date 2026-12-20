import { describe, expect, it } from "vitest";
import type { SplitParams } from "../../protocol.js";
import { split, splitPeople, type SplitState } from "./reducer.js";

const players = Array.from({ length: 23 }, (_, i) => ({ id: `p${i}`, name: `HS ${i}` }));
const base: SplitParams = { who: "all", ids: [], n: 1, by: "count", value: 4, manual: [], seed: 1 };

describe("splitPeople", () => {
  it("all phones into N teams, balanced, each person once", () => {
    const r = splitPeople(players, base);
    expect(r.teams).toHaveLength(4);
    const sizes = r.teams.map((t) => t.members.length);
    expect(Math.max(...sizes) - Math.min(...sizes)).toBeLessThanOrEqual(1);
    expect(r.teams.flatMap((t) => t.members).sort()).toEqual(players.map((p) => p.name).sort());
  });
  it("by team size: ceil(n/size) teams", () => {
    expect(splitPeople(players, { ...base, by: "size", value: 5 }).teams).toHaveLength(5);
  });
  it("ticked and random-N subsets", () => {
    const some = splitPeople(players, { ...base, who: "some", ids: ["p1", "p2", "p3", "p4"], value: 2 });
    expect(some.teams.flatMap((t) => t.members).sort()).toEqual(["HS 1", "HS 2", "HS 3", "HS 4"]);
    const rnd = splitPeople(players, { ...base, who: "random", n: 6, value: 2 });
    expect(rnd.teams.flatMap((t) => t.members)).toHaveLength(6);
  });
  it("typed names join the deal, blank lines dropped", () => {
    const r = splitPeople([], { ...base, manual: ["Nguyễn Thị Ánh", "  ", "Trần Văn Bình", "Lê C"], value: 2 });
    expect(r.teams.flatMap((t) => t.members).sort()).toEqual(["Lê C", "Nguyễn Thị Ánh", "Trần Văn Bình"]);
  });
  it("never more teams than people", () => {
    expect(splitPeople(players.slice(0, 1), { ...base, value: 6 }).teams).toHaveLength(1);
  });
});

describe("split reducer", () => {
  it("phones see only their own team after the split", () => {
    let s: SplitState = split.init({ code: "123456", quiz: {} as never, now: 0 });
    const step = (e: Parameters<typeof split.reduce>[1]) => (s = split.reduce(s, e, 1).state);
    for (let i = 0; i < 6; i++) step({ e: "join", name: `Em ${i}`, newId: `p${i}`, newToken: `t${i}` });
    expect(split.playerView(s, "p0")?.team).toBeNull();
    step({ e: "host", cmd: { t: "split", params: { ...base, value: 2 } } });
    expect(s.phase).toBe("done");
    const v = split.playerView(s, "p0")!;
    expect(typeof v.team).toBe("number");
    expect(JSON.stringify(v)).not.toMatch(/Em [1-5]/);
    expect(split.hostView(s).teams).toHaveLength(2);
    step({ e: "host", cmd: { t: "next" } });
    expect(s.phase).toBe("lobby");
  });
});
