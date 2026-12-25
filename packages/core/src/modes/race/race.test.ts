/** Rules of the race, played through the real reducers (docs/spec/modes.md "race"). The numbers behind them: race.sim.test.ts. */
import { describe, expect, it } from "vitest";
import type { HostCmd, RaceHostView, RacePlayerView, ServerMsg } from "../../protocol.js";
import { parseQuiz } from "../../quiz/schema.js";
import { modes, switchRoom } from "../index.js";
import type { Out, RoomEvent, Soft } from "../types.js";
import { LENGTHS, runAt, standings } from "./pace.js";
import { RACE_AFTER_MS, RACE_READY_MS, RACE_REST_MS } from "./reducer.js";

const SECRET = /"(correct|accept|regions)"\s*:/;
const m = modes.race!;
const parsed = parseQuiz({ harre: 1, title: "T", questions: [{ type: "info", prompt: "Đọc" }, ...Array.from({ length: 6 }, (_, i) => ({ type: "choice", prompt: `Câu ${i}`, choices: [{ text: "Đúng", correct: true }, { text: "Sai" }, { text: "Sai nữa" }] }))] });
if (!parsed.ok) throw new Error("quiz");
const quiz = parsed.quiz;

class G {
  s: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  now = 10_000;
  out: Out[] = [];
  constructor(n: number, line = n, settings: object = { length: "short" }) {
    this.s = m.init({ code: "123456", quiz, settings: settings as Record<string, unknown>, now: 0 });
    for (let i = 1; i <= n; i++) this.join(i);
    this.host({ t: "raceLine", ids: Array.from({ length: line }, (_, i) => `p${i + 1}`) });
  }
  join(i: number) { return this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }); }
  ev(e: RoomEvent) {
    const r = m.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    return r;
  }
  host(cmd: HostCmd) { return this.ev({ e: "host", cmd }); }
  get v() { return m.hostView(this.s) as RaceHostView; }
  me(i: number) { return m.playerView(this.s, `p${i}`) as RacePlayerView; }
  /** the alarm rings until `at` */
  until(at: number) {
    for (;;) {
      const next = m.alarmAt(this.s);
      if (next === null || next > at) break;
      this.now = Math.max(this.now, next);
      this.ev({ e: "tick" });
    }
    this.now = Math.max(this.now, at);
  }
  wait(ms: number) { this.until(this.now + ms); }
  run() { this.host({ t: "start" }); this.wait(RACE_READY_MS); expect(this.s.phase).toBe("open"); }
  /** the letter of the right answer (or a wrong one) on this phone */
  pick(i: number, ok: boolean) { return this.me(i).run!.ask!.choices.find((c) => (c.text === "Đúng") === ok)!.id; }
  answer(i: number, ok = true, elapsed = 2000) { return this.ev({ e: "answer", playerId: `p${i}`, qid: String(this.me(i).run!.n), value: this.pick(i, ok), elapsed }); }
  msgs() { return this.out.flatMap((o) => ("msg" in o ? [o.msg] : [])); }
  x(i: number) { return runAt(this.s.men[`p${i}`].k, this.now).x; }
}
const judged = (l: ServerMsg[]) => l.find((x) => x.t === "judged") as Extract<ServerMsg, { t: "judged" }>;

describe("race: lobby", () => {
  it("one to eight in the lanes, only people of the room, each once; nobody drawn = no start", () => {
    const g = new G(10, 0);
    g.host({ t: "start" });
    expect(g.s.phase).toBe("lobby");
    g.host({ t: "raceLine", ids: ["p3", "p3", "nobody", ...Array.from({ length: 7 }, (_, i) => `p${i + 1}`)] as string[] });
    expect(g.v.line).toEqual(["p3", "p1", "p2", "p4", "p5", "p6", "p7"]);
    expect([g.me(3).drawn, g.me(9).drawn]).toEqual([true, false]);
    g.host({ t: "raceSettings", settings: { length: "long" } });
    expect(g.v).toMatchObject({ cfg: { length: "long", shuffle: true }, track: LENGTHS.long.m });
    g.host({ t: "kick", playerId: "p3" });
    expect(g.v.line).not.toContain("p3");
  });
  it("the people brought by a list are the line, and the others can still be drawn", () => {
    const from = modes.classic!;
    let s = from.init({ code: "123456", quiz, now: 0 });
    for (let i = 1; i <= 5; i++) s = from.reduce(s, { e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` }, 1).state;
    const n = switchRoom(s, m, quiz, undefined, 5, { roster: ["p4", "p2"] }), v = m.hostView(n) as RaceHostView;
    expect([...v.line].sort()).toEqual(["p2", "p4"]);
    expect(v.players).toHaveLength(5);
    expect(v.watchers).toHaveLength(0);
  });
  it("a room saved by the version before goes back to its lobby with its people", () => {
    const old = { ...structuredClone(modes.classic!.init({ code: "123456", quiz, now: 0 })), mode: "race", phase: "board", qi: 3, runs: { p1: { pos: 40, from: 20, done: null, time: 1 } }, players: new G(2).s.players };
    const r = m.reduce(old, { e: "wake", online: ["p1"], soft: [], restarted: false }, 50);
    expect(r.state).toMatchObject({ phase: "lobby", line: [], men: {} });
    expect(r.state.runs).toBeUndefined();
    expect((m.hostView(r.state) as RaceHostView).players).toHaveLength(2);
    expect(m.alarmAt(old)).toBeNull();
  });
});

describe("race: the run", () => {
  it("everybody runs from the start; a right answer makes faster, a wrong one slower; the result and the next question come at once", () => {
    const g = new G(4, 3);
    g.run();
    expect(JSON.stringify([g.v, g.me(1), g.me(4)])).not.toMatch(SECRET);
    expect(g.me(4).run).toBeUndefined();
    g.wait(2000);
    expect(g.x(1)).toBeGreaterThan(3);
    const n = g.me(1).run!.ask!;
    g.answer(1);
    expect(judged(g.msgs())).toMatchObject({ n: 0, ok: true, right: 1, next: { n: 1 } });
    expect(judged(g.msgs()).key).toBeUndefined();
    expect(judged(g.msgs()).next.prompt).not.toBe(n.prompt);
    expect(g.out.filter((o) => "msg" in o && o.msg.t === "stride").map((o) => o.to)).toEqual(["host", "players"]);
    const right = g.pick(2, true);
    g.answer(2, false);
    expect(judged(g.msgs())).toMatchObject({ ok: false, key: { ids: [right] } });
    g.wait(3000);
    expect(g.x(1)).toBeGreaterThan(g.x(3));
    expect(g.x(3)).toBeGreaterThan(g.x(2));
  });
  it("refuses watchers, double taps, old questions, and anything in a pause", () => {
    const g = new G(3, 2);
    g.run();
    const no = (reason: string) => expect(g.msgs()).toEqual([expect.objectContaining({ t: "rejected", reason })]);
    g.wait(100);
    g.answer(1); no("early");
    g.wait(1000);
    g.ev({ e: "answer", playerId: "p3", qid: "0", value: "A", elapsed: 900 }); no("lateJoin");
    g.ev({ e: "answer", playerId: "p1", qid: "4", value: "A", elapsed: 900 }); no("stale");
    g.host({ t: "pause", on: true });
    g.answer(1); no("closed");
  });
  it("sends nothing between the answers but a crossing", () => {
    const g = new G(5, 4);
    g.run();
    const sent: number[] = [];
    let ticks = 0;
    for (let next = m.alarmAt(g.s)!; g.s.phase === "open"; next = m.alarmAt(g.s)!) {
      g.now = next;
      g.ev({ e: "tick" });
      ticks++;
      if (g.out.length) sent.push(g.s.line.filter((id: string) => g.s.men[id].done !== null).length);
    }
    // all four at the same pace: one frame when they cross together, one for the end
    expect(ticks).toBeLessThanOrEqual(5);
    expect(sent).toEqual([...new Set(sent)].length === sent.length ? sent : [4, 4]);
  });
  it("a pause, a projector that is away and a sleep of the room lose nothing", () => {
    const g = new G(3);
    g.run();
    g.wait(3000);
    g.answer(1);
    g.wait(1000);
    const x = [1, 2, 3].map((i) => g.x(i));
    g.host({ t: "pause", on: true });
    expect(m.alarmAt(g.s)).toBeNull();
    g.wait(60_000);
    g.host({ t: "pause", on: false });
    [1, 2, 3].forEach((i) => expect(g.x(i)).toBeCloseTo(x[i - 1]!, 6));
    g.ev({ e: "hostGone", clean: false });
    g.wait(5000);
    g.answer(2);
    expect(g.msgs()).toEqual([expect.objectContaining({ t: "rejected", reason: "closed" })]);
    g.ev({ e: "hostBack" });
    [1, 2, 3].forEach((i) => expect(g.x(i)).toBeCloseTo(x[i - 1]!, 6));
    // the save is older than the answers: the sockets kept them
    const saved = structuredClone(g.s);
    g.wait(2000);
    g.answer(3);
    const soft = ["p1", "p2", "p3"].map((id) => m.soft!(g.s, id)).filter((q): q is Soft => !!q), at = g.x(3), run = g.me(3).run;
    g.s = saved;
    g.ev({ e: "wake", online: ["p1", "p2", "p3"], soft: structuredClone(soft), restarted: false });
    expect(g.x(3)).toBeCloseTo(at, 6);
    expect(g.me(3).run).toEqual(run);
  });
  it("an object that slept over a crossing or the end wakes up without deciding anything: the alarm that woke it tells everybody", () => {
    const g = new G(4);
    g.run();
    g.now += 400_000;
    const r = g.ev({ e: "wake", online: ["p1", "p2", "p3", "p4"], soft: [], restarted: false });
    expect([r.state.phase, r.state.men.p1.done]).toEqual(["open", null]);
    expect(r.alarmAt).toBeLessThan(g.now);
    g.ev({ e: "tick" });
    expect(g.s.phase).toBe("podium");
    expect(g.out).toContainEqual({ to: "views" });
  });
  it("own order of questions, or the quiz's for everybody", () => {
    const order = (shuffle: boolean) => { const g = new G(4, 4, { length: "short", shuffle }); g.run(); return g.s.line.map((id: string) => g.s.men[id].run.deck.join()); };
    expect(new Set(order(true)).size).toBeGreaterThan(1);
    expect(new Set(order(false))).toEqual(new Set(["1,2,3,4,5,6"]));
  });
});

describe("race: the end", () => {
  it("places by the time of the crossing, then by distance; 15 s after the third", () => {
    const g = new G(6, 5);
    g.run();
    for (let k = 0; k < 40 && g.s.phase === "open"; k++) {
      g.wait(3000);
      for (const i of [1, 2, 3]) if (g.s.phase === "open" && g.s.men[`p${i}`].done === null && k % i === 0) g.answer(i, true, 2500);
      const home = Object.values(g.s.men as Record<string, { done: number | null }>).filter((x) => x.done !== null).length;
      if (home >= 3) break;
    }
    const third = [...(Object.values(g.s.men) as { done: number | null }[]).flatMap((x) => x.done ?? [])].sort((a, b) => a - b)[2]!;
    expect(g.v.runners.every((r) => r.place === 0)).toBe(true);
    expect(g.me(1).run!.ask).toBeUndefined();
    g.until(third + RACE_REST_MS - 1);
    expect(g.s.phase).toBe("open");
    g.wait(1);
    expect(g.s.phase).toBe("podium");
    expect(g.v.runners.map((r) => r.id).slice(0, 3)).toEqual(["p1", "p2", "p3"]);
    expect(g.v.runners.map((r) => r.place)).toEqual([1, 2, 3, 4, 4]);
    expect(g.v.podium!.map((r) => [r.id, r.rank])).toEqual([["p1", 1], ["p2", 2], ["p3", 3]]);
    expect(g.v.runners[0]).toMatchObject({ right: g.s.men.p1.run.right });
    // phones hear it after the projector
    expect(g.me(1)).toMatchObject({ held: true, place: 0, time: null, top: [] });
    g.host({ t: "told" });
    expect(g.me(1)).toMatchObject({ place: 1, time: g.s.men.p1.done - g.s.openAt });
    expect(g.me(6).top.map((x) => x.name)).toEqual(["P1", "P2", "P3"]);
    g.host({ t: "next" });
    expect(g.v.awards![0]).toMatchObject({ id: "mostRight", playerId: "p1" });
    // where everybody was does not move on after the end
    const x = g.v.runners[4]!.x;
    g.wait(9000);
    expect(g.v.runners[4]!.x).toBe(x);
  });
  it("one alone: over when home; two: 15 s after the first; the last crossing is still seen", () => {
    const one = new G(1);
    one.run();
    one.wait(90_000);
    expect(one.s.phase).toBe("podium");
    expect(one.s.overAt - one.s.men.p1.done).toBeCloseTo(RACE_AFTER_MS, -1);
    const two = new G(2);
    two.run();
    for (let k = 0; k < 6; k++) two.wait(3000), two.s.phase === "open" && two.s.men.p1.done === null && two.answer(1);
    two.wait(90_000);
    expect(two.s.overAt - two.s.men.p1.done).toBeLessThanOrEqual(RACE_REST_MS + 5);
  });
  it("never longer than 2.5 times the length; the host can stop it; a phone that dies runs on", () => {
    const g = new G(4, 4, { length: "long" });
    g.run();
    g.ev({ e: "leave", playerId: "p2" });
    g.wait(20_000);
    expect(g.x(2)).toBeGreaterThan(20);
    g.wait(400_000);
    expect(g.s.phase).toBe("podium");
    expect(g.s.overAt - g.s.openAt).toBeLessThanOrEqual(2.5 * LENGTHS.long.s * 1000 + 5);
    const h = new G(2);
    h.run();
    h.wait(4000);
    h.answer(2);
    h.wait(4000);
    h.host({ t: "pause", on: true });
    h.wait(9000);
    h.host({ t: "endQuestion" });
    expect(h.v.runners.map((r) => [r.id, r.place])).toEqual([["p2", 1], ["p1", 2]]);
    expect(standings(h.v.runners, h.s.overAt)[0]!.x).toBeCloseTo(h.v.runners[0]!.x, 1);
  });
  it("next heat: back to the lobby with the new line, who has run is known, other questions", () => {
    const g = new G(5, 2);
    g.run();
    const deck = g.s.men.p1.run.deck.join();
    g.wait(5000);
    g.host({ t: "raceAgain", ids: ["p1"] });
    expect(g.s.phase).toBe("open"); // not in the middle
    g.host({ t: "endQuestion" });
    g.host({ t: "raceAgain", ids: ["p1", "p3"] });
    expect(g.v).toMatchObject({ phase: "lobby", line: ["p1", "p3"], ran: { p1: 1, p2: 1 }, runners: [], podium: null, awards: null });
    g.run();
    expect(g.s.men.p1.run.deck.join()).not.toBe(deck);
    expect(Object.keys(g.s.men)).toEqual(["p1", "p3"]);
  });
  it("whoever is removed leaves the lane; without anybody left it is the lobby again", () => {
    const g = new G(3, 2);
    g.run();
    g.host({ t: "kick", playerId: "p1" });
    expect(g.v.runners.map((r) => r.id)).toEqual(["p2"]);
    g.ev({ e: "quit", playerId: "p2" });
    expect(g.s.phase).toBe("lobby");
  });
});
