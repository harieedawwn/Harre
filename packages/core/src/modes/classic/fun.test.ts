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
  it("one per board, most surprising first, never the same kind twice in a row", () => {
    const r = new Room(9, 9);
    expect(r.ask([1], range(2, 9)).moment).toEqual({ id: "solo", playerId: "p1", name: "P1" });
    expect(r.ask([1], range(2, 9)).moment).toBeNull(); // solo again: skipped, nothing else happened
    expect(r.ask([], range(1, 9)).moment).toEqual({ id: "noneRight" });
    expect(r.ask(range(1, 9)).moment).toEqual({ id: "allRight" });
    expect(r.ask([2, 3], [1]).moment).toMatchObject({ id: "fastest", name: "P2", n: 1000 });
    r.host({ t: "next" });
    expect((classic.hostView(r.s) as HostView).moment).toBeNull();
  });
  it("leadChange names the new sole leader; a hidden board never does", () => {
    for (const hide of [false, true]) {
      const r = new Room(3, 2, { hideBoardLast: hide ? 3 : 0 });
      r.ask([1, 2, 3]);
      const m = r.ask([2, 3], [1]).moment;
      if (hide) expect(m?.id).not.toBe("leadChange");
      else expect(m).toEqual({ id: "leadChange", playerId: "p2", name: "P2" });
    }
  });
  it("streak at 5", () => {
    const r = new Room(2, 5);
    let m;
    for (let i = 0; i < 5; i++) m = r.ask([1], [2]).moment;
    expect(m).toEqual({ id: "streak", playerId: "p1", name: "P1", n: 5 });
  });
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
