/** `pause` in the modes built on questions and in hide-and-seek: the clock stands, nothing is lost, points do not suffer. Duels, race, rope and tea have their own tests. */
import { describe, expect, it } from "vitest";
import type { AnyPlayerView } from "../protocol.js";
import { parseQuiz } from "../quiz/schema.js";
import { modes } from "./index.js";
import type { RoomEvent, Step } from "./types.js";

const quiz = (() => {
  const q = { type: "choice", prompt: "?", timeSec: 20, choices: [{ text: "a", correct: true }, { text: "b" }] };
  const r = parseQuiz({ harre: 1, title: "T", questions: [{ ...q, points: "double" }, q] });
  if (!r.ok) throw new Error("quiz");
  return r.quiz;
})();
class Room {
  s: any; // eslint-disable-line @typescript-eslint/no-explicit-any
  now = 1_000_000;
  last!: Step<unknown>;
  constructor(public mode: string, settings: object = {}) {
    this.s = modes[mode]!.init({ code: "123456", quiz, settings: { introMs: 3000, closedMs: 1500, count: 2, ...settings }, now: this.now });
    for (const i of [0, 1, 2, 3]) this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
  }
  ev(e: RoomEvent, dt = 0) {
    this.now += dt;
    this.last = modes[this.mode]!.reduce(this.s, e, this.now);
    this.s = this.last.state;
    return this.last;
  }
  cmd(cmd: object, dt = 0) { return this.ev({ e: "host", cmd } as RoomEvent, dt); }
  pause(on: boolean, dt = 0) { return this.cmd({ t: "pause", on }, dt); }
  view(id = "p0") { return modes[this.mode]!.playerView(this.s, id) as AnyPlayerView & { pausedAt?: number }; }
  get host() { return modes[this.mode]!.hostView(this.s) as unknown as { phase: string; pausedAt: number | null }; }
  get due() { return modes[this.mode]!.alarmAt(this.s); }
  /** the alarm rings */
  alarm() { this.now = Math.max(this.now, this.due!); return this.ev({ e: "tick" }); }
  to(phase: string) { for (let i = 0; i < 9 && this.s.phase !== phase; i++) this.alarm(); expect(this.s.phase).toBe(phase); return this; }
  answer(id: string, elapsed: number) { return this.ev({ e: "answer", playerId: id, qid: this.s.quiz.questions[this.s.qi].qid, value: "a", elapsed }); }
  why() { const o = this.last.out[0]; return o && "msg" in o && o.msg.t === "rejected" ? o.msg.reason : null; }
}
/** stops, tries everything that must not happen, and goes on: the alarm is as far away as before */
function still(r: Room, ms: number) {
  const left = r.due! - r.now, phase = r.s.phase;
  r.pause(true);
  expect(r.host.pausedAt).toBe(r.now);
  expect(r.view().pausedAt).toBe(r.now);
  expect([r.last.alarmAt, r.last.hardAlarmAt ?? null, r.due]).toEqual([null, null, null]);
  r.pause(true, 10); // a second press changes nothing
  r.ev({ e: "tick" }, ms - 10);
  r.cmd({ t: "next" });
  expect(r.s.phase).toBe(phase);
  r.pause(false);
  expect([r.host.pausedAt, r.view().pausedAt ?? null]).toEqual([null, null]);
  expect(r.due! - r.now).toBe(left);
}

for (const mode of ["classic", "team"])
  describe(mode, () => {
    for (const phase of ["boost", "intro", "open", "closed"])
      it(`stands still in ${phase}, twice in a row, and over a projector that went away`, () => {
        const r = new Room(mode);
        r.cmd({ t: "start" });
        r.to(phase);
        r.now += 200;
        still(r, 90_000);
        still(r, 5000);
        const left = r.due! - r.now;
        r.pause(true);
        r.ev({ e: "hostGone", clean: false }, 4000);
        expect(r.last.alarmAt).toBe(r.now + 600_000); // only the end of a room without a projector
        // the object slept meanwhile: everything is in the saved state
        r.s = JSON.parse(JSON.stringify(r.s));
        r.ev({ e: "wake", online: ["p0", "p1", "p2", "p3"], soft: [], restarted: false });
        r.ev({ e: "hostBack" }, 30_000);
        expect(r.host.pausedAt).not.toBeNull();
        expect(r.due).toBeNull();
        r.pause(false, 7000);
        expect(r.due! - r.now).toBe(left);
      });

    it("the points are the same with and without a pause, and no answer is taken while it lasts", () => {
      const play = (stop: boolean) => {
        const r = new Room(mode);
        r.cmd({ t: "start" });
        r.to("open");
        r.now = r.s.openAt + 2000;
        r.answer("p0", 2000);
        if (stop) {
          r.pause(true);
          r.answer("p1", 2000);
          expect(r.why()).toBe("closed");
          r.pause(false, 120_000);
        }
        r.now += 4000;
        r.answer("p1", 6000);
        r.alarm();
        expect(r.s.phase).toBe("closed");
        return r.s.players.map((p: { score: number }) => p.score);
      };
      expect(play(true)).toEqual(play(false));
      expect(play(true)[1]).toBeGreaterThan(0);
    });

    it("everybody else leaves during a pause: the question closes when it goes on, not before", () => {
      const r = new Room(mode);
      r.cmd({ t: "start" });
      r.to("open");
      r.now = r.s.openAt + 1000;
      r.answer("p0", 1000);
      r.pause(true);
      for (const id of ["p1", "p2", "p3"]) r.ev({ e: "leave", playerId: id });
      expect(r.s.phase).toBe("open");
      r.pause(false, 1000);
      expect(r.s.phase).toBe("closed");
    });

    it("the question can be ended or dropped out of a pause; a step without a clock has none", () => {
      for (const [t, phase] of [["endQuestion", "closed"], ["skip", "intro"]] as const) {
        const r = new Room(mode);
        r.cmd({ t: "start" });
        r.to("open");
        r.pause(true);
        r.cmd({ t }, 9000);
        expect(r.s).toMatchObject({ phase, pausedAt: null, phaseAt: r.now });
      }
      const r = new Room(mode, { introMs: 0 });
      r.pause(true);
      expect(r.host.pausedAt).toBeNull();
      r.cmd({ t: "start" });
      r.to("intro"); // waits for the host
      r.pause(true);
      expect(r.host.pausedAt).toBeNull();
    });
  });

describe("picker", () => {
  it("hiding: nobody hides or is sought, what was chosen stays", () => {
    const r = new Room("picker");
    r.cmd({ t: "start" });
    r.ev({ e: "hide", playerId: "p0", spot: 2 });
    for (let i = 0; i < 2; i++) {
      r.pause(true, 100);
      expect(r.view()).toMatchObject({ pausedAt: r.now, mine: 2 });
      r.ev({ e: "hide", playerId: "p0", spot: 3 });
      r.cmd({ t: "seek", history: { recent: [], last: [] } });
      expect(r.s.phase).toBe("hiding");
      r.pause(false, 50_000);
      expect(r.view()).toMatchObject({ mine: 2 });
    }
    r.ev({ e: "hide", playerId: "p0", spot: 3 });
    expect(r.view()).toMatchObject({ mine: 3 });
  });
  it("seeking: the seeker stands, twice in a row, and over a new line of the projector", () => {
    const r = new Room("picker");
    r.cmd({ t: "start" });
    for (const i of [0, 1, 2]) r.ev({ e: "hide", playerId: `p${i}`, spot: i });
    r.cmd({ t: "seek", history: { recent: [], last: [] } });
    const caught = r.s.caught, at = r.s.seekAt - r.now;
    r.now += 3000;
    still(r, 60_000);
    still(r, 500);
    r.pause(true);
    r.ev({ e: "hostGone", clean: false });
    r.s = JSON.parse(JSON.stringify(r.s));
    r.ev({ e: "hostBack" }, 20_000);
    expect(r.host.pausedAt).not.toBeNull();
    r.pause(false);
    expect(r.s.seekAt - r.now).toBe(at - 3000);
    r.alarm();
    expect(r.s).toMatchObject({ phase: "caught", caught });
  });
  it("a manual seeker who waits for a pick has no clock", () => {
    const r = new Room("picker", { seeker: "manual" });
    r.cmd({ t: "start" });
    r.ev({ e: "hide", playerId: "p0", spot: 1 });
    r.cmd({ t: "seek", history: { recent: [], last: [] } });
    r.pause(true);
    expect(r.host.pausedAt).toBeNull();
    r.cmd({ t: "seekPick", slot: 0 });
    still(r, 8000);
  });
});

for (const mode of ["tug", "race"])
  it(`${mode}: the opening can be stopped too`, () => {
    const r = new Room(mode);
    if (mode === "race") r.cmd({ t: "raceLine", ids: ["p0", "p1"] });
    r.cmd({ t: "start" });
    expect(r.s.phase).toBe("intro");
    const len = r.s.closesAt - r.s.openAt;
    r.now += 1000;
    still(r, 30_000);
    still(r, 700);
    r.alarm();
    expect(r.s.phase).toBe("open");
    expect(r.s.closesAt - r.s.openAt).toBe(len);
  });
