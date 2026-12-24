/** The projector goes and comes back, rooms close, players leave: the same in every mode (host.ts). */
import { describe, expect, it } from "vitest";
import type { AnyPlayerView, HostView, PlayerView } from "../protocol.js";
import { parseQuiz } from "../quiz/schema.js";
import { HOST_LEFT_MS, HOST_LOST_MS, canSwitch, missingTeams, modes, splitPeople } from "./index.js";
import type { RoomEvent, Step } from "./types.js";

const CHOICE = { type: "choice", prompt: "?", timeSec: 20, choices: [{ text: "a", correct: true }, { text: "b" }] };
const quizOf = (n: number, q: object = CHOICE) => {
  const r = parseQuiz({ harre: 1, title: "T", questions: Array.from({ length: n }, () => q) });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
};
class Room {
  s: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  now = 1_000_000;
  last!: Step<unknown>;
  constructor(public mode: string, n: number, settings: object = {}, quiz = quizOf(3)) {
    this.s = modes[mode]!.init({ code: "123456", quiz, settings: { ...settings }, now: this.now });
    for (let i = 0; i < n; i++) this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
  }
  ev(e: RoomEvent, dt = 0) {
    this.now += dt;
    this.last = modes[this.mode]!.reduce(this.s, e, this.now);
    this.s = this.last.state;
    return this.last;
  }
  cmd(cmd: object, dt = 0) { return this.ev({ e: "host", cmd } as RoomEvent, dt); }
  view(id = "p0") { return modes[this.mode]!.playerView(this.s, id) as AnyPlayerView | null; }
  get host() { return modes[this.mode]!.hostView(this.s) as HostView; }
  /** what the shell does with its one alarm */
  alarm() {
    const at = (this.last.hardAlarmAt !== undefined ? this.last.hardAlarmAt : this.last.alarmAt)!;
    this.now = Math.max(this.now, at);
    return this.ev({ e: "tick" });
  }
  answer(id: string, value = "a") { return this.ev({ e: "answer", playerId: id, qid: this.s.quiz.questions[this.s.qi].qid, value, elapsed: 500 }); }
}

describe("the projector is away", () => {
  for (const mode of Object.keys(modes))
    it(`${mode}: closed page ends the room after a minute, a lost line after ten; back in time it goes on`, () => {
      for (const [clean, ms] of [[true, HOST_LEFT_MS], [false, HOST_LOST_MS]] as const) {
        const r = new Room(mode, 2);
        r.ev({ e: "hostGone", clean });
        expect(r.view()).toMatchObject({ away: true });
        expect(r.last.alarmAt).toBe(r.now + ms);
        r.ev({ e: "tick" }, ms - 1);
        expect(r.s.phase).toBe("lobby");
        r.ev({ e: "hostBack" });
        expect(r.view()).not.toHaveProperty("away");
        r.ev({ e: "tick" }, ms);
        expect(r.s.phase).toBe("lobby");
        r.ev({ e: "hostGone", clean });
        r.alarm();
        expect(r.s.phase).toBe("ended");
        expect(r.view()).toMatchObject({ shut: true });
        expect(r.view()).not.toHaveProperty("away");
        expect(canSwitch(r.s)).toBe(false);
        expect(r.last.alarmAt).toBeNull();
      }
    });

  it("an open question stands still: answers count, the clock goes on where it stopped", () => {
    const r = new Room("classic", 3, { introMs: 0, closedMs: 1000 });
    r.cmd({ t: "start" });
    r.cmd({ t: "next" });
    r.now = r.s.openAt + 5000;
    const { openAt, closesAt } = r.s;
    r.ev({ e: "hostGone", clean: false });
    r.ev({ e: "tick" }, 60_000);
    expect(r.s.phase).toBe("open");
    r.answer("p0");
    expect(r.s.answers.p0).toMatchObject({ correct: true });
    r.ev({ e: "hostBack" }, 60_000);
    expect([r.s.openAt - openAt, r.s.closesAt - closesAt]).toEqual([120_000, 120_000]);
    // p1 needed 5 s before and 1 s after: worth what 6 s are worth, not 126 s and not 0.5 s
    r.now += 1000;
    r.answer("p1");
    expect(r.s.answers.p1.elapsed).toBeGreaterThan(5000);
    expect(r.s.answers.p1.elapsed).toBeLessThanOrEqual(6000);
    r.alarm();
    expect(r.s.phase).toBe("closed");
  });

  for (const mode of ["classic", "team", "race"])
    it(`${mode}: everybody has answered while it is away: the question closes when it is back`, () => {
      const r = new Room(mode, 2, { introMs: 0, closedMs: 1000, count: 2 });
      r.cmd({ t: "start" });
      r.cmd({ t: "next" });
      r.now = r.s.openAt + 500;
      r.answer("p0");
      r.ev({ e: "hostGone", clean: false }, 500);
      r.answer("p1");
      r.ev({ e: "tick" }, 5000);
      expect(r.s.phase).toBe("open");
      expect(r.view("p1")).toMatchObject({ answered: true });
      r.ev({ e: "hostBack" }, 1000);
      r.alarm();
      expect([r.s.phase, r.s.phaseAt]).toEqual(["closed", r.now]);
    });

  it("nothing is revealed to an empty wall, and a kick, a quit or a join while away do not start the clock", () => {
    const r = new Room("classic", 3, { introMs: 3000, closedMs: 1000 });
    r.cmd({ t: "start" });
    r.ev({ e: "hostGone", clean: true }, 1000);
    r.ev({ e: "quit", playerId: "p2" }, 20_000);
    r.ev({ e: "join", name: "Muộn", newId: "p9", newToken: "t9" }, 1000);
    r.ev({ e: "tick" }, 1000);
    expect(r.s.phase).toBe("intro");
    r.ev({ e: "hostBack" }, 1000);
    r.ev({ e: "tick" }, 1999);
    expect(r.s.phase).toBe("intro");
    r.ev({ e: "tick" }, 1);
    expect(r.s.phase).toBe("open");
  });

  it("a goodbye after a lost line shortens the wait, a second loss never lengthens it", () => {
    const r = new Room("poll", 1);
    r.ev({ e: "hostGone", clean: false });
    r.ev({ e: "hostGone", clean: true }, 1000);
    expect(r.s.away.endAt).toBe(r.now + HOST_LEFT_MS);
    r.ev({ e: "hostGone", clean: false }, 1000);
    expect(r.s.away.endAt).toBe(r.now - 1000 + HOST_LEFT_MS);
  });
});

describe("leaving", () => {
  for (const mode of Object.keys(modes))
    it(`${mode}: who leaves is gone, not offline, and may come back as somebody new`, () => {
      const r = new Room(mode, 3);
      r.ev({ e: "quit", playerId: "p1" });
      expect(r.host.players.map((p) => p.id)).toEqual(["p0", "p2"]);
      expect(r.s.banned).toEqual([]);
      expect(JSON.stringify(r.last.out)).not.toContain('"kicked"');
      r.ev({ e: "join", name: "P1", token: "t1", newId: "n1", newToken: "nt" });
      expect(r.host.players).toHaveLength(3);
    });

  it("the last one the class waits for leaves: the question closes", () => {
    const r = new Room("classic", 2, { introMs: 0 });
    r.cmd({ t: "start" });
    r.cmd({ t: "next" });
    r.now = r.s.openAt + 500;
    r.answer("p0");
    r.ev({ e: "quit", playerId: "p1" });
    expect(r.s.phase).toBe("closed");
  });
});

describe("a battle of teams needs two teams that can answer", () => {
  const started = (r: Room) => (r.cmd({ t: "start" }), r.s.phase !== "lobby");
  it("one phone per team, one phone: refused; the second team makes it start", () => {
    const r = new Room("team", 2, { count: 2, device: "team" });
    r.ev({ e: "team", playerId: "p0", team: 0 });
    expect(missingTeams((r.host as any).teams)).toBe(1); // eslint-disable-line @typescript-eslint/no-explicit-any
    expect(started(r)).toBe(false);
    r.ev({ e: "team", playerId: "p1", team: 1 });
    expect(started(r)).toBe(true);
  });
  it("everybody moved into one team, or the only phone of a team gone: refused", () => {
    const r = new Room("team", 2, { count: 2 });
    const to = r.s.teamOf.p0;
    r.cmd({ t: "teamMove", playerId: "p1", team: to });
    expect(started(r)).toBe(false);
    r.cmd({ t: "teamMove", playerId: "p1", team: 1 - to });
    r.ev({ e: "leave", playerId: "p1" });
    expect(started(r)).toBe(false);
    r.ev({ e: "join", name: "P1", token: "t1", newId: "x", newToken: "x" });
    expect(started(r)).toBe(true);
  });
});

describe("splitting", () => {
  const params = { who: "all", ids: [], n: 1, by: "count", value: 2, manual: [], seed: 7 };
  it("more than 60 to a group works", () => {
    const r = new Room("split", 150);
    r.cmd({ t: "split", params: { ...params, by: "size", value: 75 } });
    expect((r.host as any).teams.map((x: { ids: string[] }) => x.ids.length)).toEqual([75, 75]); // eslint-disable-line @typescript-eslint/no-explicit-any
  });
  it("ticked people who left are not counted; under two people nothing is split, and no group is ever empty", () => {
    const r = new Room("split", 2);
    r.cmd({ t: "split", params: { ...params, who: "some", ids: ["p0", "gone", "gone2"], value: 3 } });
    expect(r.s.phase).toBe("lobby");
    r.cmd({ t: "split", params: { ...params, who: "some", ids: ["p0", "p1", "gone"], value: 3 } });
    expect(r.s.teams.every((x: { ids: string[] }) => x.ids.length === 1)).toBe(true);
    expect(splitPeople([], params as never).teams.flatMap((x) => x.ids)).toEqual([]);
  });
});

describe("game options change the game", () => {
  it("partial: a checkbox answer that is half right earns points only with it", () => {
    const q = { type: "multi", prompt: "?", choices: [{ text: "a", correct: true }, { text: "b", correct: true }, { text: "c" }] };
    const points = (partial: boolean) => {
      const r = new Room("classic", 1, { introMs: 0 }, quizOf(1, q));
      r.cmd({ t: "settings", settings: { partial } });
      r.cmd({ t: "start" });
      r.cmd({ t: "next" });
      r.now = r.s.openAt + 500;
      r.ev({ e: "answer", playerId: "p0", qid: "q1", value: ["a"], elapsed: 500 });
      return r.s.players[0].score;
    };
    expect(points(false)).toBe(0);
    expect(points(true)).toBeGreaterThan(300);
  });
  it("ignoreDiacritics, lateJoin, introMs and closedMs", () => {
    const r = new Room("classic", 1, {}, quizOf(1, { type: "text", prompt: "?", accept: ["Huế"] }));
    r.cmd({ t: "settings", settings: { ignoreDiacritics: true, lateJoin: false, introMs: 0, closedMs: 0 } });
    r.cmd({ t: "start" });
    r.ev({ e: "tick" }, 60_000);
    expect(r.s.phase).toBe("intro");
    r.ev({ e: "join", name: "Muộn", newId: "p9", newToken: "t9" });
    expect(r.last.out[0]).toMatchObject({ msg: { t: "error", code: "started" } });
    r.cmd({ t: "next" });
    r.now = r.s.openAt + 500;
    r.answer("p0", "hue");
    expect(r.s.answers.p0.correct).toBe(true);
    r.ev({ e: "tick" }, 60_000);
    expect(r.s.phase).toBe("closed");
  });
});

it("the flame: from three in a row, for every place on the board, with what it was before; never on a hidden board", () => {
  const r = new Room("classic", 12, { introMs: 0 }, quizOf(8));
  const play = (wrong: string[]) => {
    r.cmd({ t: r.s.phase === "lobby" ? "start" : "next" });
    r.cmd({ t: "next" });
    r.now = r.s.openAt + 500;
    for (const p of r.s.players) r.answer(p.id, wrong.includes(p.id) ? "b" : "a");
    r.cmd({ t: "next" });
    r.cmd({ t: "next" });
    const b = r.host.board!;
    return Object.fromEntries([...b.top, ...b.rest].map((x) => [x.id, [x.streak, x.was]]));
  };
  play([]); // everybody has one, so p11 (last to join) stands at 12
  let f = play([]);
  expect(f.p11).toEqual([undefined, undefined]);
  f = play([]);
  expect(r.host.board!.rest).toHaveLength(7);
  expect(f.p11).toEqual([3, 2]);
  f = play(["p11"]);
  expect([f.p11, f.p0]).toEqual([[0, 3], [4, 3]]);
  f = play([]);
  expect(f.p11).toEqual([undefined, undefined]);
  r.cmd({ t: "settings", settings: { hideBoardLast: 3 } });
  play([]);
  expect(r.host.board).toMatchObject({ hidden: true, top: [], rest: [] });
  expect((r.view() as PlayerView).you!.streak).toBe(6);
});
