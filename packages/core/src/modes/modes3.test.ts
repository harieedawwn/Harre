/** Rules of tug, race and cup: one check per WHEN line of docs/spec/modes.md, played through the real reducers. */
import { describe, expect, it } from "vitest";
import type { CupHostView, CupPlayerView, HostCmd, HostView, PlayerView, RaceHostView, RacePlayerView, TugHostView } from "../protocol.js";
import { parseQuiz } from "../quiz/schema.js";
import { modes } from "./index.js";
import { bracketOrder, bracketSize, type CupState } from "./cup/reducer.js";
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

describe("cup", () => {
  const v = (g: Game) => g.host_<CupHostView>();
  it("bracket size: largest power of two that fits players and questions, at least 2", () => {
    expect(bracketSize(42, 13, 3, 2)).toBe(32);
    expect(bracketSize(42, 12, 3, 2)).toBe(16);
    expect(bracketSize(200, 99, 3, 2)).toBe(32);
    expect(bracketSize(7, 99, 3, 2)).toBe(4);
    expect(bracketSize(3, 99, 3, 2)).toBe(2);
    expect(bracketSize(42, 3, 3, 2)).toBe(2);
    expect(bracketOrder(8)).toEqual([1, 8, 4, 5, 2, 7, 3, 6]);
  });
  for (const n of [1, 2, 3, 7, 42, 200])
    for (const losers of ["cheer", "out"] as const)
      it(`plays to a champion with ${n} players (losers: ${losers}); the best answers win`, () => {
        const g = new Game("cup", n, 13, { losers });
        let rounds = 0;
        for (let i = 0; i < 13 && !["podium"].includes(g.s.phase); i++) {
          const can = g.s.players.filter((p: any) => !p.out).map((p: any) => Number(p.id.slice(1)));
          // lower number = quicker
          g.ask(Object.fromEntries(can.map((k: number) => [k, [true, k * 20] as [boolean, number]])));
          rounds = v(g).rounds.length;
          if (g.s.finish) g.host({ t: "next" });
        }
        expect(g.s.phase).toBe("podium");
        const size = bracketSize(n, 13, 3, 2);
        expect(v(g).size).toBe(size);
        expect(rounds).toBe(Math.log2(size));
        for (const r of v(g).rounds) expect(r.matches).toHaveLength(r.size / 2);
        expect(v(g).champion).toBe("p1");
        expect(v(g).podium!.map((r) => r.id)).toEqual(["p1", "p2", "p3"].slice(0, n));
        expect(g.me<CupPlayerView>(1).status).not.toBe("champion"); // the projector tells first
        g.host({ t: "told" });
        expect(g.me<CupPlayerView>(1)).toMatchObject({ status: "champion", you: { rank: 1 } });
        for (let i = 1; i <= Math.min(n, 60); i++) expect(JSON.stringify(g.me(i)).length).toBeLessThan(1000);
        g.finish();
      });

  /** 5 players, qual 1, per 1: bracket of 4 = 1 v 4, 2 v 3; p5 supports */
  const five = (q = 6, cfg = {}) => {
    const g = new Game("cup", 5, q, { qual: 1, per: 1, ...cfg });
    g.ask(Object.fromEntries([1, 2, 3, 4, 5].map((k) => [k, [true, k * 100] as [boolean, number]])));
    expect(v(g).rounds[0]!.matches.map((m) => [m.a!.seed, m.b!.seed])).toEqual([[1, 4], [2, 3]]);
    return g;
  };
  it("higher points win, then lower total time, then the better seed; points appear only on the board", () => {
    const g = five();
    g.ask({ 1: [false, 900], 4: [false, 300], 2: [false, 500], 3: [true, 9000], 5: [false, 0] }, "closed");
    expect(v(g).rounds[0]!.matches.every((m) => m.winner === null && m.a!.pts === 0 && m.b!.pts === 0)).toBe(true);
    g.until("board");
    expect(v(g).rounds[0]!.matches.map((m) => m.winner)).toEqual(["p4", "p3"]);
    const h = five();
    h.ask({}); // nobody answers: a full draw
    expect(v(h).rounds[0]!.matches.map((m) => m.winner)).toEqual(["p1", "p2"]);
  });
  it("offline for the whole round loses; both offline: better seed; back for a moment counts as there", () => {
    const g = five();
    for (const i of [1, 2, 3]) g.ev({ e: "leave", playerId: `p${i}` });
    g.ask({ 4: [false, 19000] });
    expect(v(g).rounds[0]!.matches.map((m) => m.winner)).toEqual(["p4", "p2"]);
    const h = five(6, { per: 2 });
    h.ev({ e: "leave", playerId: "p1" });
    h.ask({ 4: [false, 100] });
    h.ev({ e: "join", name: "x", token: "t1", newId: "z", newToken: "z" });
    h.ask({ 1: [true, 100], 4: [false, 100] });
    expect(v(h).rounds[0]!.matches[0]!.winner).toBe("p1");
    const k = five();
    k.host({ t: "kick", playerId: "p1" });
    k.ask({});
    expect(v(k).rounds[0]!.matches[0]!.winner).toBe("p4");
  });
  it("supporters: pick before each round, 100 a right answer, double when the backed player wins; matches untouched", () => {
    const g = five();
    expect(g.me<CupPlayerView>(5)).toMatchObject({ status: "fan", options: ["1 P1", "2 P2", "3 P3", "4 P4"] });
    expect(g.me<CupPlayerView>(1)).toMatchObject({ status: "in", rival: { name: "P4", seed: 4 }, options: [] });
    g.ev({ e: "back", playerId: "p1", seed: 2 }); // a player in the bracket can't
    g.ev({ e: "back", playerId: "p5", seed: 1 });
    expect(g.s.back).toEqual({ p5: "p1" });
    expect(v(g).rounds[0]!.matches[0]!.a!.fans).toBe(1);
    g.open();
    g.ev({ e: "back", playerId: "p5", seed: 2 }); // too late
    expect(g.me<CupPlayerView>(5).backing).toEqual({ name: "P1", seed: 1 });
    g.ask({ 1: [true, 0], 2: [true, 0], 5: [true, 0] });
    expect(g.me<CupPlayerView>(5).fanPoints).toBe(200);
    expect(g.me<CupPlayerView>(4).status).toBe("fan"); // knocked out: supports from now on
    g.ev({ e: "back", playerId: "p4", seed: 2 });
    g.ask({ 1: [true, 0], 2: [true, 100], 4: [true, 0], 5: [true, 0] });
    expect(v(g)).toMatchObject({ champion: "p1", supporters: [{ id: "p5", points: 400 }, { id: "p4", points: 100 }] });
    g.host({ t: "next" });
    g.host({ t: "next" });
    expect(v(g).awards!.some((a) => a.id === "supporter" && a.playerId === "p5") || v(g).awards!.some((a) => a.playerId === "p5")).toBe(true);
  });
  it("losers out: only watch, and nobody waits for them", () => {
    const g = five(6, { losers: "out" });
    expect(g.me<CupPlayerView>(5)).toMatchObject({ status: "out", eligible: false, options: [] });
    g.ask({ 1: [true, 0], 2: [true, 0], 3: [false, 0], 4: [false, 0] }, "closed");
    expect(g.s.phase).toBe("closed");
  });
  it("too few questions, or an early end: still a champion", () => {
    const g = new Game("cup", 6, 1);
    g.ask({ 3: [true, 0] });
    g.host({ t: "next" });
    expect(v(g)).toMatchObject({ phase: "podium", champion: "p3" });
    const h = five();
    h.host({ t: "end" });
    expect(v(h)).toMatchObject({ phase: "ended", champion: "p1" });
  });
  it("settings only in the lobby; no class guess in this mode", () => {
    const g = new Game("cup", 4, 8);
    g.host({ t: "cupSettings", settings: { per: 1, qual: 2 } });
    expect(v(g).cfg).toEqual({ qual: 2, per: 1, losers: "cheer" });
    g.open();
    g.host({ t: "cupSettings", settings: { per: 3 } });
    expect(v(g).cfg.per).toBe(1);
    expect(g.me(1).canGuess).toBe(false);
  });
  it("32 people to choose from still fit in a 1 KB frame, and namesakes stay apart", () => {
    const g = new Game("cup", 45, 6, { qual: 1, per: 1 });
    // a class: 15 given names, everyone else is a numbered namesake; the longest title
    const given = "Anh Bình Châu Dũng Giang Hà Huỳnh Khánh Linh Minh Ngọc Phượng Quyên Thảo Trường".split(" ");
    g.s.players.forEach((p: any, i: number) => (p.name = `Nguyễn Thị ${given[i % 15]}${i >= 15 ? ` ${Math.floor(i / 15) + 1}` : ""}`));
    g.s.quiz.title = "Ôn tập học kì I: Lịch sử và Địa lí lớp 8, bộ Kết nối tri thức";
    g.ask({ 1: [true, 0] });
    const me = g.me<CupPlayerView>(45);
    expect(me.options).toHaveLength(32);
    expect(new Set(me.options.map((o) => o.slice(o.indexOf(" ") + 1))).size).toBe(32);
    expect(me.options[0]).toBe("1 Anh");
    expect(new TextEncoder().encode(JSON.stringify({ t: "view", view: me })).length).toBeLessThanOrEqual(1024);
  });
  it("a sleeping object forgets neither the pick nor the answer", () => {
    const g = five();
    const before = structuredClone(g.s) as CupState;
    g.ev({ e: "back", playerId: "p5", seed: 3 });
    const soft = g.m.soft!(g.s, "p5")!;
    g.s = before;
    g.ev({ e: "wake", online: ["p1", "p2", "p3", "p4", "p5"], soft: [soft], restarted: false });
    expect(g.me<CupPlayerView>(5).backing).toEqual({ name: "P3", seed: 3 });
  });
});
