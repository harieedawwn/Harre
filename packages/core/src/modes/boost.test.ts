/** ×2 ×3 ×4 cards, hidden boards and quiz themes (docs/spec/protocol.md "Classic phases", quiz-format.md "theme"). */
import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { BOOST_MS, ServerMsg, upgradeSettings, type HostCmd, type HostView, type PlayerView } from "../protocol.js";
import { quizToInput } from "../quiz/export.js";
import { importJsonText, importZip } from "../quiz/import.js";
import { parseQuiz, type PointsMode } from "../quiz/schema.js";
import { judge } from "../scoring.js";
import { resolveTheme, THEME_COLORS } from "../theme.js";
import { modes } from "./index.js";
import { stride } from "./race/reducer.js";
import { pull } from "./tug/reducer.js";
import type { Mode, Out, RoomEvent } from "./types.js";

const quizOf = (points: PointsMode[], extra = {}) => {
  const r = parseQuiz({ harre: 1, title: "T", ...extra, questions: points.map((p, i) => ({ type: "choice", prompt: `SECRET${i}`, points: p, choices: [{ text: "a", correct: true }, { text: "b" }] })) });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return r.quiz;
};
class Game {
  m: Mode<any>;
  s: any;
  now = 1000;
  out: Out[] = [];
  alarm: number | null = null;
  constructor(mode: string, points: PointsMode[], settings = {}, players = 3) {
    this.m = modes[mode]!;
    this.s = this.m.init({ code: "123456", quiz: quizOf(points), settings, now: 0 });
    for (let i = 1; i <= players; i++) this.ev({ e: "join", name: `P${i}`, newId: `p${i}`, newToken: `t${i}` });
  }
  ev(e: RoomEvent) {
    const r = this.m.reduce(this.s, e, this.now);
    this.s = r.state;
    this.out = r.out;
    this.alarm = r.alarmAt;
    for (const o of r.out) if ("msg" in o) ServerMsg.parse(o.msg);
    return r;
  }
  cmd(cmd: HostCmd) {
    return this.ev({ e: "host", cmd });
  }
  next() {
    return this.cmd({ t: "next" });
  }
  get h(): HostView {
    return this.m.hostView(this.s) as HostView;
  }
  me(i: number): PlayerView {
    return this.m.playerView(this.s, `p${i}`) as PlayerView;
  }
  /** plays the current question to its board; `right` answers after 1 s */
  board(right: number[]) {
    if (this.s.phase === "lobby") this.cmd({ t: "start" });
    if (this.s.phase === "board") this.next();
    while (this.s.phase !== "open") this.next();
    this.now = this.s.openAt + 1000;
    for (const i of right) this.ev({ e: "answer", playerId: `p${i}`, qid: this.h.question!.qid, value: "a", elapsed: 1000 });
    while (this.s.phase !== "board") this.next();
  }
}

describe("boosted points", () => {
  it("×3 and ×4 multiply the time points", () => {
    for (const [p, x] of [["standard", 1], ["double", 2], ["triple", 3], ["quadruple", 4], ["none", 0]] as const)
      expect(judge(quizOf([p]).questions[0]!, "a", 5000)).toEqual({ correct: true, points: 875 * x });
  });
  it("race: speed from the unboosted points, then the step is multiplied; the finish stays at 100", () => {
    expect(stride(10, 500)).toBeCloseTo(8.5);
    expect(stride(10, 1000, "double")).toBeCloseTo(17);
    expect(stride(10, 4000, "quadruple")).toBeCloseTo(40);
    const g = new Game("race", ["quadruple", "standard", "standard"]);
    g.board([1]);
    expect((g.h as any).runners[0]).toMatchObject({ id: "p1", pos: 100, done: true });
  });
  it("tug: one question never pulls more than 40", () => {
    expect(pull(0, 4000)).toBe(40);
    expect(pull(2925, 0)).toBe(-40);
  });
});

describe("boost step", () => {
  it.each(["classic", "team", "tug", "race", "cup"])("%s: 3 s before the intro, nothing of the question leaks", (mode) => {
    const g = new Game(mode, ["triple", "standard", "standard", "standard"]);
    expect(g.h).toMatchObject({ nextBoost: 3, boost: null });
    g.cmd({ t: "start" });
    expect(g.s.phase).toBe("boost");
    expect(g.alarm).toBe(g.now + BOOST_MS);
    expect(g.h).toMatchObject({ question: null, boost: { x: 3, at: g.now }, nextBoost: null });
    expect(g.me(1)).toMatchObject({ question: null, boost: { x: 3, at: g.now }, eligible: true });
    expect(JSON.stringify([g.h, g.me(1), g.out])).not.toMatch(/SECRET|"correct"|"qid":"/);
    const at = g.now;
    g.now += BOOST_MS - 1;
    g.ev({ e: "tick" });
    expect(g.s.phase).toBe("boost");
    g.now += 1;
    g.ev({ e: "tick" });
    expect(g.s).toMatchObject({ phase: "intro", phaseAt: at + BOOST_MS });
    expect(g.h.question?.points).toBe("triple");
    expect(g.h.boost).toBeNull();
    // the answer clock starts after the intro as for any question
    g.now += 3000;
    g.ev({ e: "tick" });
    expect(g.s.phase).toBe("open");
    expect(g.s.closesAt - g.s.openAt).toBe(20000);
  });
  it("only scored questions above ×1; next skips the card, skip drops the question", () => {
    const g = new Game("classic", ["standard", "none", "double", "quadruple", "standard"]);
    g.cmd({ t: "start" });
    expect(g.s.phase).toBe("intro");
    g.board([1]);
    expect(g.h.nextBoost).toBeNull();
    g.next();
    expect(g.s.phase).toBe("intro"); // points: none
    g.board([]);
    g.next();
    expect([g.s.phase, g.s.qi]).toEqual(["boost", 2]);
    g.next();
    expect([g.s.phase, g.s.qi]).toEqual(["intro", 2]);
    g.cmd({ t: "skip" });
    expect([g.s.phase, g.s.qi]).toEqual(["boost", 3]);
    g.cmd({ t: "skip" });
    expect([g.s.phase, g.s.qi]).toEqual(["intro", 4]);
  });
  it("a restart or reload in the middle keeps the start time and the alarm; answers wait; a late joiner may play it", () => {
    const g = new Game("classic", ["double", "standard"]);
    g.cmd({ t: "start" });
    const at = g.now;
    expect(g.ev({ e: "answer", playerId: "p1", qid: "q1", value: "a", elapsed: 0 }).persist).toBe(false);
    g.now += 1200;
    g.s = JSON.parse(JSON.stringify(g.s));
    g.ev({ e: "wake", online: [], soft: [], restarted: true });
    expect(g.h.boost).toEqual({ x: 2, at });
    expect(g.alarm).toBe(at + BOOST_MS);
    g.ev({ e: "join", name: "Late", newId: "p9", newToken: "t9" });
    expect(g.me(9)).toMatchObject({ phase: "boost", eligible: true, boost: { x: 2, at } });
  });
});

describe("hidden board", () => {
  const hiddenAt = (n: number, last: 0 | 3 | 4 | 5, mode = "classic") => {
    const g = new Game(mode, Array<PointsMode>(n).fill("standard"), { hideBoardLast: last });
    const out: number[] = [];
    for (let i = 1; i <= n; i++) {
      g.board(i % 2 ? [1] : [2]);
      const v = g.h;
      const phone = g.me(1);
      if (v.board!.hidden) {
        out.push(i);
        expect(v.board).toMatchObject({ top: [], climbers: [] });
        expect(v.moment?.id).not.toBe("leadChange");
        expect(phone.you).toMatchObject({ rank: null, correct: i % 2 === 1 });
        expect(phone.you!.total).toBeGreaterThan(0);
        for (const o of g.out) if ("msg" in o && o.msg.t === "you") expect(o.msg.rank).toBeNull();
      } else expect(phone.you!.rank).not.toBeNull();
    }
    g.next();
    expect(g.me(1).you).toBeNull(); // not before the projector has told
    g.ev({ e: "host", cmd: { t: "told" } });
    expect(g.me(1).you!.rank).not.toBeNull(); // the podium tells
    return out;
  };
  it("3, 4 or 5 questions, never more than half the quiz", () => {
    expect(hiddenAt(10, 0)).toEqual([]);
    expect(hiddenAt(10, 3)).toEqual([8, 9, 10]);
    expect(hiddenAt(10, 4)).toEqual([7, 8, 9, 10]);
    expect(hiddenAt(10, 5)).toEqual([6, 7, 8, 9, 10]);
    expect(hiddenAt(5, 5)).toEqual([4, 5]);
    expect(hiddenAt(1, 3)).toEqual([]);
    expect(hiddenAt(8, 3, "team")).toEqual([6, 7, 8]);
  });
  it("an old `true` reads as 3, in new rooms and in saved ones", () => {
    expect(upgradeSettings({ hideBoardBeforeFinal: true })).toEqual({ hideBoardLast: 3 });
    expect(upgradeSettings({ hideBoardBeforeFinal: false, guess: true })).toEqual({ hideBoardLast: 0, guess: true });
    const g = new Game("classic", ["standard"], { hideBoardBeforeFinal: true });
    expect(g.h.settings.hideBoardLast).toBe(3);
    delete g.s.settings.hideBoardLast;
    g.s.settings.hideBoardBeforeFinal = true;
    g.ev({ e: "wake", online: ["p1"], soft: [], restarted: false });
    expect(g.h.settings.hideBoardLast).toBe(3);
  });
});

describe("theme", () => {
  const theme = { color: "wine", ground: "hill" } as const;
  it("survives export, json and zip; old files stay valid", () => {
    const quiz = quizOf(["triple", "quadruple"], { theme });
    expect(quiz.theme).toEqual(theme);
    const text = JSON.stringify(quizToInput(quiz));
    for (const r of [importJsonText(text), importZip(zipSync({ "quiz.json": strToU8(text) }))]) expect(r).toMatchObject({ ok: true, quiz });
    expect(quizOf(["standard"])).not.toHaveProperty("theme");
  });
  it("unknown values are dropped, then filled from the id", () => {
    expect(quizOf(["standard"], { theme: { color: "neon", ground: "track" } }).theme).toEqual({ ground: "track" });
    expect(quizOf(["standard"], { theme: "red" }).theme).toBeUndefined();
    expect(resolveTheme({ color: "neon", ground: "moon" }, "abcd1234")).toEqual(resolveTheme(undefined, "abcd1234"));
    expect(resolveTheme(undefined, "abcd1234").ground).toBe("silk");
    const ids = Array.from({ length: 200 }, (_, i) => `quiz${(i * 7919).toString(36).padStart(4, "0")}`);
    expect(new Set(ids.map((x) => resolveTheme(null, x).color)).size).toBe(THEME_COLORS.length);
  });
  it("host and phones get it from the lobby on", () => {
    const quiz = { ...quizOf(["standard"], { theme }) };
    const m = modes.classic!;
    let s = m.init({ code: "123456", quiz, now: 0 });
    s = m.reduce(s, { e: "join", name: "A", newId: "p1", newToken: "t" }, 1).state;
    expect((m.hostView(s) as HostView).theme).toEqual(theme);
    expect((m.playerView(s, "p1") as PlayerView).theme).toEqual(theme);
  });
});
