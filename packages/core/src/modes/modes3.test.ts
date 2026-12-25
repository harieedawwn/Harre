/** Rules of race: one check per WHEN line of docs/spec/modes.md, played through the real reducers. */
import { describe, expect, it } from "vitest";
import type { HostCmd, HostView, PlayerView, RaceHostView, RacePlayerView } from "../protocol.js";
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

describe("race", () => {
  it("twelve lanes while it runs, everybody once it is over (the ranking beside the prints)", () => {
    const g = new Game("race", 45, 1);
    expect(v(g).runners).toHaveLength(12);
    g.until("podium");
    expect(v(g).runners).toHaveLength(45);
  });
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
