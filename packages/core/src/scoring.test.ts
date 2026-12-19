import { describe, expect, it } from "vitest";
import { parseQuiz, type Question } from "./quiz/schema.js";
import { acceptedElapsed, judge, lateGrace, streakBonus, timePoints } from "./scoring.js";

const r = parseQuiz({
  harre: 1,
  title: "t",
  questions: [
    { type: "choice", prompt: "c", choices: ["x", "y"], answer: 0 },
    { type: "multi", prompt: "m", choices: ["a", "b", "c", "d"], answer: [0, 1, 2] },
    { type: "text", prompt: "t", accept: ["Hà Nội"] },
    { type: "choice", prompt: "d", choices: ["x", "y"], answer: 1, points: "double" },
  ],
});
if (!r.ok) throw new Error("bad fixture");
const [choice, multi, text, dbl] = r.quiz.questions as [Question, Question, Question, Question];

describe("scoring", () => {
  it("time table", () => {
    expect(timePoints(0, 20000)).toBe(1000);
    expect(timePoints(10000, 20000)).toBe(750);
    expect(timePoints(20000, 20000)).toBe(500);
    expect(timePoints(99999, 20000)).toBe(500);
    expect(timePoints(-5, 20000)).toBe(1000);
    expect(timePoints(5000, 20000, "double")).toBe(1750);
    expect(timePoints(0, 20000, "none")).toBe(0);
  });
  it("streak bonus starts at 3rd, +100 per step, cap 500", () => {
    expect([1, 2, 3, 4, 5, 7, 8, 20].map(streakBonus)).toEqual([0, 0, 100, 200, 300, 500, 500, 500]);
  });
  it("choice / double / invalid shape", () => {
    expect(judge(choice, "a", 0)).toEqual({ correct: true, points: 1000 });
    expect(judge(choice, "b", 0)).toEqual({ correct: false, points: 0 });
    expect(judge(choice, "z", 0)).toBeNull();
    expect(judge(choice, ["a"], 0)).toBeNull();
    expect(judge(dbl, "b", 0)?.points).toBe(2000);
  });
  it("multi all-or-nothing vs partial", () => {
    expect(judge(multi, ["a", "b", "c"], 0)).toEqual({ correct: true, points: 1000 });
    expect(judge(multi, ["a", "b"], 0)).toEqual({ correct: false, points: 0 });
    expect(judge(multi, ["a", "b"], 0, { partial: true })).toEqual({ correct: false, points: 667 });
    expect(judge(multi, ["a", "b", "d"], 0, { partial: true })?.points).toBe(333);
    expect(judge(multi, ["a", "d"], 0, { partial: true })?.points).toBe(0);
    expect(judge(multi, ["a", "a"], 0)).toBeNull();
  });
  it("text with and without diacritics", () => {
    expect(judge(text, "hà nội.", 0)?.correct).toBe(true);
    expect(judge(text, "ha noi", 0)?.correct).toBe(false);
    expect(judge(text, "ha noi", 0, { ignoreDiacritics: true })?.correct).toBe(true);
  });
  it("clamps elapsed against server time", () => {
    // honest phone: 2000 ms, server saw 2100 ms with rtt 100
    expect(acceptedElapsed(2000, 12100, 10000, 100, 20000)).toBe(2000);
    // cheater claims 0 ms but server saw 5000 ms, rtt 100 → at least 4600
    expect(acceptedElapsed(0, 15000, 10000, 100, 20000)).toBe(4600);
    // phone claims longer than server saw → server elapsed
    expect(acceptedElapsed(9000, 15000, 10000, 100, 20000)).toBe(5000);
    // early (clock skew) → 0; NaN → server elapsed
    expect(acceptedElapsed(300, 9000, 10000, 100, 20000)).toBe(0);
    expect(acceptedElapsed(Number.NaN, 13000, 10000, 100, 20000)).toBe(3000);
    expect(acceptedElapsed(50000, 40000, 10000, 100, 20000)).toBe(20000);
  });
  it("late grace", () => {
    expect(lateGrace(0)).toBe(500);
    expect(lateGrace(400)).toBe(700);
    expect(lateGrace(5000)).toBe(1500);
  });
});
