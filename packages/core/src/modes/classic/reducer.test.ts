import { describe, expect, it } from "vitest";
import sample from "../../quiz/samples/sample-vi.json" with { type: "json" };
import { parseQuiz } from "../../quiz/schema.js";
import type { HostCmd, PlayerView, ServerMsg } from "../../protocol.js";
import type { Out, RoomEvent } from "../types.js";
import { classic, OPEN_LEAD_MS, type ClassicState } from "./reducer.js";

const quiz = (() => {
  const r = parseQuiz(sample);
  if (!r.ok) throw new Error("sample");
  return r.quiz;
})();

class Room {
  s: ClassicState;
  now = 1_000_000;
  out: Out[] = [];
  alarm: number | null = null;
  constructor(settings = {}) {
    this.s = classic.init({ code: "123456", quiz, settings, now: this.now });
  }
  ev(e: RoomEvent, dt = 0) {
    this.now += dt;
    const r = classic.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    this.alarm = r.alarmAt;
    return r;
  }
  host(cmd: HostCmd, dt = 0) {
    return this.ev({ e: "host", cmd }, dt);
  }
  join(name: string, token?: string) {
    const id = `p${this.s.players.length + 1}`;
    this.ev({ e: "join", name, token, newId: id, newToken: `tok-${id}` });
    const w = this.out.find((o) => "msg" in o && o.msg.t === "welcome");
    return w && "msg" in w && w.msg.t === "welcome" ? (w.msg as Extract<ServerMsg, { t: "welcome" }> & { view: PlayerView }) : null;
  }
  msgs(): ServerMsg[] {
    return this.out.flatMap((o) => ("msg" in o ? [o.msg] : []));
  }
  /** advance to the open phase of the current question */
  open() {
    if (this.s.phase === "boost") this.host({ t: "next" });
    this.host({ t: "next" });
    expect(this.s.phase).toBe("open");
    this.now = this.s.openAt;
  }
}

describe("classic reducer", () => {
  it("full flow over the sample with late join, streak and explain", () => {
    const r = new Room();
    r.join("An");
    r.join("Bình");
    expect(r.join("an")?.view.me.name).toBe("an 2");
    r.host({ t: "start" });
    expect(r.s.phase).toBe("intro");
    // q1 is info: next goes straight to q2 intro
    r.host({ t: "next" });
    expect(r.s.qi).toBe(1);
    r.open();
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "a", elapsed: 1000 }, 1000);
    expect(r.msgs()).toContainEqual({ t: "locked", qid: "q2" });
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "b", elapsed: 1000 });
    expect(r.msgs()).toContainEqual({ t: "rejected", qid: "q2", reason: "dup" });
    r.ev({ e: "answer", playerId: "p2", qid: "q2", value: "b", elapsed: 1000 });
    r.ev({ e: "answer", playerId: "p3", qid: "q2", value: "a", elapsed: 1000 });
    expect(r.s.phase).toBe("closed"); // everyone answered
    expect(r.s.players[0]!.score).toBe(975);
    r.host({ t: "next" });
    expect(r.s.phase).toBe("reveal");
    expect(classic.hostView(r.s).reveal?.correct).toEqual(["a"]);
    r.host({ t: "next" });
    expect(r.s.phase).toBe("explain");
    r.host({ t: "next" });
    expect(r.s.phase).toBe("board");
    const you = r.msgs().filter((m) => m.t === "you");
    expect(you).toHaveLength(3);
    expect(you[0]).toMatchObject({ t: "you", correct: true, points: 975, rank: 1 });
    // late joiner enters at the next question
    const late = r.join("Muộn");
    expect(late?.view.eligible).toBe(false);
    r.host({ t: "next" }); // q3 intro
    expect(r.s.qi).toBe(2);
    r.open();
    r.ev({ e: "answer", playerId: "p4", qid: "q3", value: "ha noi", elapsed: 0 });
    expect(r.s.answers.p4?.correct).toBe(true);
  });

  it("streak bonus from the 3rd correct answer and reset", () => {
    const r = new Room({ introMs: 0 });
    r.join("A");
    r.host({ t: "start" });
    const answerFor: Record<string, unknown> = { q2: "a", q3: "Hà Nội", q4: ["a", "c"], q5: "a" };
    const gains: number[] = [];
    while (r.s.phase !== "podium") {
      const qq = quiz.questions[r.s.qi]!;
      if (qq.type === "info") {
        r.host({ t: "next" });
        continue;
      }
      r.open();
      const v = (answerFor[qq.qid] ?? "z") as string;
      r.ev({ e: "answer", playerId: "p1", qid: qq.qid, value: v, elapsed: 0 });
      if (r.s.phase === "open") r.host({ t: "endQuestion" });
      gains.push(r.s.players[0]!.you!.points);
      while (r.s.phase !== "board") r.host({ t: "next" });
      r.host({ t: "next" });
    }
    // q2 1000, q3 1000, q4 1000+100, q5 double 2000+200, q6 wrong 0 (streak reset), q7 wrong ("z"), q8 wrong
    expect(gains).toEqual([1000, 1000, 1100, 2200, 0, 0, 0]);
    expect(r.s.players[0]!.bestStreak).toBe(4);
    r.host({ t: "next" });
    expect(r.s.phase).toBe("awards");
    expect(classic.hostView(r.s).awards?.map((a) => a.id)).toEqual(["fastest", "streak", "accurate"]);
    r.host({ t: "next" });
    expect(r.s.phase).toBe("ended");
  });

  it("late answer, elapsed clamp, alarms", () => {
    const r = new Room();
    r.join("A");
    r.join("B");
    r.host({ t: "start" });
    r.host({ t: "next" }); // q2 intro
    expect(r.alarm).toBe(r.now + 3000); // auto-open after introMs
    r.ev({ e: "tick" }, 3000);
    expect(r.s.phase).toBe("open");
    expect(r.s.openAt).toBe(r.now + OPEN_LEAD_MS);
    expect(r.alarm).toBe(r.s.closeAt);
    // cheater claims 0 ms after 5 s
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "a", elapsed: 0 }, OPEN_LEAD_MS + 5000);
    expect(r.s.answers.p1!.elapsed).toBe(5000 - 200 - 300);
    // B answers after closesAt + grace → late (still open because closeAt uses max rtt)
    r.now = r.s.closesAt + 1000;
    r.ev({ e: "answer", playerId: "p2", qid: "q2", value: "a", elapsed: 100 });
    expect(r.msgs()).toContainEqual({ t: "rejected", qid: "q2", reason: "late" });
    r.ev({ e: "tick" }, 0);
    expect(r.s.phase).toBe("closed");
    expect(r.alarm).toBe(r.now + 1500);
    r.ev({ e: "tick" }, 1500);
    expect(r.s.phase).toBe("reveal");
    expect(r.alarm).toBeNull();
  });

  it("progress throttled to 4/s with a flush alarm", () => {
    const r = new Room();
    for (const n of ["A", "B", "C"]) r.join(n);
    r.host({ t: "start" });
    r.host({ t: "next" });
    r.open();
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "a", elapsed: 0 }, 10);
    expect(r.msgs().filter((m) => m.t === "progress")).toHaveLength(1);
    r.ev({ e: "answer", playerId: "p2", qid: "q2", value: "a", elapsed: 0 }, 10);
    expect(r.msgs().filter((m) => m.t === "progress")).toHaveLength(0);
    expect(r.alarm).toBe(r.s.progressSentAt + 250);
    r.ev({ e: "tick" }, 240);
    expect(r.msgs()).toContainEqual({ t: "progress", answered: 2, connected: 3 });
  });

  it("rejoin keeps score and locked state; disconnect closes when rest answered", () => {
    const r = new Room();
    r.join("A");
    r.join("B");
    r.host({ t: "start" });
    r.host({ t: "next" });
    r.open();
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "a", elapsed: 0 });
    r.ev({ e: "leave", playerId: "p1" });
    const back = r.join("whatever", "tok-p1");
    expect(back?.playerId).toBe("p1");
    expect(back?.view.answered).toBe(true);
    expect(back?.view.me.name).toBe("A");
    r.ev({ e: "leave", playerId: "p2" });
    expect(r.s.phase).toBe("closed");
  });

  it("lock, kick (banned token), cap, name errors", () => {
    const r = new Room();
    r.join("A");
    r.host({ t: "kick", playerId: "p1" });
    expect(r.out).toContainEqual({ to: { player: "p1" }, msg: { t: "kicked" }, close: true });
    r.join("A", "tok-p1");
    expect(r.msgs()).toContainEqual({ t: "error", code: "kicked" });
    r.join("   \u0000 ");
    expect(r.msgs()).toContainEqual({ t: "error", code: "name" });
    r.host({ t: "lockRoom", on: true });
    r.join("C");
    expect(r.msgs()).toContainEqual({ t: "error", code: "locked" });
    r.host({ t: "lockRoom", on: false });
    for (let i = 0; i < 210; i++) r.ev({ e: "join", name: `Học sinh ${i}`, newId: `x${i}`, newToken: `t${i}` });
    expect(r.s.players).toHaveLength(200);
    expect(r.msgs()).toContainEqual({ t: "error", code: "full" });
  });

  it("hideBoardLast hides board and ranks for the last 3 questions; never mode sends no result", () => {
    const r = new Room({ hideBoardLast: 3, phoneResult: "never" });
    r.join("A");
    r.host({ t: "start" });
    r.s.qi = 6; // q7 intro
    r.open();
    r.host({ t: "endQuestion" });
    r.host({ t: "next" });
    r.host({ t: "next" });
    expect(r.s.phase).toBe("board");
    expect(classic.hostView(r.s).board).toMatchObject({ hidden: true, top: [] });
    expect(r.msgs().filter((m) => m.t === "you")).toHaveLength(0);
    expect(classic.playerView(r.s, "p1")?.you).toBeNull();
  });

  it("no correctness in any view or message before reveal", () => {
    const r = new Room();
    r.join("A");
    r.join("B");
    const seen: string[] = [];
    const check = () => {
      const blob = JSON.stringify([r.msgs(), classic.hostView(r.s), classic.playerView(r.s, "p1")]);
      if (["lobby", "intro", "open", "closed"].includes(r.s.phase)) {
        expect(blob).not.toMatch(/"correct"|"accept"/);
      }
      seen.push(r.s.phase);
    };
    r.host({ t: "start" });
    check();
    r.host({ t: "next" });
    check();
    r.open();
    check();
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "a", elapsed: 0 });
    check();
    r.ev({ e: "answer", playerId: "p2", qid: "q2", value: "b", elapsed: 0 });
    check();
    expect(seen).toContain("closed");
  });
  it("phones never get prompt, choice text, images or body (screen split), for every question type", () => {
    const r = new Room({ introMs: 0 });
    r.join("A");
    r.host({ t: "start" });
    const seenTypes = new Set<string>();
    for (let qi = 0; qi < quiz.questions.length; qi++) {
      const qq = quiz.questions[qi]!;
      // jump the reducer to each question's intro/open and inspect what the phone would get
      r.s.qi = qi;
      for (const phase of ["intro", "open", "closed"] as const) {
        r.s.phase = phase;
        const v = classic.playerView(r.s, "p1")!;
        const blob = JSON.stringify(v);
        if (qq.prompt.length > 3) expect(blob).not.toContain(qq.prompt.slice(0, 12));
        if (qq.type === "choice" || qq.type === "multi") {
          for (const c of qq.choices) if (c.text.length > 3) expect(blob).not.toContain(c.text);
          expect(v.question!.choices).toHaveLength(qq.choices.length);
        }
        expect(v.question!.media).toBeNull();
        expect(v.question!.prompt).toBe("");
        seenTypes.add(qq.type);
      }
    }
    expect([...seenTypes].sort()).toEqual(["choice", "info", "multi", "text"]);
  });

  it("30 s offline mid-question: rejoin keeps score, name and locked answer; the question can close without them", () => {
    const r = new Room({ introMs: 0, closedMs: 0 });
    r.join("A");
    r.join("B");
    r.join("C");
    r.host({ t: "start" });
    r.host({ t: "next" }); // q2 intro
    r.open();
    r.ev({ e: "answer", playerId: "p1", qid: "q2", value: "a", elapsed: 500 });
    r.ev({ e: "leave", playerId: "p1" });
    r.ev({ e: "answer", playerId: "p2", qid: "q2", value: "a", elapsed: 600 }, 5_000);
    r.ev({ e: "tick" }, 25_000); // 30 s of silence for p1, past closesAt
    expect(["closed", "reveal"]).toContain(r.s.phase);
    const p1Before = r.s.players.find((p) => p.id === "p1")!;
    const back = r.join("anything", "tok-p1");
    expect(back?.playerId).toBe("p1");
    expect(back?.view.me.name).toBe("A");
    expect(r.s.players.find((p) => p.id === "p1")!.score).toBe(p1Before.score);
    expect(r.s.players.filter((p) => p.name === "A")).toHaveLength(1);
  });
});
