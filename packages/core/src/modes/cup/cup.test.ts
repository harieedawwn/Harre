/** The duels of docs/spec/modes.md "cup", played through the real reducer (wrapped by the hall like in a room). */
import { describe, expect, it } from "vitest";
import type { CupConfig, CupHostView, CupPlayerView, HostCmd } from "../../protocol.js";
import { CupHostView as HostShape, CupPlayerView as PlayerShape } from "../../protocol.js";
import { parseQuiz } from "../../quiz/schema.js";
import { modes, switchRoom } from "../index.js";
import type { Out, RoomEvent } from "../types.js";
import type { CupState } from "./reducer.js";
import { ABSENT_MS, BRACKET_MS, ENTER_MS, readMs, readable, RESULT_MS, ringMs, TIE_MS, TURN_MS, WON_MS } from "./timing.js";

const choice = { type: "choice", prompt: "Câu hỏi", choices: [{ text: "a", correct: true }, { text: "b" }, { text: "c" }] };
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
    this.s = cup.init({ code: "123456", quiz: quizOf(questions, extra), settings: cfg, now: 0 });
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
  get match() { return this.v.rounds.at(-1)!.matches[this.v.cur]!; }
  /** from anywhere before it to the next phase of this name */
  to(phase: string) {
    for (let i = 0; i < 60 && this.s.phase !== phase; i++) this.tick();
    expect(this.s.phase).toBe(phase);
    return this;
  }
  say(id: string, ok: boolean, ms = 500) {
    this.now = this.v.ask!.standAt + ms;
    return this.ev({ e: "answer", playerId: id, qid: this.v.question!.qid, value: ok ? "a" : "b", elapsed: ms });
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
    expect(this.s.phase).toBe("won");
    expect(this.match.winner).toBe(win);
  }
}
const started = (n: number, cfg: Partial<CupConfig> = {}, players = n, q = 6) => { const g = new G(players, cfg, q).draw(n); g.host({ t: "start" }); return g; };

describe("timing", () => {
  it("reading: 1.2 s + 0.055 s a character, 1.5 to 6 s, a picture 1.5 s more, three paces", () => {
    expect(readMs("x".repeat(40), false, "mid")).toBe(3400);
    expect(readMs("x", false, "mid")).toBe(1500);
    expect(readMs("x".repeat(300), false, "mid")).toBe(6000);
    expect(readMs("x".repeat(40), true, "mid")).toBe(4900);
    expect(readMs("x".repeat(40), false, "fast")).toBe(2550);
    expect(readMs("x".repeat(40), false, "slow")).toBe(4590);
    expect(readable("Tính $\\frac{a}{b}$ ệ")).toBe(10); // letters as seen, not the code of a formula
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
    const g = started(4);
    expect(g.alarm).toBe(g.now + BRACKET_MS);
    g.tick();
    expect([g.s.phase, g.alarm]).toEqual(["enter", g.now + ENTER_MS]);
    g.ask(true, false);
    expect(g.alarm).toBe(g.now + RESULT_MS);
    g.to("won");
    expect(g.alarm).toBe(g.now + WON_MS);
  });
});

describe("the line", () => {
  it("odd or empty is refused, so is a quiz with fewer than five questions that fit; only the drawn fight", () => {
    const g = new G(5).draw(3);
    g.host({ t: "start" });
    expect(g.s.phase).toBe("lobby");
    g.draw(0).host({ t: "start" });
    expect(g.s.phase).toBe("lobby");
    g.draw(4);
    expect([g.me("p4").drawn, g.me("p5").drawn]).toEqual([true, false]);
    g.host({ t: "cupLine", ids: ["p2", "p2", "nobody", "p1"] });
    expect(g.v.line).toEqual(["p2", "p1"]);
    g.host({ t: "start" });
    expect(g.v.rounds[0]!.matches.map((m) => [m.a.name, m.b.name])).toEqual([["P2", "P1"]]);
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
  for (const [n, rounds] of [[2, [1]], [6, [3, 2, 1]], [8, [4, 2, 1]], [10, [5, 3, 2, 1]], [32, [16, 8, 4, 2, 1]]] as const)
    it(`${n} fighters to one champion`, () => {
      const g = started(n, { clock: 15 }, n + 1);
      let duels = 0;
      while (g.s.phase !== "podium") { g.duel(0); duels++; g.tick(); }
      expect(g.v.rounds.map((r) => r.matches.length)).toEqual(rounds);
      expect(duels).toBe(rounds.reduce((a, b) => a + b, 0));
      expect(g.v.champions).toEqual(["p1"]);
      expect([g.me("p1").champion, g.me("p2").champion]).toEqual([true, false]);
      expect(HostShape.safeParse(g.v).success && PlayerShape.safeParse(g.me("p1")).success).toBe(true);
    });
  it("the best loser makes the number even: score first, then the time, never somebody who did not come", () => {
    const g = started(6, { clock: 15 });
    const lose = (extra: number, ms: number) => { // b loses, but is right `extra` times
      g.to("open");
      let k = 0;
      while (g.s.phase === "open" || g.s.phase === "result") { if (g.s.phase === "result") g.tick(); else g.ask(true, k++ < extra, [500, ms]); }
      g.tick();
    };
    lose(2, 900);
    lose(2, 700);
    lose(1, 100);
    expect(g.v.rounds[1]).toMatchObject({ back: "p4", matches: [{ a: { id: "p1", score: 0 }, b: { id: "p3" } }, { a: { id: "p5" }, b: { id: "p4", score: 0, time: 0 } }] });
    const h = started(6, { clock: 15 });
    h.leave(2);
    h.to("won").to("bracket").duel(0);
    h.tick();
    h.duel(0);
    h.tick();
    expect(h.v.rounds[1]!.back).not.toBe("p2");
  });
  it("one round only: all winners are honoured", () => {
    const g = started(6, { champion: false, clock: 15 });
    for (const w of [0, 1, 0] as const) { g.duel(w); g.tick(); }
    expect([g.s.phase, g.v.champions]).toEqual(["podium", ["p1", "p4", "p5"]]);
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
    g.now += 4900;
    g.host({ t: "cupHold" });
    expect(g.alarm).toBe(g.now + 2500);
    g.now = g.s.at + 14_900;
    g.host({ t: "cupHold" });
    expect(g.alarm).toBe(g.s.at + 15_000);
  });
});

describe("a duel", () => {
  it("+1 for right, −1 for wrong or late, below zero; first earns nothing extra", () => {
    const g = started(2);
    g.ask(false, null);
    expect(g.v.result).toEqual({ correct: "a", picks: ["b", null], right: [false, false], gain: [-1, -1] });
    expect([g.match.a.score, g.match.b.score]).toEqual([-1, -1]);
    expect([g.me("p1").right, g.me("p1").pair![0].score]).toEqual([false, -1]);
    g.ask(true, true, [3000, 100]);
    expect([g.match.a.score, g.match.b.score]).toEqual([0, 0]);
  });
  it("without minus a wrong answer costs nothing", () => {
    const g = started(2, { minus: false });
    g.ask(false, null);
    expect(g.v.result!.gain).toEqual([0, 0]);
    g.ask(true, false);
    expect([g.match.a.score, g.match.b.score]).toEqual([1, 0]);
  });
  it("a question that has begun before zero is finished, none begins after it", () => {
    const g = started(2, { clock: 15 }).to("open"), end = g.v.duel!.endsAt!;
    expect(end).toBe(g.v.ask!.at + 15_000);
    let last = 0;
    while (g.s.phase !== "won") { if (g.s.phase === "open") last = g.v.ask!.at; if (g.s.phase === "open") g.ask(true, null); else g.tick(); }
    expect(last).toBeLessThan(end);
    expect(last + 10_000).toBeGreaterThan(end);
    expect(g.now).toBeGreaterThan(end);
  });
  it("unused questions first, then again from the start", () => {
    const g = started(2, { clock: 180 }, 2, 5), seen: number[] = [];
    for (let i = 0; i < 7; i++) { g.to("open"); seen.push(g.s.question!); g.ask(true, false); g.tick(); }
    expect(seen).toEqual([0, 1, 2, 3, 4, 0, 1]);
    expect(g.v.question!.qid).toBe("d8"); // a phone never takes it for the old one
  });
  it("one after the other: a full clock each, different questions, only one is asked", () => {
    const g = started(2, { turns: true, clock: 15 });
    g.to("turn");
    expect([g.alarm, g.me("p1").turn, g.me("p2").side]).toEqual([g.now + TURN_MS, 0, 1]);
    const asked: number[][] = [[], []], clocks: number[] = [];
    while (g.s.phase !== "won") {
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
    it(`equal at the end${turns ? " (one after the other)" : ""}: the first difference of up to three more questions decides, then the time`, () => {
      const even = () => {
        const g = started(2, { clock: 15, turns });
        while (g.s.phase !== "tie") {
          if (g.s.phase !== "open") { g.tick(); continue; }
          const t = g.v.duel!.turn;
          if (t === null) g.ask(true, true, [900, 500]); else g.say(t ? "p2" : "p1", true, t ? 500 : 900);
        }
        expect(g.alarm).toBe(g.now + TIE_MS);
        return g;
      };
      let g = even();
      g.ask(true, true, [900, 500]);
      expect(g.v.duel!.ties).toBe(1);
      g.ask(false, true);
      g.tick();
      expect(g.match).toMatchObject({ winner: 1, by: "score" });
      g = even();
      for (let i = 0; i < 3; i++) { expect(g.s.phase).not.toBe("won"); g.ask(true, true, [900, 500]); if (i < 2) g.tick(); }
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
    expect(g.v.result!.gain).toEqual([1, -1]);
  });
  it("somebody else can fight instead until the duel begins, but nobody twice in a round", () => {
    const g = started(4, {}, 6);
    g.host({ t: "cupSwap", out: "p4", in: "p5" });
    expect(g.v.rounds[0]!.matches[1]!.b.name).toBe("P5");
    g.host({ t: "cupSwap", out: "p3", in: "p1" });
    expect(g.v.rounds[0]!.matches[1]!.a.name).toBe("P3");
    g.leave(2);
    g.tick();
    expect(g.s.phase).toBe("wait");
    g.host({ t: "cupSwap", out: "p2", in: "p6" });
    expect([g.s.phase, g.match.b.name]).toEqual(["enter", "P6"]);
    g.host({ t: "cupSwap", out: "p1", in: "p4" }); // too late
    expect(g.match.a.name).toBe("P1");
  });
  it("a kicked fighter loses at once", () => {
    const g = started(2).to("open");
    g.host({ t: "kick", playerId: "p1" });
    expect(g.match).toMatchObject({ winner: 1, by: "absent" });
  });
  it("skip: no points, the next question, not counted among the deciding ones", () => {
    const g = started(2).to("open");
    g.say("p1", true);
    g.host({ t: "skip" });
    expect([g.s.phase, g.match.a.score, g.s.question, g.v.sent]).toEqual(["open", 0, 1, [false, false]]);
    g.now = g.v.duel!.endsAt!;
    g.host({ t: "skip" });
    expect(g.s.phase).toBe("tie");
    g.to("open");
    g.host({ t: "skip" });
    expect([g.s.phase, g.v.duel!.ties]).toEqual(["open", 1]);
  });
  for (const phase of ["bracket", "wait", "enter", "turn", "open", "result", "tie", "won"])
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
    g.ev({ e: "answer", playerId: "p2", qid: g.v.question!.qid, value: "b", elapsed: 900 });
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
    const old: any = { mode: "cup", code: "1", quiz: quizOf(6), phase: "board", players: [{ id: "p1", name: "P1", token: "t", avatar: "", connected: true }], banned: [], locked: false, lastActivity: 0 };
    expect(cup.hostView(cup.reduce(old, { e: "wake", online: ["p1"], soft: [], restarted: false }, 5).state)).toMatchObject({ phase: "lobby", line: [], players: [{ id: "p1" }] });
  });
});

describe("who watches", () => {
  it("backs one of the two until the first answers appear; a right guess is one point", () => {
    const g = started(4, {}, 6);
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
    expect(g.v.supporters).toEqual([{ id: "p5", name: "P5", points: 1 }, { id: "p6", name: "P6", points: 1 }]);
    g.tick();
    expect([g.me("p5").backing, g.me("p5").canBack, g.me("p5").fanPoints]).toEqual([null, true, 1]);
  });
  it("a phone that watches gets no new picture for the steps of a question, and frames stay under 1 KB", () => {
    const g = started(2, {}, 3);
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
  it("200 people in the room: every event with all its frames stays under 50 ms", () => {
    const g = new G(200).draw(32);
    let worst = 0;
    const timed = (e: RoomEvent) => {
      const t = performance.now(), r = cup.reduce(g.s, e, g.now);
      g.s = r.state;
      JSON.stringify({ ...g.s, quiz: undefined });
      JSON.stringify(cup.hostView(g.s));
      if (r.out.some((o) => o.to === "views")) for (const p of g.s.players) JSON.stringify(cup.playerView(g.s, p.id));
      worst = Math.max(worst, performance.now() - t);
    };
    timed({ e: "host", cmd: { t: "start" } });
    for (let i = 33; i <= 200; i++) timed({ e: "back", playerId: `p${i}`, side: i % 2 ? 0 : 1 });
    for (let i = 0; i < 60; i++) { g.now = g.alarm!; timed({ e: "tick" }); }
    expect(worst).toBeLessThan(50);
    console.log(`cup, 200 people: slowest event ${worst.toFixed(1)} ms`);
  });
});
