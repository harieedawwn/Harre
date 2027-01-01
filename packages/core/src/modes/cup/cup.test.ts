/** The duels of docs/spec/modes.md "cup", played through the real reducer (wrapped by the hall like in a room). */
import { describe, expect, it } from "vitest";
import { DEFAULT_CUP_CONFIG } from "../../protocol.js";
import type { CupConfig, CupHostView, CupMatch, CupSide, CupPlayerView, HostCmd } from "../../protocol.js";
import { CupHostView as HostShape, CupPlayerView as PlayerShape } from "../../protocol.js";
import { parseQuiz, type ChoiceQuestion, type Quiz } from "../../quiz/schema.js";
import { modes, switchRoom } from "../index.js";
import type { Out, RoomEvent } from "../types.js";
import type { Level } from "./pick.js";
import { duelNeeds, enough, forecast, keepFor, type CupItem } from "./plan.js";
import type { CupState } from "./reducer.js";
import { duelAt, duelOrder, firstDuels, plant } from "./tree.js";
import { ABSENT_MS, ADVANCE_LATE_MS, ADVANCE_MS, BRACKET_MS, DRAW_MS, ENTER_MS, readMs, readable, RESULT_MS, ringMs, speedPoints, TIE_MISS_MS, TIE_MS, TIE_RESULT_MS, tieWinner, TURN_MS } from "./timing.js";

const choice = { type: "choice", prompt: "Câu hỏi", choices: [{ text: "phải", correct: true }, { text: "trái" }, { text: "giữa" }] };
const quizOf = (n: number, extra: object[] = []) => {
  const r = parseQuiz({ harre: 1, title: "T", questions: [...Array.from({ length: n }, () => choice), ...extra] });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
};
const cup = modes.cup!;
type Say = boolean | null;

class G {
  s: CupState;
  now = 1000;
  out: Out[] = [];
  constructor(players: number, cfg: Partial<CupConfig> = {}, questions = 6, extra: object[] = []) {
    this.s = cup.init({ code: "123456", quiz: quizOf(questions, extra), settings: { auto: true, ...cfg }, now: 0 });
    for (let i = 1; i <= players; i++) this.join(i);
  }
  ev(e: RoomEvent) {
    const r = cup.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    // nobody hears who is right, or what somebody chose, before the result
    if (this.s.phase !== "result") {
      const all = [this.v, ...this.s.players.slice(0, 5).map((p) => ({ ...this.me(p.id), myAnswer: null })), ...r.out.map((o) => ("msg" in o && "view" in o.msg ? { ...o.msg.view, myAnswer: null } : o))];
      expect(JSON.stringify(all)).not.toMatch(/"(correct|picks|value)":|"right":(true|false)/);
    }
    return r;
  }
  join(i: number) { return this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }); }
  again(i: number) { return this.ev({ e: "join", name: "", token: `t${i}`, newId: "x", newToken: "x" }); }
  leave(i: number) { return this.ev({ e: "leave", playerId: `p${i}` }); }
  host(cmd: HostCmd) { return this.ev({ e: "host", cmd }); }
  get v() { return cup.hostView(this.s) as CupHostView; }
  me(id: string) { return cup.playerView(this.s, id) as CupPlayerView; }
  get alarm() { return cup.alarmAt(this.s); }
  tick() { this.now = this.alarm!; return this.ev({ e: "tick" }); }
  draw(n: number) { this.host({ t: "cupLine", ids: Array.from({ length: n }, (_, i) => `p${i + 1}`) }); return this; }
  get match() { const v = this.v; return duelAt(v, duelOrder(v, v.cfg)[v.cur]) as CupMatch & { a: CupSide; b: CupSide }; }
  /** the tree in letters: who stands where, `-` = nobody yet */
  get tree() { const id = (x: CupSide | null) => x?.id ?? "-"; return this.v.rounds.map((r) => r.matches.map((m) => (m.by === "bye" ? "" : `${id(m.a)}:${id(m.b)}`)).join(" ")); }
  /** from anywhere before it to the next phase of this name */
  to(phase: string) {
    for (let i = 0; i < 60 && this.s.phase !== phase; i++) this.tick();
    expect(this.s.phase).toBe(phase);
    return this;
  }
  say(id: string, ok: boolean, ms = 500) {
    this.now = this.v.ask!.standAt + ms;
    return this.ev({ e: "answer", playerId: id, qid: this.v.question!.qid, value: this.letter(ok), elapsed: ms });
  }
  /** where the right (or a wrong) answer stands now */
  letter(ok: boolean) {
    const own = this.s.quiz.questions.filter((q) => q.type === "choice")[this.s.question!] as ChoiceQuestion, at = own.choices.findIndex((c) => c.correct === ok);
    return "abcdef"[this.s.letters!.indexOf("abcdef"[at]!)]!;
  }
  /** one question: what each side says (null = nothing), then its result */
  ask(a: Say, b: Say, ms = [500, 1000]) {
    this.to("open");
    const { a: x, b: y } = this.match;
    if (a !== null) this.say(x.id, a, ms[0]);
    if (b !== null) this.say(y.id, b, ms[1]);
    if (this.s.phase === "open") this.tick();
    expect(this.s.phase).toBe("result");
  }
  /** a whole duel, the side `win` right on every question */
  duel(win: 0 | 1) {
    this.to("open");
    while (["open", "result", "turn"].includes(this.s.phase)) {
      if (this.s.phase !== "open") { this.tick(); continue; }
      const t = this.v.duel!.turn;
      if (t === null) this.ask(win === 0, win === 1);
      else this.say((t ? this.match.b : this.match.a).id, t === win);
    }
    expect(this.s.phase).toBe("advance");
    expect(this.match.winner).toBe(win);
  }
}
const started = (n: number, cfg: Partial<CupConfig> = {}, players = n, q = 6) => { const g = new G(players, cfg, q).draw(n); g.host({ t: "start" }); return g; };

const side = (i: number): CupSide => ({ id: `p${i + 1}`, name: `P${i + 1}`, score: 0, time: 0 });
describe("timing", () => {
  it("reading: 0.85 s + 0.04 s a character, 1.1 to 4.4 s, a picture 1.1 s more, three paces", () => {
    expect(readMs("x".repeat(40), false, "mid")).toBe(2450);
    expect(readMs("x", false, "mid")).toBe(1100);
    expect(readMs("x".repeat(300), false, "mid")).toBe(4400);
    expect(readMs("x".repeat(40), true, "mid")).toBe(3550);
    expect(readMs("x".repeat(40), false, "fast")).toBe(1838);
    expect(readMs("x".repeat(40), false, "slow")).toBe(3308);
    expect(readable("Tính $\\frac{a}{b}$ ệ")).toBe(10); // letters as seen, not the code of a formula
  });
  it("quick answers are worth more, in whole seconds of the ring", () => {
    const at = (answer: number) => Array.from({ length: answer }, (_, i) => speedPoints(i * 1000 + 900, answer));
    expect(at(3)).toEqual([3, 2, 1]);
    expect(at(5)).toEqual([3, 3, 2, 1, 1]);
    expect(at(8)).toEqual([3, 3, 3, 2, 2, 1, 1, 1]);
    expect(speedPoints(-300, 5)).toBe(3);
  });
  it("the ring waits 0.5 s + 0.03 s a character over 40, at most 3 s", () => {
    expect(ringMs(["a", "b"])).toBe(500);
    expect(ringMs(["x".repeat(30), "x".repeat(30)])).toBe(1100);
    expect(ringMs(Array(4).fill("x".repeat(100)))).toBe(3000);
  });
  it("the steps of a question stand on the wire, and nobody answers before the answers stand", () => {
    const g = started(2, { answer: 8, pace: "slow" }).to("open"), a = g.v.ask!;
    expect(a.ansAt - a.at).toBe(readMs("Câu hỏi", false, "slow"));
    expect([a.standAt - a.ansAt, a.ringAt - a.standAt, a.closesAt - a.ringAt]).toEqual([400, 500, 8000]);
    expect(g.me("p1")).toMatchObject({ question: { n: 3 }, openAt: a.standAt, ringAt: a.ringAt, closesAt: a.closesAt });
    g.say("p1", true, -400);
    expect(g.out).toContainEqual({ to: "self", msg: { t: "rejected", qid: "d1", reason: "closed" } });
    expect(g.v.sent).toEqual([false, false]);
    g.say("p1", true, 0); // allowed long before the ring starts
    expect(g.v.sent).toEqual([true, false]);
  });
  it("both answered: the result at once, but 0.3 s after the first lock", () => {
    const g = started(2).to("open");
    g.say("p1", true, 700);
    g.say("p2", true, 1000);
    expect(g.s.phase).toBe("result");
    const h = started(2).to("open");
    h.say("p1", true, 700);
    h.say("p2", true, 750);
    expect(h.s.phase).toBe("open");
    expect(h.alarm).toBe(h.v.ask!.standAt + 1000);
    h.tick();
    expect(h.v.result!.right).toEqual([true, true]);
  });
  it("entrance, result, bracket and winner have their own length", () => {
    const g = started(8);
    expect(g.alarm).toBe(g.now + DRAW_MS + BRACKET_MS);
    g.tick();
    expect([g.s.phase, g.alarm]).toEqual(["enter", g.now + ENTER_MS]);
    g.ask(true, false);
    expect(g.alarm).toBe(g.now + RESULT_MS);
    g.to("advance");
    expect(g.alarm).toBe(g.now + ADVANCE_MS);
    g.tick();
    expect(g.alarm).toBe(g.now + BRACKET_MS);
    const final = started(2).to("advance");
    expect(final.alarm).toBe(final.now + ADVANCE_LATE_MS);
  });
});

describe("the line", () => {
  it("one or nobody is refused, so is a quiz with fewer than five questions that fit; only the drawn fight", () => {
    const g = new G(5).draw(1);
    g.host({ t: "start" });
    expect(g.s.phase).toBe("lobby");
    g.draw(0).host({ t: "start" });
    expect(g.s.phase).toBe("lobby");
    g.draw(4);
    expect([g.me("p4").drawn, g.me("p5").drawn]).toEqual([true, false]);
    g.host({ t: "cupLine", ids: ["p2", "p2", "nobody", "p1"] });
    expect(g.v.line).toEqual(["p2", "p1"]);
    g.host({ t: "start" });
    expect(g.v.rounds[0]!.matches.map((m) => [m.a!.name, m.b!.name])).toEqual([["P2", "P1"]]);
    const four = new G(2, {}, 4, [{ type: "info", prompt: "i" }, { type: "text", prompt: "t", accept: ["x"] }]).draw(2);
    expect(four.v.fit).toBe(4);
    four.host({ t: "start" });
    expect(four.s.phase).toBe("lobby");
  });
  it("a line of more than 32 is cut, a kicked fighter leaves it", () => {
    const g = new G(40);
    g.host({ t: "cupLine", ids: Array.from({ length: 32 }, (_, i) => `p${i + 1}`) });
    g.host({ t: "kick", playerId: "p3" });
    expect(g.v.line).toHaveLength(31);
  });
  it("people picked elsewhere (hide-and-seek) come as the line, the rest watches", () => {
    const old = modes.picker!.init({ code: "123456", quiz: quizOf(6), now: 0 });
    let s: any = old;
    for (let i = 1; i <= 5; i++) s = modes.picker!.reduce(s, { e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }, 0).state;
    s = switchRoom(s, cup, quizOf(6), {}, 0, { roster: ["p2", "p4"] });
    s = cup.reduce(s, { e: "join", name: "P6", newId: "p6", newToken: "t6" }, 0).state;
    const v = cup.hostView(s) as CupHostView;
    expect(v.line.sort()).toEqual(["p2", "p4"]);
    expect(v.players).toHaveLength(6);
  });
});

describe("the tournament", () => {
  it("2 to 32: the next power of two, byes even over both halves, never two in one pair, the line meets in the order it is shown", () => {
    for (let n = 2; n <= 32; n++) {
      const rounds = plant(Array.from({ length: n }, (_, i) => side(i))).map((matches) => ({ matches })), first = rounds[0]!.matches, half = first.length / 2;
      expect(first.length * 2).toBe(2 ** Math.ceil(Math.log2(n)));
      const byes = first.map((m, i) => (m.by === "bye" ? i : -1)).filter((i) => i >= 0);
      expect(byes).toHaveLength(first.length * 2 - n);
      expect(first.every((m) => m.a && (m.b || m.by === "bye"))).toBe(true);
      if (half >= 1) expect(Math.abs(byes.filter((i) => i < half).length * 2 - byes.length)).toBeLessThanOrEqual(1);
      // who has a bye stands in the second round, everybody stands in the first or there exactly once
      for (const i of byes) expect(rounds[1]!.matches[i >> 1]![i % 2 ? "b" : "a"]!.id).toBe(first[i]!.a!.id);
      expect(new Set(first.flatMap((m) => [m.a?.id, m.b?.id])).size).toBe(n + (byes.length ? 1 : 0));
      const all = duelOrder({ rounds, third: null }, { champion: true, third: false });
      expect(all).toHaveLength(n - 1);
      expect(all.slice(0, firstDuels(n)).map((p) => duelAt({ rounds, third: null }, p)!.a!.id)).toEqual(Array.from({ length: firstDuels(n) }, (_, k) => `p${2 * k + 1}`));
      expect(duelOrder({ rounds, third: null }, { champion: true, third: true })).toHaveLength(n >= 4 ? n : n - 1);
    }
  });
  it("duels go round by round, left and right half in turn", () => {
    const g = started(16);
    expect(duelOrder(g.v, { champion: true, third: true }).map((p) => `${p.r}.${p.i}`)).toEqual(["0.0", "0.4", "0.1", "0.5", "0.2", "0.6", "0.3", "0.7", "1.0", "1.2", "1.1", "1.3", "2.0", "2.1", "4.0", "3.0"]);
  });
  for (const n of [2, 3, 5, 6, 8, 13, 32])
    it(`${n} fighters to one champion; nobody ever changes their place`, () => {
      const g = started(n, { clock: 15 }, n + 1);
      let duels = 0, seen = g.tree;
      const own: Record<string, number> = {};
      expect(g.me(`p${n}`).drawn).toBe(true);
      expect(g.me(`p${n}`).own).toBe(null);
      while (g.s.phase !== "podium") {
        const m = g.match, win = duels % 3 === 1 ? 1 : 0;
        g.duel(win);
        duels++;
        const next = g.tree, after = g.match;
        for (const x of [after.a, after.b]) own[x!.id] = x!.score;
        // a place that is taken stays as it is, exactly the winner is new
        expect(next.join(" ").split(/[ :]/).filter((x, i) => x !== seen.join(" ").split(/[ :]/)[i])).toEqual(duels === n - 1 ? [] : [(win ? m.b : m.a).id]);
        expect(g.me((win ? m.a : m.b).id).drawn).toBe(false);
        expect(g.me((win ? m.b : m.a).id).drawn).toBe(duels < n - 1);
        seen = next;
        g.tick();
      }
      expect(duels).toBe(n - 1);
      expect(g.v.champions).toEqual([(g.match.winner ? g.match.b : g.match.a).id]);
      expect(g.me(g.v.champions[0]!).champion).toBe(true);
      for (let i = 1; i <= n; i++) expect(g.me(`p${i}`).own).toBe(own[`p${i}`]);
      expect(HostShape.safeParse(g.v).success && PlayerShape.safeParse(g.me("p1")).success).toBe(true);
    });
  it("third place: the losers of the semi-finals, just before the final", () => {
    const g = started(5, { third: true, clock: 15 }), rounds: unknown[] = [];
    while (g.s.phase !== "podium") { rounds.push(g.me("p1").round!.n); g.duel(0); g.tick(); }
    expect(rounds).toEqual([1, 2, 2, 0, 3]);
    const semi = g.v.rounds[1]!.matches;
    expect([g.v.third!.a!.id, g.v.third!.b!.id]).toEqual([semi[0]!.b!.id, semi[1]!.b!.id]);
    expect(g.v.champions).toEqual([semi[0]!.a!.id]);
    expect(started(3, { third: true }).v.third).toBeNull(); // one semi-final was a bye
    const h = started(4, { third: true, clock: 15 });
    h.duel(0);
    expect(h.me("p2").drawn).toBe(true); // not out yet
    expect(started(4, { third: true, champion: false }).v.third).toBeNull();
  });
  it("one round only: all winners are honoured", () => {
    const g = started(8, { champion: false, clock: 15 });
    for (const w of [0, 1, 0, 0] as const) { expect(g.me("p1").round).toBeNull(); g.duel(w); g.tick(); }
    expect([g.s.phase, g.v.champions]).toEqual(["podium", ["p1", "p4", "p5", "p7"]]);
    expect(g.me("p1").drawn).toBe(false);
    const h = started(5, { champion: false, clock: 15 }); // who has a bye has won nothing
    h.duel(1);
    h.tick();
    expect([h.s.phase, h.v.champions]).toEqual(["podium", ["p2"]]);
  });
  it("by hand: the bracket waits for the host", () => {
    const g = started(2, { auto: false });
    expect(g.alarm).toBeNull();
    g.host({ t: "next" });
    expect(g.s.phase).toBe("enter");
    g.host({ t: "next" }); // the entrance can be skipped
    expect(g.s.phase).toBe("open");
    g.host({ t: "next" }); // a question cannot
    expect(g.s.phase).toBe("open");
  });
  it("stop: the lobby again with the same line, and from there a new start", () => {
    const g = started(4, {}, 5);
    g.ask(true, false);
    g.host({ t: "cupStop" });
    expect(g.v).toMatchObject({ phase: "lobby", line: ["p1", "p2", "p3", "p4"], rounds: [], supporters: [] });
    g.host({ t: "start" });
    expect(g.s.phase).toBe("bracket");
  });
  it("stop and start again: questions get new ids, an answer proven for the last tournament counts for nothing", () => {
    const g = new G(4).draw(2);
    g.host({ t: "start" });
    g.to("open");
    const first = g.v.question!.qid;
    g.host({ t: "cupStop" });
    g.host({ t: "start" });
    g.to("open");
    expect(g.v.question!.qid).not.toBe(first);
    // the phone was away meanwhile and hands back its receipt
    g.ev({ e: "join", name: "", token: "t1", newId: "x", newToken: "x", last: { qid: first, value: "a", elapsed: 500 } });
    expect(g.v.sent).toEqual([false, false]);
  });
  it("the first duel waits for the stage of the projector, not forever", () => {
    const g = started(2);
    g.now += DRAW_MS + 4900;
    g.host({ t: "cupHold" });
    expect(g.alarm).toBe(g.now + 2500);
    g.now = g.s.at + 14_900;
    g.host({ t: "cupHold" });
    expect(g.alarm).toBe(g.s.at + 15_000);
  });
});

describe("a duel", () => {
  it("up to +3 for right, −1 for wrong or late, below zero", () => {
    const g = started(2);
    g.ask(false, null);
    expect(g.v.result).toEqual({ correct: g.letter(true), picks: [g.letter(false), null], right: [false, false], gain: [-1, -1], tie: null, crowd: null });
    expect([g.match.a.score, g.match.b.score]).toEqual([-1, -1]);
    expect([g.me("p1").right, g.me("p1").pair![0].score]).toEqual([false, -1]);
    g.ask(true, true, [3000, 100]);
    expect([g.match.a.score, g.match.b.score]).toEqual([1, 2]);
  });
  it("without minus a wrong answer costs nothing", () => {
    const g = started(2, { minus: false });
    g.ask(false, null);
    expect(g.v.result!.gain).toEqual([0, 0]);
    g.ask(true, false);
    expect([g.match.a.score, g.match.b.score]).toEqual([3, 0]);
  });
  it("a question that has begun before zero is finished, none begins after it", () => {
    const g = started(2, { clock: 15 }).to("open"), end = g.v.duel!.endsAt!;
    expect(end).toBe(g.v.ask!.at + 15_000);
    let last = 0;
    while (g.s.phase !== "advance") { if (g.s.phase === "open") last = g.v.ask!.at; if (g.s.phase === "open") g.ask(true, null); else g.tick(); }
    expect(last).toBeLessThan(end);
    expect(last + 10_000).toBeGreaterThan(end);
    expect(g.now).toBeGreaterThan(end);
  });
  it("unused questions first, then the one that was longest ago", () => {
    const g = started(2, { clock: 180 }, 2, 5), seen: number[] = [];
    for (let i = 0; i < 7; i++) { g.to("open"); seen.push(g.s.question!); g.ask(true, false); g.tick(); }
    expect([...seen.slice(0, 5)].sort()).toEqual([0, 1, 2, 3, 4]);
    expect(seen.slice(5)).toEqual(seen.slice(0, 2));
    expect(g.v.question!.qid).toBe("d8"); // a phone never takes it for the old one
  });
  it("one after the other: a full clock each, different questions, only one is asked", () => {
    const g = started(2, { turns: true, clock: 15 }, 2, 12);
    g.to("turn");
    expect([g.alarm, g.me("p1").turn, g.me("p2").side]).toEqual([g.now + TURN_MS, 0, 1]);
    const asked: number[][] = [[], []], clocks: number[] = [];
    while (g.s.phase !== "advance") {
      if (g.s.phase !== "open") { g.tick(); continue; }
      const t = g.v.duel!.turn!, [me, other] = t ? ["p2", "p1"] : ["p1", "p2"];
      if (!asked[t]!.length) clocks.push(g.v.duel!.endsAt! - g.v.ask!.at);
      asked[t]!.push(g.s.question!);
      expect(g.me(other).question).toBeNull();
      g.say(other, true);
      expect(g.out).toContainEqual({ to: "self", msg: { t: "rejected", qid: g.v.question!.qid, reason: "lateJoin" } });
      g.say(me, t === 1, 600);
      expect(g.s.phase).toBe("result"); // nobody else to wait for
      expect(g.v.result!.right[t ? 0 : 1]).toBeNull();
    }
    expect(clocks).toEqual([15_000, 15_000]);
    expect(asked[0]!.some((q) => asked[1]!.slice(0, 2).includes(q))).toBe(false);
    expect(g.match).toMatchObject({ winner: 1, by: "score" });
  });
  for (const turns of [false, true])
    it(`equal at the end${turns ? " (one after the other)" : ""}: right against wrong decides in up to three more questions, then the lower total time`, () => {
      const even = () => {
        const g = started(2, { clock: 15, turns });
        while (g.s.phase !== "tie") {
          if (g.s.phase !== "open") { g.tick(); continue; }
          const t = g.v.duel!.turn;
          if (t === null) g.ask(true, true, [900, 500]); else g.say(t ? "p2" : "p1", true, t ? 860 : 900); // as many questions for both
        }
        expect(g.alarm).toBe(g.now + TIE_MS);
        return g;
      };
      let g = even();
      const before = [g.match.a.score, g.match.b.score];
      g.ask(false, false);
      expect(g.v.duel!.ties).toBe(1);
      expect(g.alarm).toBe(g.now + TIE_MISS_MS);
      g.ask(false, true);
      expect([g.alarm, g.v.result!.gain]).toEqual([g.now + TIE_RESULT_MS, [0, 0]]);
      g.tick();
      expect(g.match).toMatchObject({ winner: 1, by: "tie" });
      expect([g.match.a.score, g.match.b.score]).toEqual(before);
      g = even();
      for (let i = 0; i < 3; i++) { expect(g.s.phase).not.toBe("advance"); g.ask(true, true, [900, 860]); expect(g.v.result!.tie!.win).toBeNull(); if (i < 2) g.tick(); }
      g.tick();
      expect(g.match).toMatchObject({ winner: 1, by: "time" });
    });
});

describe("when something goes wrong", () => {
  it("a fighter who is away gets 20 s; back in time the duel begins, else the other one wins", () => {
    const g = started(2);
    g.leave(2);
    g.tick();
    expect([g.s.phase, g.v.absent, g.alarm]).toEqual(["wait", ["p2"], g.now + ABSENT_MS]);
    g.now += 5000;
    g.again(2);
    expect(g.s.phase).toBe("enter");
    const h = started(2);
    h.leave(1);
    h.tick();
    h.tick();
    expect(h.match).toMatchObject({ winner: 1, by: "absent" });
  });
  it("the absent one comes back, or somebody is swapped in, while the host has paused the wait: the duel begins, nobody loses it", () => {
    for (const how of ["back", "swap"] as const) {
      const g = new G(3).draw(2);
      g.host({ t: "start" });
      g.leave(2);
      g.to("wait");
      g.host({ t: "cupPause", on: true });
      if (how === "back") g.again(2);
      else g.host({ t: "cupSwap", out: "p2", in: "p3" });
      expect(g.s.phase).toBe("wait");
      g.now += 5000;
      g.host({ t: "cupPause", on: false });
      expect([how, g.s.phase, g.match.winner]).toEqual([how, "enter", null]);
    }
  });

  it("offline in the middle: the duel goes on, a miss is a miss", () => {
    const g = started(2).to("open");
    g.leave(2);
    g.say("p1", true);
    expect(g.s.phase).toBe("open");
    g.tick();
    expect(g.v.result!.gain).toEqual([3, -1]);
  });
  it("somebody else can fight instead until the duel begins, but nobody stands in the tournament twice", () => {
    const g = started(4, {}, 6);
    g.host({ t: "cupSwap", out: "p4", in: "p5" });
    expect(g.tree).toEqual(["p1:p2 p3:p5", "-:-"]);
    g.host({ t: "cupSwap", out: "p3", in: "p1" });
    expect(g.tree).toEqual(["p1:p2 p3:p5", "-:-"]);
    g.leave(2);
    g.tick();
    expect(g.s.phase).toBe("wait");
    g.host({ t: "cupSwap", out: "p2", in: "p6" });
    expect([g.s.phase, g.match.b.name]).toEqual(["enter", "P6"]);
    g.host({ t: "cupSwap", out: "p1", in: "p4" }); // too late
    expect(g.match.a.name).toBe("P1");
  });
  it("a swap reaches everybody whose next duel has not begun: byes, winners who wait; whoever is out may come back", () => {
    const g = started(5, { clock: 15 }, 6); // p1 : p2, the others wait in the second round
    g.host({ t: "cupSwap", out: "p4", in: "p6" });
    expect(g.tree.join(" ")).not.toContain("p4");
    expect(g.v.rounds[0]!.matches.some((m) => m.by === "bye" && m.a!.id === "p6")).toBe(true);
    g.duel(0);
    g.tick();
    const before = g.tree;
    g.host({ t: "cupSwap", out: "p1", in: "p2" });
    expect(g.tree).toEqual([before[0], before[1]!.replace("p1", "p2"), before[2]]); // the duel that is over stays as it was
    g.host({ t: "cupSwap", out: "p1", in: "p4" }); // p1 stands nowhere any more
    expect(g.tree.join(" ")).not.toContain("p4");
  });
  it("a fighter who is kicked while waiting does not come: the other one goes on", () => {
    const g = started(4, { clock: 15 });
    g.host({ t: "kick", playerId: "p4" });
    g.duel(0);
    g.to("wait");
    expect(g.v.absent).toEqual(["p4"]);
    g.tick();
    expect(g.match).toMatchObject({ winner: 0, by: "absent" });
    expect(g.tree[1]).toBe("p1:p3");
  });
  it("a kicked fighter loses at once", () => {
    const g = started(2).to("open");
    g.host({ t: "kick", playerId: "p1" });
    expect(g.match).toMatchObject({ winner: 1, by: "absent" });
  });
  it("skip: no points, the next question, not counted among the deciding ones", () => {
    const g = started(2).to("open"), first = g.s.question!;
    g.say("p1", true);
    g.host({ t: "skip" });
    expect([g.s.phase, g.match.a.score, g.s.question === first, g.v.sent]).toEqual(["open", 0, false, [false, false]]);
    expect(g.s.shown[first]!.n).toBe(1); // the class has seen it
    g.now = g.v.duel!.endsAt!;
    g.host({ t: "skip" });
    expect(g.s.phase).toBe("tie");
    g.to("open");
    g.host({ t: "skip" });
    expect([g.s.phase, g.v.duel!.ties]).toEqual(["open", 1]);
  });
  for (const phase of ["bracket", "wait", "enter", "turn", "open", "result", "tie", "advance"])
    it(`pause in ${phase}: the clock stands still, then everything goes on where it was`, () => {
      const g = started(2, { turns: phase === "turn", clock: 15 });
      if (phase === "wait") g.leave(2);
      if (phase === "tie") while (g.s.phase !== "tie") { if (g.s.phase === "open") g.ask(true, true); else g.tick(); }
      else g.to(phase);
      const left = g.alarm! - g.now, before = g.v;
      g.now += 300;
      g.host({ t: "cupPause", on: true });
      expect([g.alarm, g.v.pausedAt]).toEqual([null, g.now]);
      if (phase === "open") {
        expect(g.me("p1").paused).toBe(true);
        g.now = before.ask!.standAt + 100;
        g.ev({ e: "answer", playerId: "p1", qid: before.question!.qid, value: "a", elapsed: 10 });
        expect(g.v.sent).toEqual([false, false]);
      }
      const since = g.v.pausedAt!;
      g.now = since + 60_000;
      g.ev({ e: "tick" });
      g.host({ t: "next" });
      expect(g.s.phase).toBe(phase);
      g.host({ t: "cupPause", on: false });
      expect(g.alarm! - g.now).toBe(left - 300);
      expect(g.v.at).toBe(before.at + 60_000);
      if (before.duel?.endsAt) expect(g.v.duel!.endsAt).toBe(before.duel.endsAt + 60_000);
      if (before.ask) expect(g.v.ask).toEqual(Object.fromEntries(Object.entries(before.ask).map(([k, t]) => [k, t + 60_000])));
      g.tick();
      expect(g.s.phase).not.toBe(phase === "open" ? "open" : phase);
    });
  it("no projector: nothing runs on until it is back, a pause included", () => {
    const g = started(2).to("open"), a = g.v.ask!;
    g.now = a.ansAt;
    g.ev({ e: "hostGone", clean: false });
    g.now += 30_000;
    g.ev({ e: "tick" });
    g.ev({ e: "hostBack" });
    expect([g.s.phase, g.v.ask!.closesAt, g.alarm! > g.now]).toEqual(["open", a.closesAt + 30_000, true]);
    g.host({ t: "cupPause", on: true });
    g.ev({ e: "hostGone", clean: false });
    g.now += 5000;
    g.ev({ e: "hostBack" });
    g.host({ t: "cupPause", on: false });
    expect(g.v.ask!.closesAt).toBe(a.closesAt + 35_000);
  });
  it("no projector: the second answer is taken, the result waits until somebody can see it", () => {
    const g = new G(2).draw(2);
    g.host({ t: "start" });
    g.to("open");
    g.say("p1", true);
    g.now += 1000;
    g.ev({ e: "hostGone", clean: false });
    g.now += 5000;
    g.ev({ e: "answer", playerId: "p2", qid: g.v.question!.qid, value: g.letter(false), elapsed: 900 });
    expect([g.s.phase, g.v.sent]).toEqual(["open", [true, true]]);
    expect(g.me("p2").right).toBeNull();
    g.ev({ e: "hostBack" });
    g.tick();
    expect([g.s.phase, g.v.result!.right]).toEqual(["result", [true, false]]);
  });
  it("after a restart answers and votes come back from the sockets, a cup of the old version opens a fresh lobby", () => {
    const g = started(2, {}, 4);
    const early = structuredClone(g.s);
    g.ev({ e: "back", playerId: "p3", side: 1 });
    const vote = cup.soft!(g.s, "p3")!;
    g.s = early;
    g.ev({ e: "wake", online: ["p1", "p2", "p3"], soft: [vote], restarted: false });
    expect(g.v.players.map((p) => p.connected)).toEqual([true, true, true, false]);
    expect(g.me("p3").backing).toBe(1);
    g.to("open");
    const saved = structuredClone(g.s);
    g.say("p1", true, 800);
    const kept = cup.soft!(g.s, "p1")!;
    g.s = saved;
    g.ev({ e: "wake", online: ["p1", "p2"], soft: [kept], restarted: false });
    expect(g.v.sent).toEqual([true, false]);
    // the version before the tree: rounds of their own, a best loser who came back
    const { third: _, ...cfg } = g.s.cfg, { third: __, ...rest } = g.s;
    const round = { matches: [{ a: side(0), b: side(1), winner: null, by: null }], back: null }, before: any = { ...rest, cfg, phase: "won", until: 9, rounds: [round], line: ["p1", "p2"] };
    const woken = cup.reduce(before, { e: "wake", online: ["p1", "p2"], soft: [], restarted: false }, 5);
    expect([woken.persist, woken.alarmAt]).toEqual([true, null]);
    expect(cup.hostView(woken.state)).toMatchObject({ phase: "lobby", line: ["p1", "p2"], rounds: [], third: null, cfg: { third: false, clock: 60 } });
    expect(cup.hostView(cup.reduce(woken.state, { e: "host", cmd: { t: "start" } }, 6).state)).toMatchObject({ phase: "bracket", cur: 0 });
    const old: any = { mode: "cup", code: "1", quiz: quizOf(6), phase: "board", players: [{ id: "p1", name: "P1", token: "t", avatar: "", connected: true }], banned: [], locked: false, lastActivity: 0 };
    expect(cup.hostView(cup.reduce(old, { e: "wake", online: ["p1"], soft: [], restarted: false }, 5).state)).toMatchObject({ phase: "lobby", line: [], players: [{ id: "p1" }] });
  });
});

describe("who watches", () => {
  it("backs one of the two until the first answers appear; a right guess is three points", () => {
    const g = started(4, { all: false }, 6);
    const back = (i: number, side: 0 | 1) => g.ev({ e: "back", playerId: `p${i}`, side });
    expect(g.me("p5")).toMatchObject({ canBack: true, backing: null, side: null, pair: [{ name: "P1", score: 0 }, { name: "P2", score: 0 }] });
    back(5, 0);
    back(1, 0); // not in the own duel
    back(3, 1); // a fighter of another duel may
    expect(g.v.duel!.fans).toEqual([["p5"], ["p3"]]);
    g.to("open");
    expect(g.me("p6")).toMatchObject({ phase: "duel", canBack: true, backUntil: g.v.ask!.ansAt, question: null });
    g.now = g.v.ask!.ansAt - 1;
    back(6, 0);
    g.now++;
    back(5, 1);
    expect(g.me("p5").backing).toBe(0);
    g.duel(0);
    expect(g.v.supporters).toEqual([{ id: "p5", name: "P5", points: 3 }, { id: "p6", name: "P6", points: 3 }]);
    g.tick();
    expect([g.me("p5").backing, g.me("p5").canBack, g.me("p5").fanPoints]).toEqual([null, true, 3]);
  });
  it("when the class does not answer, a phone that watches gets no new picture for the steps of a question; frames stay under 1 KB", () => {
    const g = started(2, { all: false }, 3);
    g.ask(true, false);
    g.to("open");
    const seen = JSON.stringify(g.me("p3"));
    g.say("p1", true);
    g.say("p2", true, 900);
    expect(g.s.phase).toBe("result");
    expect(JSON.stringify(g.me("p3"))).not.toBe(seen); // the score moved
    g.to("open");
    expect(seen).not.toContain("qid");
    const now = JSON.stringify(g.me("p3"));
    g.say("p1", false);
    expect(JSON.stringify(g.me("p3"))).toBe(now);
    for (const p of ["p1", "p3"]) expect(JSON.stringify(g.me(p)).length).toBeLessThan(900);
  });
  it("a fighter does not hear what the other one does", () => {
    const g = started(2).to("open"), before = JSON.stringify(g.me("p2"));
    g.say("p1", true);
    expect(JSON.stringify(g.me("p2"))).toBe(before);
  });
  it("200 people in the room: what one event writes and sends stays small", () => {
    const g = new G(200).draw(32);
    // the work itself is counted, not the time it takes on this machine: bytes of state and frames, and how many frames
    let bytes = 0, frames = 0;
    const timed = (e: RoomEvent) => {
      const r = cup.reduce(g.s, e, g.now);
      g.s = r.state;
      const all = r.out.some((o) => o.to === "views"), size = (x: unknown) => JSON.stringify(x).length;
      bytes = Math.max(bytes, size({ ...g.s, quiz: undefined }) + size(cup.hostView(g.s)) + (all ? g.s.players.reduce((n, p) => n + size(cup.playerView(g.s, p.id)), 0) : 0));
      frames = Math.max(frames, r.out.filter((o) => o.to !== "views").length);
    };
    timed({ e: "host", cmd: { t: "start" } });
    for (let i = 33; i <= 200; i++) timed({ e: "back", playerId: `p${i}`, side: i % 2 ? 0 : 1 });
    for (let i = 0; i < 60; i++) { g.now = g.alarm!; timed({ e: "tick" }); }
    expect(bytes).toBeLessThan(200_000);
    expect(frames).toBeLessThanOrEqual(3);
  });
});

// ---------- which question comes ----------
type Marks = (Level | undefined)[];
/** a quiz whose i-th question is kept for marks[i] */
const marked = (marks: Marks, x: (i: number) => object = () => ({})) => {
  const r = parseQuiz({ harre: 1, title: "T", questions: marks.map((keep, i) => ({ ...choice, prompt: `Câu ${i}`, ...(keep ? { keep } : {}), ...x(i) })) });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
};
const times = <T,>(n: number, x: T): T[] => Array.from({ length: n }, () => x);
class M extends G {
  constructor(quiz: Quiz, people: number, cfg: Partial<CupConfig> = {}, code = "123456") {
    super(0);
    this.s = cup.init({ code, quiz, settings: { auto: true, clock: 15, answer: 3, pace: "fast", ...cfg }, now: 0 });
    for (let i = 1; i <= people; i++) this.join(i);
    this.draw(people).host({ t: "start" });
  }
  /** every duel to the champion: what each one asked, and for which round it was */
  all(win: (d: number) => 0 | 1 = () => 0) {
    const out: { stage: number; asked: number[]; own: number[] }[] = [];
    for (let d = 0; this.s.phase !== "podium"; d++) {
      this.duel(win(d));
      out.push({ stage: this.s.duel!.share.stage, asked: [...this.s.duel!.share.used], own: this.s.duel!.share.own });
      this.tick();
    }
    return out;
  }
}
const STAGES = { quarter: 1, semi: 2, final: 3 } as const;

describe("questions kept for later", () => {
  const MARKS: Marks = [...times(12, undefined), ...times(6, "quarter" as const), ...times(6, "semi" as const), ...times(5, "final" as const), ...times(3, "tie" as const)];
  // in four parts, so that each stays well under the time limit of a test on a slow machine
  it.each([2, 3, 4, 5])("2 to 32 people, every fourth from %i: none before its round, nothing twice in a duel, those of a round in different duels; the final begins with its own, never seen", (from) => {
    for (let n = from; n <= 32; n += 4) {
      const third = n % 2 === 0, duels = new M(marked(MARKS), n, { third }, `1234${n}`).all((d) => (d % 3 === 1 ? 1 : 0)), seen = new Set<number>();
      expect(duels.at(-1)!.stage).toBe(3);
      for (const { stage, asked } of duels) {
        for (const q of asked) { const m = MARKS[q]; expect(m === undefined || (m !== "tie" && STAGES[m!] <= stage)).toBe(true); }
        expect(new Set(asked).size).toBe(asked.length);
      }
      const final = duels.at(-1)!.asked;
      duels.slice(0, -1).forEach((d) => d.asked.forEach((q) => seen.add(q)));
      const own = final.slice(0, 5);
      expect(own.every((q) => MARKS[q] === "final" && !seen.has(q))).toBe(true);
      for (const s of [1, 2]) {
        const parts = duels.filter((d) => d.stage === s).map((d) => d.own), flat = parts.flat(), size = parts.map((p) => p.length);
        if (parts.length > 1) expect([new Set(flat).size, Math.max(...size) - Math.min(...size) <= 1]).toEqual([flat.length, true]);
      }
      // what one semi-final asked comes in no other one: there are enough from earlier rounds
      const semis = duels.filter((d) => d.stage === 2).flatMap((d) => d.asked);
      expect(new Set(semis).size).toBe(semis.length);
    }
  });
  it("without marks, or with the switch off, or in a tournament of one round: every question for everybody, the least shown first", () => {
    expect(new M(marked(times(8, undefined)), 4).v.cfg.keep).toBe(false);
    for (const [marks, cfg] of [[times(8, undefined), {}], [MARKS.slice(6, 30), { keep: false }], [MARKS, { champion: false }]] as const) {
      const g = new M(marked(marks as Marks), 8, cfg), n = marks.length, asked = g.all().flatMap((d) => d.asked);
      for (let i = 0; i < asked.length; i++) {
        const before = (q: number) => asked.slice(0, i).filter((x) => x === q).length, least = Math.min(...times(n, 0).map((_, q) => before(q)));
        // one that was shown in this very duel waits, even when it would be due
        if (asked.length > n) expect(before(asked[i]!) - least).toBeLessThanOrEqual(1);
      }
      expect(new Set(asked.slice(0, n)).size).toBe(Math.min(n, asked.length));
    }
  });
  it("a deciding question: the ones kept for it first, then the round's own, the final's never in a semi-final", () => {
    const g = new M(marked([...times(8, undefined), "tie", "final", "final"]), 4);
    g.to("open");
    while (g.s.phase !== "tie") { if (g.s.phase === "open") g.ask(true, true, [500, 520]); else g.tick(); }
    g.to("open");
    expect(g.s.question).toBe(8);
    g.ask(false, false);
    g.to("open");
    expect(g.s.question).not.toBe(8);
    expect(g.s.question).toBeLessThan(8);
  });
  it("the lobby can change the levels for this room; the quiz stays as it is; too little for the first round cannot start", () => {
    const g = new G(8).draw(8), list = () => g.v.list;
    expect(list().map((x) => [x.level, x.mark])).toEqual(times(6, [null, null]));
    expect(JSON.stringify(list())).not.toMatch(/correct|phải/);
    g.host({ t: "cupKeep", levels: ["final", null] }); // not this quiz
    expect(list()[0]!.level).toBeNull();
    g.host({ t: "cupKeep", levels: ["final", "semi", null, null, null, null] });
    g.host({ t: "cupSettings", settings: { keep: true } });
    expect(list().map((x) => x.level)).toEqual(["final", "semi", null, null, null, null]);
    expect(g.s.quiz.questions.some((q) => q.keep)).toBe(false);
    g.host({ t: "start" });
    expect(g.s.phase).toBe("lobby");
    g.host({ t: "cupKeep", levels: ["final", null, null, null, null, null] });
    g.host({ t: "start" });
    expect([g.s.phase, g.v.list]).toEqual(["bracket", []]);
    g.host({ t: "cupKeep", levels: times(6, null) }); // too late
    expect(g.s.levels[0]).toBe("final");
  });
  it("the forecast is what really happens; the help keeps the hardest and leaves enough for the start", () => {
    const list = Array.from({ length: 40 }, (_, i): CupItem => ({ k: `${i}`, prompt: "x".repeat(60), picture: false, ring: 500, points: i === 7 ? "quadruple" : i === 9 ? "double" : "standard", secs: i < 20 ? 30 : 10 }));
    const cfg = { ...DEFAULT_CUP_CONFIG, keep: true }, need = duelNeeds(list, cfg);
    // 60 s ÷ (3.25 reading + 0.4 + 0.5 + half of 5 + 1.4)
    expect(need).toBe(8);
    expect(duelNeeds(list, { ...cfg, turns: true })).toBe(16);
    const levels = keepFor(list, 8, cfg), n = (l: Level) => levels.filter((x) => x === l).length;
    expect([n("final"), n("semi"), n("tie"), n("quarter"), n(null)]).toEqual([8, 16, 2, 0, 14]);
    expect([levels[7], levels[9]]).toEqual(["final", "final"]);
    expect(levels.slice(20).filter((x) => x === "final")).toEqual([]);
    expect(forecast(list, levels, 8, cfg)).toMatchObject({ need: 8, final: 8, asked: 56, finalAgain: 0 });
    expect(forecast(list, levels, 2, cfg)).toMatchObject({ asked: 8, again: 0 });
    expect(forecast(list, times(40, null), 8, { ...cfg, keep: false }).again).toBe(16);
    for (const [size, people] of [[5, 32], [6, 2], [12, 8], [100, 32]] as const) {
      const l = list.concat(list, list).slice(0, size), k = keepFor(l, people, cfg);
      expect([size, people, enough(k, people, cfg)]).toEqual([size, people, true]);
    }
  });
});

describe("letters", () => {
  it("move every time a question is shown, on the projector and under the pads alike; the right answer stands everywhere equally often", () => {
    const at = [0, 0, 0], orders = new Set<string>();
    for (let k = 0; k < 40; k++) {
      const g = new M(marked(times(5, undefined)), 2, { clock: 60 }, `${k}`);
      for (let n = 0; n < 8; n++) {
        g.to("open");
        const shown = g.v.question!.choices;
        expect(shown.map((c) => c.id)).toEqual(["a", "b", "c"]);
        orders.add(shown.map((c) => c.text).join(""));
        const right = shown.find((c) => c.text === "phải")!.id;
        at["abc".indexOf(right)]!++;
        g.ask(true, false);
        expect(g.v.result).toMatchObject({ correct: right, picks: [right, shown.find((c) => c.text === "trái")!.id], right: [true, false] });
        g.tick();
      }
    }
    expect(orders.size).toBe(6);
    for (const n of at) expect(Math.abs(n / 320 - 1 / 3)).toBeLessThan(0.1);
  });
  it("stay when an answer speaks about the others", () => {
    const g = new M(marked(times(5, undefined), () => ({ choices: [{ text: "x" }, { text: "y" }, { text: "Cả A và B", correct: true }] })), 2);
    for (let n = 0; n < 4; n++) { g.to("open"); expect(g.v.question!.choices.map((c) => c.text)).toEqual(["x", "y", "Cả A và B"]); g.ask(true, false); g.tick(); }
  });
});

describe("a deciding question", () => {
  it("0.10 s decides, 0.09 s does not, in the hundredths that are shown; right beats wrong; both wrong: another one", () => {
    expect([tieWinner([5120, 5210]), tieWinner([5120, 5220]), tieWinner([5220, 5120]), tieWinner([5124, 5216])]).toEqual([null, 0, 1, 0]);
    expect([tieWinner([9000, null]), tieWinner([null, 9000]), tieWinner([null, null])]).toEqual([0, 1, null]);
  });
  const tied = () => { const g = started(3, { clock: 15 }, 3); g.to("open"); while (g.s.phase !== "tie") { if (g.s.phase === "open") g.ask(true, true, [500, 800]); else g.tick(); } return g; };
  it("both right: the faster one, by the times of the phones, goes on; both times stand in the result, no grades", () => {
    const g = tied(), score = g.match.a.score;
    g.ask(true, true, [1480, 900]);
    expect(g.v.result).toMatchObject({ gain: [0, 0], tie: { ms: [1480, 900], win: 1 } });
    expect(g.me(g.match.a.id).ms).toBe(1480);
    g.tick();
    expect(g.match).toMatchObject({ winner: 1, by: "tie", a: { score }, b: { score } });
  });
  it("one right, one wrong but quicker: the right one; a wrong time is shown all the same", () => {
    const g = tied();
    g.ask(false, true, [300, 2400]);
    expect(g.v.result!.tie).toEqual({ ms: [300, 2400], win: 1 });
  });
  it("a slow line costs nobody anything: the phone's own time counts", () => {
    const g = tied().to("open"), { a, b } = g.match, qid = g.v.question!.qid, stand = g.v.ask!.standAt;
    g.ev({ e: "rtt", playerId: b.id, rtt: 800 });
    g.now = stand + 1200;
    g.ev({ e: "answer", playerId: a.id, qid, value: g.letter(true), elapsed: 1190 });
    g.now = stand + 1700;
    g.ev({ e: "answer", playerId: b.id, qid, value: g.letter(true), elapsed: 1000 });
    expect(g.v.result!.tie).toEqual({ ms: [1190, 1000], win: 1 });
  });
});

describe("the class answers too", () => {
  const say = (g: G, i: number, ok: boolean) => g.ev({ e: "answer", playerId: `p${i}`, qid: g.v.question!.qid, value: g.letter(ok), elapsed: 300 });
  it("who watches gets the pads; nobody waits for them or hears of them before the result", () => {
    const g = started(2, {}, 6).to("open");
    expect(g.me("p3")).toMatchObject({ phase: "duel", question: { n: 3 }, side: null, openAt: g.v.ask!.standAt });
    g.now = g.v.ask!.standAt + 400;
    const host = JSON.stringify(g.v), rival = JSON.stringify(g.me("p1")), other = JSON.stringify(g.me("p4"));
    say(g, 3, true);
    expect(g.out).toEqual([{ to: "self", msg: { t: "locked", qid: g.v.question!.qid } }]);
    say(g, 5, false);
    say(g, 3, false); // once
    expect([JSON.stringify(g.v), JSON.stringify(g.me("p1")), JSON.stringify(g.me("p4"))]).toEqual([host, rival, other]);
    expect(g.me("p3")).toMatchObject({ answered: true, myAnswer: g.letter(true), right: null });
    g.say("p1", true, 500);
    expect(g.s.phase).toBe("open");
    g.say("p2", false, 900);
    expect(g.v.result).toMatchObject({ crowd: { n: 2, right: 1 } });
    expect([g.me("p3").right, g.me("p5").right, g.me("p6").right]).toEqual([true, false, null]);
    expect([g.me("p3").fanPoints, g.me("p5").fanPoints]).toEqual([1, 0]);
    g.tick();
    expect(g.me("p3").answered).toBe(false);
  });
  it("supporters: 3 for a right backing, 1 for a right answer; the fighters' points know nothing of it", () => {
    const g = started(2, { clock: 15 }, 5);
    g.ev({ e: "back", playerId: "p3", side: 0 });
    let right = 0;
    g.to("open");
    while (g.s.phase !== "advance") {
      if (g.s.phase !== "open") { g.tick(); continue; }
      g.now = g.v.ask!.standAt + 100;
      say(g, 4, true); right++;
      g.ask(true, false);
    }
    expect(g.v.supporters).toEqual([{ id: "p4", name: "P4", points: right }, { id: "p3", name: "P3", points: 3 }].sort((a, b) => b.points - a.points));
    expect(g.match.a.score).toBe(3 * right);
  });
  it("one after the other: the one who waits is no spectator; switched off, nobody who watches may answer", () => {
    const g = started(2, { turns: true }, 3).to("open");
    expect([g.me("p2").question, g.me("p3").question]).toEqual([null, { qid: g.v.question!.qid, n: 3 }]);
    const h = started(2, { all: false }, 3).to("open");
    expect(h.me("p3").question).toBeNull();
    h.now = h.v.ask!.standAt + 100;
    say(h, 3, true);
    expect(h.out).toContainEqual({ to: "self", msg: { t: "rejected", qid: h.v.question!.qid, reason: "lateJoin" } });
  });
  it("200 people answering: an answer sends three frames at most and a small state, a phone frame is under 1 KB", () => {
    const g = new G(200).draw(32);
    g.host({ t: "start" });
    g.to("open");
    let bytes = 0, frames = 0;
    for (let i = 3; i <= 200; i++) {
      g.now = g.v.ask!.standAt + 200 + i;
      const r = cup.reduce(g.s, { e: "answer", playerId: `p${i}`, qid: g.v.question!.qid, value: "a", elapsed: 200 }, g.now);
      bytes = Math.max(bytes, JSON.stringify({ ...r.state, quiz: undefined }).length);
      frames = Math.max(frames, r.out.length);
      g.s = r.state as CupState;
    }
    g.tick();
    expect(g.v.result!.crowd!.n).toBe(198);
    expect(bytes).toBeLessThan(50_000);
    expect(frames).toBeLessThanOrEqual(3);
    for (const p of g.s.players) expect(JSON.stringify(g.me(p.id)).length).toBeLessThan(1000);
  });
});

describe("a room of the version that went through the quiz in a circle", () => {
  it.each(["lobby", "open", "result", "advance"])("saved in %s: goes on where it was", (phase) => {
    const g = started(4, {}, 5);
    g.ev({ e: "wake", online: ["p1", "p2", "p3", "p4", "p5"], soft: [], restarted: false });
    if (phase === "lobby") g.host({ t: "cupStop" }); else { g.to("open"); if (phase !== "open") g.ask(true, false); if (phase === "advance") g.to("advance"); }
    const { levels: _, shown: __, letters: ___, duel, cfg: { keep: ____, all: _____, ...cfg }, result, ...rest } = structuredClone(g.s);
    const { share: ______, ...d } = duel ?? ({} as NonNullable<typeof duel>);
    const { tie: _______, crowd: ________, ...res } = result ?? ({} as NonNullable<typeof result>);
    const old: any = { ...rest, quiz: g.s.quiz, cfg, duel: duel && d, result: result && res, next: 2 };
    const woken = cup.reduce(old, { e: "wake", online: ["p1", "p2", "p3", "p4"], soft: [], restarted: false }, g.now);
    g.s = woken.state;
    expect(HostShape.safeParse(g.v).error).toBeUndefined();
    expect([g.s.phase, g.v.cfg.all, g.v.cfg.keep]).toEqual([phase, true, false]);
    if (phase === "lobby") return;
    expect(g.v.question?.choices.map((c) => c.text) ?? ["phải", "trái", "giữa"]).toEqual(["phải", "trái", "giữa"]); // as the class sees it
    g.to("bracket");
    g.to("open");
    expect(g.s.question).toBeGreaterThan(1); // not one of the first two again
  });
});
