import { describe, expect, it } from "vitest";
import sample from "../../quiz/samples/sample-vi.json" with { type: "json" };
import { parseQuiz } from "../../quiz/schema.js";
import type { HostCmd, ServerMsg } from "../../protocol.js";
import type { Out, RoomEvent } from "../types.js";
import { team, type TeamState } from "./reducer.js";

const quiz = (() => {
  const r = parseQuiz(sample);
  if (!r.ok) throw new Error("sample");
  return r.quiz;
})();

class Room {
  s: TeamState;
  now = 1_000_000;
  out: Out[] = [];
  constructor(settings = {}) {
    this.s = team.init({ code: "123456", quiz, settings, now: this.now });
  }
  ev(e: RoomEvent, dt = 0) {
    this.now += dt;
    const r = team.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    return r;
  }
  host(cmd: HostCmd, dt = 0) {
    return this.ev({ e: "host", cmd }, dt);
  }
  join(name: string) {
    const id = `p${this.s.players.length + 1}`;
    this.ev({ e: "join", name, newId: id, newToken: `tok-${id}` });
    return id;
  }
  pick(id: string, t: number) {
    this.ev({ e: "team", playerId: id, team: t });
  }
  msgs(): ServerMsg[] {
    return this.out.flatMap((o) => ("msg" in o ? [o.msg] : []));
  }
  /** start, skip the info question, open q2 (choice, correct "a") */
  openQ2() {
    this.host({ t: "start" });
    this.host({ t: "next" });
    this.host({ t: "next" });
    this.now = this.s.openAt;
  }
  ans(id: string, v: string, elapsed = 0) {
    this.ev({ e: "answer", playerId: id, qid: "q2", value: v, elapsed });
  }
}

describe("team mode", () => {
  it("joins are balanced and the host can reshuffle in the lobby", () => {
    const r = new Room({ count: 3 });
    for (let i = 0; i < 10; i++) r.join(`P${i}`);
    const sizes = () => team.hostView(r.s).teams.map((t) => t.members.length);
    expect(Math.max(...sizes()) - Math.min(...sizes())).toBeLessThanOrEqual(1);
    const before = JSON.stringify(r.s.teamOf);
    r.host({ t: "reshuffle" });
    expect(JSON.stringify(r.s.teamOf)).not.toBe(before);
    expect(Math.max(...sizes()) - Math.min(...sizes())).toBeLessThanOrEqual(1);
    r.host({ t: "teamSettings", settings: { count: 2 } });
    expect(team.hostView(r.s).teams).toHaveLength(2);
    expect(sizes()).toEqual([5, 5]);
  });

  it("team score = average of members present at open; a miss counts 0", () => {
    const r = new Room({ count: 2 });
    const ids = ["A", "B", "C", "D"].map((n) => r.join(n));
    // fixed teams: p1,p2 → 0 ; p3,p4 → 1
    r.s.teamOf = { p1: 0, p2: 0, p3: 1, p4: 1 };
    r.openQ2();
    expect(r.s.present).toEqual(ids);
    r.ans("p1", "a", 0); // 1000
    r.ans("p3", "a", 0);
    r.ans("p4", "a", 0);
    r.ans("p2", "b", 0); // wrong = 0
    expect(r.s.phase).toBe("closed");
    expect(r.s.teamDelta).toEqual([500, 1000]);
    expect(r.s.teamScore).toEqual([500, 1000]);
    expect(team.hostView(r.s).teams.map((t) => t.score)).toEqual([0, 0]); // not told before the reveal
    r.s = team.reduce(r.s, { e: "host", cmd: { t: "next" } }, r.s.phaseAt).state;
    expect(team.hostView(r.s).teams.map((t) => t.rank)).toEqual([2, 1]);
  });

  it("a late joiner is not counted for the open question", () => {
    const r = new Room({ count: 2 });
    r.join("A");
    r.join("B");
    r.s.teamOf = { p1: 0, p2: 1 };
    r.openQ2();
    r.join("Late"); // joins mid-question: fromQi = next
    r.ans("p1", "a");
    r.ans("p2", "a");
    expect(r.s.phase).toBe("closed");
    expect(r.s.teamDelta).toEqual([1000, 1000]);
  });

  it("per-team device: one phone per team, second refused unless allowed", () => {
    const r = new Room({ count: 2, device: "team" });
    const a = r.join("A");
    const b = r.join("B");
    const c = r.join("C");
    expect(team.playerView(r.s, a)?.team).toBeNull();
    r.pick(a, 0);
    r.pick(b, 0);
    expect(r.msgs()).toContainEqual({ t: "error", code: "teamTaken" });
    expect(r.s.teamOf[b]).toBeUndefined();
    expect(team.playerView(r.s, b)?.taken).toEqual([0]);
    r.pick(b, 1);
    expect(r.s.teamOf[b]).toBe(1);
    // an unseated phone cannot answer
    r.host({ t: "start" });
    r.host({ t: "next" });
    r.host({ t: "next" });
    r.now = r.s.openAt;
    r.ans(c, "a");
    expect(r.msgs()).toContainEqual({ t: "rejected", qid: "q2", reason: "invalid" });

    const r2 = new Room({ count: 2, device: "team", allowSecond: true });
    const x = r2.join("X");
    const y = r2.join("Y");
    r2.pick(x, 1);
    r2.pick(y, 1);
    expect(r2.s.teamOf[y]).toBe(1);
  });

  it("no correctness in any team view or message before reveal", () => {
    const r = new Room({ count: 2 });
    r.join("A");
    r.join("B");
    const check = () => {
      const blob = JSON.stringify([r.msgs(), team.hostView(r.s), team.playerView(r.s, "p1")]);
      if (["lobby", "intro", "open", "closed"].includes(r.s.phase)) expect(blob).not.toMatch(/"correct"|"accept"/);
    };
    r.host({ t: "start" });
    check();
    r.host({ t: "next" });
    check();
    r.host({ t: "next" });
    r.now = r.s.openAt;
    check();
    r.ans("p1", "a");
    check();
    r.ans("p2", "b");
    check();
    expect(r.s.phase).toBe("closed");
  });

  it("phone rank shown after the board is the team rank", () => {
    const r = new Room({ count: 2 });
    r.join("A");
    r.join("B");
    r.s.teamOf = { p1: 0, p2: 1 };
    r.openQ2();
    r.ans("p1", "b");
    r.ans("p2", "a");
    r.host({ t: "next" }); // reveal
    r.host({ t: "next" }); // explain
    r.host({ t: "next" }); // board
    expect(r.s.phase).toBe("board");
    expect(team.playerView(r.s, "p2")?.you?.rank).toBe(1);
    expect(team.playerView(r.s, "p1")?.you?.rank).toBe(2);
  });
});
