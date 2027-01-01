import { describe, expect, it } from "vitest";
import { AVATAR_SLOTS, cleanAvatar, formatAvatar, parseAvatar, randomAvatar } from "../../avatar.js";
import type { HostCmd, HostView } from "../../protocol.js";
import { parseQuiz } from "../../quiz/schema.js";
import { seededRng } from "../../teams.js";
import type { RoomEvent } from "../types.js";
import { classic, type ClassicState } from "./reducer.js";

const quiz = (n: number) => {
  const r = parseQuiz({ harre: 1, title: "T", questions: Array.from({ length: n }, () => ({ type: "choice", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b" }] })) });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
};
class Room {
  s: ClassicState;
  now = 1000;
  constructor(players: number, questions: number, settings = {}) {
    this.s = classic.init({ code: "1", quiz: quiz(questions), settings: { introMs: 0, closedMs: 0, ...settings }, now: 0 });
    for (let i = 1; i <= players; i++) this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
    this.host({ t: "start" });
  }
  ev(e: RoomEvent) {
    const r = classic.reduce(this.s, e, this.now);
    this.s = r.state;
    return r;
  }
  host(cmd: HostCmd) {
    return this.ev({ e: "host", cmd });
  }
  until(phase: string) {
    for (let i = 0; i < 9 && this.s.phase !== phase; i++) this.host({ t: "next" });
    expect(this.s.phase).toBe(phase);
    return classic.hostView(this.s) as HostView;
  }
  /** plays one question; right = players answering "a" (in this order, 1 s apart), the rest of `wrong` answer "b" */
  ask(right: number[], wrong: number[] = [], guesses: Record<string, number> = {}) {
    if (this.s.phase === "board") this.host({ t: "next" });
    this.until("open");
    const qid = this.s.quiz.questions[this.s.qi]!.qid;
    const at = this.s.openAt;
    [...right.map((i) => [i, "a"] as const), ...wrong.map((i) => [i, "b"] as const)].forEach(([i, value], k) => {
      this.now = at + 1000 * (k + 1);
      this.ev({ e: "answer", playerId: `p${i}`, qid, value, elapsed: 1000 * (k + 1) });
    });
    for (const [id, band] of Object.entries(guesses)) this.ev({ e: "guess", playerId: id, qid, band });
    if (this.s.phase === "open") this.host({ t: "endQuestion" });
    return this.until("board");
  }
}
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

describe("moments", () => {
  it("a rare one per question, never on two questions in a row, never the same kind twice", () => {
    const r = new Room(9, 9);
    expect(r.ask([1], range(2, 9)).moment).toEqual({ id: "solo", rare: true, playerId: "p1", name: "P1" });
    expect(r.ask([1], range(2, 9)).moment).toBeNull(); // solo again, and right after a rare one
    expect(r.ask([], range(1, 9)).moment).toEqual({ id: "noneRight", rare: true });
    expect(r.ask(range(1, 9)).moment).toMatchObject({ id: "fastest" }); // everybody right, but the last question had its moment
    expect(r.ask(range(1, 9)).moment).toEqual({ id: "allRight", rare: true });
    r.host({ t: "next" });
    expect((classic.hostView(r.s) as HostView).moment).toBeNull();
  });
  it("leadChange names the new sole leader; a hidden board never does", () => {
    const r = new Room(3, 4);
    r.ask([1, 2, 3]);
    expect(r.ask([2, 3], [1]).moment).toEqual({ id: "leadChange", playerId: "p2", name: "P2" });
    const h = new Room(3, 4, { hideBoardLast: 4 });
    h.ask([1, 2, 3]);
    h.ask([1, 2, 3]);
    const v = h.ask([2, 3], [1]);
    expect(v.board!.hidden).toBe(true);
    expect(v.moment?.id).not.toBe("leadChange");
  });
  it("streak: a line from 3 on, a rare scene at 5, 10, 15 only for the first to get there", () => {
    const r = new Room(2, 15);
    const got = range(1, 15).map(() => r.ask([1], [2]).moment);
    expect(got.filter((m) => m?.rare).map((m) => m!.n)).toEqual([5, 10, 15]);
    expect(got[2]).toMatchObject({ id: "streak", n: 3 });
    // somebody else gets to 5 after P1 did: a line, no scene
    const q = new Room(2, 12);
    range(1, 5).forEach(() => q.ask([1], [2]));
    const late = range(1, 7).map(() => q.ask([2], [1]).moment);
    expect(late.filter((m) => m?.id === "streak" && m.rare)).toEqual([]);
  });
  it("a simulated class: one streak scene per mark, no kind of scene twice while another one was possible", () => {
    for (const players of [20, 42]) for (const questions of [8, 15, 30]) {
      const rnd = seededRng(players * questions), r = new Room(players, questions);
      const marks: number[] = [], shown: string[] = [];
      for (let k = 0; k < questions; k++) {
        // now and then nobody, everybody or one pupil alone is right
        const dice = rnd(), ids = range(1, players);
        const right = dice < 0.08 ? [] : dice < 0.16 ? ids : dice < 0.24 ? [2] : ids.filter((i) => i === 1 || rnd() < 0.7);
        const m = r.ask(right, ids.filter((i) => !right.includes(i))).moment;
        if (!m?.rare) continue;
        if (m.id === "streak") marks.push(m.n!);
        const able = [right.length === 1 && "solo", !right.length && "noneRight", right.length === players && "allRight"];
        if (shown.includes(m.id)) for (const other of able) if (other && other !== m.id) expect(shown).toContain(other);
        shown.push(m.id);
      }
      expect(new Set(marks).size).toBe(marks.length);
      expect(marks.every((n) => n % 5 === 0)).toBe(true);
    }
  });

  /** a board with these scores and places before the question, then one more question */
  const stage = (o: { players: number; questions?: number; scores: (i: number) => number; hide?: boolean }) => {
    const r = new Room(o.players, o.questions ?? 6, { hideBoardLast: o.hide ? 5 : 0 });
    r.ask([]);
    r.s.players.forEach((p, i) => (p.score = o.scores(i)));
    [...r.s.players].sort((a, b) => b.score - a.score).forEach((p, i) => (p.boardRank = i + 1));
    r.s.lastMoment = null;
    r.s.lastRare = false;
    return r;
  };
  it("jump: from outside the top 10 into the top 3; from place 10 it is not one", () => {
    const r = stage({ players: 13, scores: (i) => 5000 - i * 20 });
    expect(r.ask([12], range(1, 11)).moment).toEqual({ id: "jump", rare: true, playerId: "p12", name: "P12", n: 1 });
    const q = stage({ players: 13, scores: (i) => 5000 - i * 20 });
    expect(q.ask([10], range(1, 9)).moment?.id).toBe("solo");
  });
  it("lastUp: the last place climbs ten or more, and beats jump and solo", () => {
    const r = stage({ players: 13, scores: (i) => 5000 - i * 20 });
    expect(r.ask([13], range(1, 12)).moment).toEqual({ id: "lastUp", rare: true, playerId: "p13", name: "P13", n: 12 });
  });
  it("close: under 50 points at the last board only, and it beats everything", () => {
    const at = (questions: number) => {
      const r = stage({ players: 13, questions, scores: (i) => (i === 0 ? 9000 : i === 1 ? 8970 : 100 - i) });
      return r.ask([], range(1, 13)).moment;
    };
    expect(at(2)).toEqual({ id: "close", rare: true, playerId: "p1", name: "P1", rivalId: "p2", rival: "P2", n: 30 });
    expect(at(6)).toEqual({ id: "noneRight", rare: true });
  });
  it("nothing about places while the board is hidden", () => {
    for (const [scores, right] of [[(i: number) => 5000 - i * 20, 13], [(i: number) => (i === 0 ? 9000 : i === 1 ? 8970 : 100 - i), 0]] as const) {
      const r = stage({ players: 13, questions: 6, scores, hide: true });
      let seen = 0;
      for (let k = 0; k < 5; k++) {
        const v = r.ask(right ? [right] : [], range(1, 13).filter((i) => i !== right));
        if (!v.board!.hidden) continue;
        seen++;
        expect(["close", "lastUp", "jump", "leadChange"]).not.toContain(v.moment?.id);
      }
      expect(seen).toBeGreaterThan(0);
    }
  });
  it("modes with their own ranking keep quiet about places", () => {
    const r = stage({ players: 13, scores: (i) => 5000 - i * 20 });
    (r.s as { mode: string }).mode = "race";
    expect(r.ask([13], range(1, 12)).moment?.id).toBe("solo");
  });
});

it("the last three boards are hidden unless the teacher chose otherwise", () => {
  const chosen = (settings: object) => new Room(1, 8, settings).s.settings.hideBoardLast;
  expect([chosen({}), chosen({ speed: false }), chosen({ hideBoardLast: 0 }), chosen({ hideBoardLast: 5 }), chosen({ hideBoardBeforeFinal: false })]).toEqual([3, 3, 0, 5, 0]);
});

describe("awards", () => {
  it("at most 6, each person once", () => {
    const r = new Room(12, 6);
    for (let i = 0; i < 6; i++) r.ask(range(1, 12 - i), range(13 - i, 12));
    r.until("podium");
    const a = r.until("awards").awards!;
    expect(a.length).toBeGreaterThanOrEqual(4);
    expect(a.length).toBeLessThanOrEqual(6);
    expect(new Set(a.map((x) => x.playerId)).size).toBe(a.length);
    expect(a[0]!.id).toBe("fastest");
  });
});

describe("class guess", () => {
  it("shows the average next to the real share at reveal, nothing before", () => {
    const r = new Room(4, 1, { closedMs: 1500 });
    r.until("open");
    const at = r.s.openAt;
    r.now = at + 500;
    r.ev({ e: "guess", playerId: "p1", qid: "q1", band: 4 }); // not answered yet: ignored
    expect(r.s.guesses).toEqual({});
    for (const [i, v] of [[1, "a"], [2, "b"], [3, "b"]] as const) r.ev({ e: "answer", playerId: `p${i}`, qid: "q1", value: v, elapsed: 500 });
    r.ev({ e: "guess", playerId: "p1", qid: "q1", band: 4 });
    r.ev({ e: "guess", playerId: "p2", qid: "q1", band: 1 });
    expect(classic.playerView(r.s, "p1")).toMatchObject({ canGuess: true, myGuess: 4, myAnswer: "a" });
    expect(classic.playerView(r.s, "p3")!.myGuess).toBeNull();
    r.host({ t: "endQuestion" });
    expect(JSON.stringify(classic.hostView(r.s))).not.toContain('"avg"');
    expect((r.until("reveal") as HostView).reveal!.guess).toEqual({ avg: 60, real: 25, n: 2 });
  });
  it("off by setting", () => {
    const r = new Room(1, 1, { guess: false });
    r.until("open");
    expect(classic.playerView(r.s, "p1")!.canGuess).toBe(false);
  });
});

it("settings.speed false: every right answer is worth the same", () => {
  const r = new Room(2, 1, { speed: false });
  r.ask([1, 2]);
  expect(r.s.players.map((p) => p.score)).toEqual([1000, 1000]);
});

it("avatar codes: always valid, unknown characters clamp to 0", () => {
  const rnd = seededRng(7);
  for (let i = 0; i < 500; i++) {
    const c = randomAvatar(rnd);
    expect(c).toHaveLength(8);
    expect(cleanAvatar(c)).toBe(c);
  }
  expect(cleanAvatar("9zz7?")).toBe("00070000");
  expect(formatAvatar(parseAvatar("10372041"))).toBe("10372041");
  expect(AVATAR_SLOTS).toHaveLength(8);
});
