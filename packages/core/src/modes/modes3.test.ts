/** Rules of tug and race: one check per WHEN line of docs/spec/modes.md, played through the real reducers. */
import { describe, expect, it } from "vitest";
import type { HostCmd, HostView, PlayerView, RaceHostView, RacePlayerView, TugHostView } from "../protocol.js";
import { parseQuiz } from "../quiz/schema.js";
import { modes } from "./index.js";
import type { Mode, Out, RoomEvent } from "./types.js";

const SECRET = /"(correct|accept|regions|avg)"\s*:/;
class Game {
  m: Mode<any>;
  s: any;
  now = 1000;
  out: Out[] = [];
  constructor(mode: string, players: number, questions: number, settings = {}) {
    const r = parseQuiz({ harre: 1, title: "T", questions: Array.from({ length: questions }, () => ({ type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }] })) });
    if (!r.ok) throw new Error("quiz");
    this.m = modes[mode]!;
    this.s = this.m.init({ code: "123456", quiz: r.quiz, settings: { introMs: 0, closedMs: 0, ...settings }, now: 0 });
    for (let i = 1; i <= players; i++) this.join(i);
  }
  join(i: number) {
    this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
  }
  ev(e: RoomEvent) {
    const r = this.m.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    // no leak: nothing sent or shown before the reveal carries correctness, and the mode's own state stands still
    if (["lobby", "intro", "open", "closed"].includes(this.s.phase)) {
      expect(JSON.stringify([this.host_(), this.s.players.slice(0, 3).map((p: any) => this.m.playerView(this.s, p.id)), r.out])).not.toMatch(SECRET);
    }
    return r;
  }
  host(cmd: HostCmd) {
    return this.ev({ e: "host", cmd });
  }
  host_<T = HostView>(): T {
    return this.m.hostView(this.s) as T;
  }
  me<T = PlayerView>(i: number): T {
    return this.m.playerView(this.s, `p${i}`) as T;
  }
  until(phase: string) {
    for (let i = 0; i < 9 && this.s.phase !== phase; i++) this.host({ t: "next" });
    expect(this.s.phase).toBe(phase);
  }
  open() {
    if (this.s.phase === "lobby") this.host({ t: "start" });
    if (this.s.phase === "board") this.host({ t: "next" });
    this.until("open");
    this.now = this.s.openAt;
  }
  /** answers: player → [right?, elapsed]; ends on the board */
  ask(a: Record<number, [boolean, number]>, upTo = "board") {
    this.open();
    const at = this.now;
    for (const [i, [ok, ms]] of Object.entries(a).sort((x, y) => x[1][1] - y[1][1])) {
      this.now = at + ms;
      this.ev({ e: "answer", playerId: `p${i}`, qid: this.s.quiz.questions[this.s.qi].qid, value: ok ? "a" : "b", elapsed: ms });
    }
    if (this.s.phase === "open") this.host({ t: "endQuestion" });
    if (upTo !== "closed") this.until(upTo);
  }
  finish() {
    for (let i = 0; i < 400 && this.s.phase !== "ended"; i++) {
      if (this.s.phase === "open") this.host({ t: "endQuestion" });
      this.host({ t: "next" });
    }
    expect(this.s.phase).toBe("ended");
  }
}

describe("tug", () => {
  const game = (n = 4, q = 10) => {
    const g = new Game("tug", n, q);
    g.s.teamOf = Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i + 1}`, i % 2]));
    return g;
  };
  const v = (g: Game) => g.host_<TugHostView>();
  it("two balanced teams, whatever the host asks; reshuffle in the lobby", () => {
    const g = new Game("tug", 7, 2);
    g.host({ t: "teamSettings", settings: { count: 5 } });
    expect(v(g).teams.map((t) => t.members.length).sort()).toEqual([3, 4]);
    const before = JSON.stringify(g.s.teamOf);
    for (let i = 0; i < 5 && JSON.stringify(g.s.teamOf) === before; i++) g.host({ t: "reshuffle" });
    expect(JSON.stringify(g.s.teamOf)).not.toBe(before);
    expect(g.me<any>(1)).toMatchObject({ mode: "tug", pos: 0, you: null });
  });
  it("moves by 40 × (avgA − avgB) / 1000 toward the stronger team, only after the reveal", () => {
    const g = game();
    g.ask({ 1: [true, 0], 2: [true, 0], 3: [false, 0] }, "closed"); // left 1000 + 0, right 1000 + miss
    g.until("board");
    expect(v(g).pos).toBe(0);
    g.ask({ 1: [true, 0], 3: [true, 0], 2: [false, 0] }, "closed"); // left avg 1000, right 0
    expect(v(g).pos).toBe(0); // closed: the rope must not tell who is right
    g.until("board");
    expect(v(g)).toMatchObject({ pos: -40, move: -40, winner: null });
  });
  it("|p| ≥ 100 wins at once: podium right after that board; double points are clamped to 40", () => {
    const g = game(2);
    for (let i = 0; i < 2; i++) g.ask({ 2: [true, 0] });
    expect(v(g).pos).toBe(80);
    g.ask({ 2: [true, 0] });
    expect(v(g)).toMatchObject({ pos: 100, winner: 1, phase: "board" });
    g.host({ t: "next" });
    expect(g.s.phase).toBe("podium");
    expect(g.s.qi).toBe(2);
  });
  it("after the last question the side it leans to wins; 0 is a draw", () => {
    const g = game(2, 1);
    g.ask({ 1: [true, 0] });
    g.host({ t: "next" });
    expect(v(g)).toMatchObject({ phase: "podium", winner: 0, pos: -40 });
    const d = game(2, 1);
    d.ask({});
    d.host({ t: "next" });
    expect(v(d).winner).toBe("draw");
  });
  it("a skip after the question closed still moves the rope, and a decided game stops there", () => {
    const g = game(2, 5);
    g.s.pos = 90;
    g.ask({ 2: [true, 0] }, "closed");
    g.host({ t: "skip" });
    expect(v(g)).toMatchObject({ phase: "podium", winner: 1 });
  });
  it("one device per team works", () => {
    const g = new Game("tug", 0, 1, { device: "team" });
    g.join(1);
    g.join(2);
    g.ev({ e: "team", playerId: "p1", team: 0 });
    g.ev({ e: "team", playerId: "p2", team: 1 });
    g.ask({ 1: [true, 0], 2: [false, 0] });
    expect(v(g).pos).toBe(-40);
  });
});

describe("race", () => {
  const v = (g: Game) => g.host_<RaceHostView>();
  it("a right answer adds step × (0.7 + 0.3 × speed); wrong or missed adds 0; streaks add nothing", () => {
    const g = new Game("race", 3, 8); // step = 100 / 6
    const step = 100 / 6;
    g.ask({ 1: [true, 0], 2: [true, 20000], 3: [false, 0] }, "closed");
    expect(v(g).runners.every((r) => r.pos === 0)).toBe(true);
    expect(g.me<RacePlayerView>(1).pos).toBe(0);
    g.until("board");
    const pos = () => Object.fromEntries(v(g).runners.map((r) => [r.id, r.pos]));
    expect(pos()).toEqual({ p1: Math.round(step * 10) / 10, p2: Math.round(step * 0.85 * 10) / 10, p3: 0 });
    for (let i = 0; i < 3; i++) g.ask({ 1: [true, 0] });
    expect(pos().p1).toBe(Math.round(step * 4 * 10) / 10); // 4 in a row: no bonus
    expect(pos().p2).toBe(Math.round(step * 0.85 * 10) / 10); // never backwards
    expect(g.me<RacePlayerView>(1)).toMatchObject({ place: 1, you: { rank: 1 } });
  });
  it("short quiz: the step is a third of the way at most", () => {
    const g = new Game("race", 1, 2);
    g.ask({ 1: [true, 0] });
    expect(v(g).runners[0]!.pos).toBe(33.3);
  });
  it("ends when 3 have finished and the question is over; order by question, overshoot, total time", () => {
    const g = new Game("race", 5, 8);
    g.s.runs = { p1: { pos: 99, from: 0, done: null, time: 50 }, p2: { pos: 95, from: 0, done: null, time: 1 }, p3: { pos: 86, from: 0, done: null, time: 9 }, p4: { pos: 86, from: 0, done: null, time: 3 }, p5: { pos: 90, from: 0, done: null, time: 0 } };
    g.ask({ 2: [true, 0], 1: [false, 0] });
    expect(v(g).runners[0]).toMatchObject({ id: "p2", done: true, pos: 100 });
    g.ask({ 1: [true, 1000], 3: [false, 1000], 4: [false, 1000] });
    expect(g.s.finish).toBe(false);
    g.ask({ 3: [true, 6000], 4: [true, 6000], 5: [false, 0] });
    g.host({ t: "next" });
    expect(g.s.phase).toBe("podium"); // four are home after question 3 of 8
    expect(v(g).podium!.map((r) => r.id)).toEqual(["p2", "p1", "p4"]); // p3 and p4 tie on distance, p4 was quicker overall
    g.host({ t: "told" });
    expect(g.me(3).you!.rank).toBe(4);
  });
  it("shows 12 leaders and the rest as a pack", () => {
    const g = new Game("race", 45, 4);
    g.ask(Object.fromEntries(Array.from({ length: 20 }, (_, i) => [i + 1, [true, i * 100] as [boolean, number]])));
    expect(v(g).runners).toHaveLength(12);
    expect(v(g).crowd.n).toBe(33);
    expect(g.me<RacePlayerView>(20).place).toBe(20);
  });
});
