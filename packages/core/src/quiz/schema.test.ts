import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import sample from "./samples/sample-vi.json" with { type: "json" };
import { quizToInput } from "./export.js";
import { movable, speaksOfOthers } from "./movable.js";
import { parseQuiz } from "./schema.js";
import { onOffer } from "./times.js";

const md = readFileSync(new URL("../../../../docs/spec/quiz-format.md", import.meta.url), "utf8");
const examples = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);

describe("quiz schema", () => {
  it("parses every JSON example in quiz-format.md", () => {
    expect(examples.length).toBeGreaterThan(0);
    for (const ex of examples) {
      const r = parseQuiz(JSON.parse(ex));
      expect(r.ok ? [] : r.issues).toEqual([]);
    }
  });

  it("parses the built-in sample (8 questions, ids, shorthand)", () => {
    const r = parseQuiz(sample);
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    expect(r.quiz.questions).toHaveLength(8);
    const last = r.quiz.questions[7]!;
    expect(last.type === "choice" && last.choices.map((c) => c.correct)).toEqual([false, true, false, false]);
    expect(r.quiz.questions.map((q) => q.qid)[0]).toBe("q1");
    expect(r.quiz.questions[0]!.points).toBe("none");
  });

  it("accepts shorthand: answers alias, answer index list, timeSec digits, trimming", () => {
    const r = parseQuiz({
      harre: 1,
      title: "  Đề  thử ",
      questions: [{ type: "multi", prompt: " Câu 1 ", answers: ["A", "B", "C"], answer: [0, 2], timeSec: "30" }],
    });
    if (!r.ok) throw new Error(JSON.stringify(r.issues));
    expect(r.quiz.title).toBe("Đề thử");
    const q = r.quiz.questions[0]!;
    expect(q.timeMs).toBe(30000);
    expect(q.type === "multi" && q.choices.map((c) => c.correct)).toEqual([true, false, true]);
  });

  it("reports precise paths and codes", () => {
    const r = parseQuiz({
      harre: 1,
      title: "x",
      questions: [
        { type: "choice", prompt: "ok", choices: [{ text: "a", correct: true }, { text: "b" }] },
        { type: "choice", prompt: "p", choices: [{ text: "only", correct: true }] },
        { type: "choice", prompt: "p", choices: ["a", "b"] },
        { type: "pinpoint", prompt: "p", image: "x.png", regions: [] },
        { type: "order", prompt: "p", items: ["a", "b"] },
        { type: "choice", prompt: "p", choices: ["a", "b"], answer: "E" },
      ],
    });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    const got = r.issues.map((i) => `${i.path}:${i.code}`);
    expect(got).toContain("questions[1].choices:choices_count");
    expect(got).toContain("questions[2].choices:choice_one_correct");
    expect(got).toContain("questions[3].regions:regions_count");
    expect(got).toContain("questions[4].items:items_count");
    expect(got).toContain("questions[5].answer:answer_invalid");
  });

  it("checks image references against uploaded files", () => {
    const quiz = { harre: 1, title: "t", questions: [{ type: "info", prompt: "p", image: "images/a.webp" }] };
    expect(parseQuiz(quiz, { files: new Set(["images/a.webp"]) }).ok).toBe(true);
    const r = parseQuiz(quiz, { files: new Set() });
    expect(!r.ok && r.issues[0]).toMatchObject({ path: "questions[0].image", code: "image_missing" });
  });

  it("gives every question a time that has music: the nearest one, also in a quiz stored earlier", () => {
    const at = (timeSec: number) => { const r = parseQuiz({ harre: 1, title: "t", questions: [{ type: "text", prompt: "?", accept: ["a"], timeSec }] }); return r.ok && r.quiz.questions[0]!.timeMs / 1000; };
    expect([5, 12, 13, 20, 28, 45, 240].map(at)).toEqual([10, 10, 15, 20, 30, 30, 30]);
    expect(onOffer({ questions: [{ timeMs: 60000 }] }).questions[0]!.timeMs).toBe(30000);
  });
  it("rejects long prompt and bad time", () => {
    const r = parseQuiz({ harre: 1, title: "t", questions: [{ type: "info", prompt: "ả".repeat(301), timeSec: 2 }] });
    const got = r.ok ? [] : r.issues.map((i) => `${i.path}:${i.code}`);
    expect(got).toEqual(expect.arrayContaining(["questions[0].prompt:prompt_long", "questions[0].timeSec:time_range"]));
  });
});

describe("kept for a round of the duels", () => {
  const quiz = (keep?: unknown, type = "choice") => parseQuiz({ harre: 1, title: "T", questions: [{ type, prompt: "?", ...(type === "choice" ? { choices: ["a", "b"], answer: 0 } : { body: "x" }), ...(keep === undefined ? {} : { keep }) }] });
  const mark = (keep?: unknown, type?: string) => { const r = quiz(keep, type); return r.ok ? r.quiz.questions[0]!.keep : r.issues; };
  it("takes the four words, in Vietnamese too; anything else is no mark, never an error", () => {
    expect(["quarter", "semi", "final", "tie", "Chung kết", "bán kết", "TỨ KẾT", "Câu phụ khi hòa", "semi-final"].map((x) => mark(x))).toEqual(["quarter", "semi", "final", "tie", "final", "semi", "quarter", "tie", "semi"]);
    expect([undefined, null, "", "later", 3, ["final"], {}].map((x) => mark(x))).toEqual(Array(7).fill(undefined));
    expect(mark("final", "info")).toBeUndefined();
  });
  it("is written to the file and read again; a quiz without marks has no such field", () => {
    const r = quiz("final"), plain = quiz();
    if (!r.ok || !plain.ok) throw new Error("quiz");
    expect(parseQuiz(quizToInput(r.quiz))).toEqual(r);
    expect(JSON.stringify([plain.quiz, quizToInput(plain.quiz)])).not.toContain("keep");
  });
});

describe("may the letters move?", () => {
  it.each(["Tất cả các đáp án trên", "Tất cả đều đúng", "Cả A và B", "A và C đúng", "A, B, C đều đúng", "Cả ba ý trên", "Cả 3 đáp án trên đều sai", "Không có đáp án nào đúng", "Không câu nào đúng", "Các phương án trên đều sai", "Đáp án khác", "Chỉ A", "Cả hai đều đúng", "$A$ và $B$", "B hoặc D", "Cả a và b đều đúng", "Cả hai", "Hai câu trên", "All of the above", "None of these", "Both A and C", "tất cả đều sai."])("no: %s", (x) => expect(speaksOfOthers(x)).toBe(true));
  it.each(["Bóp nát quả cam", "Vitamin A", "Cả ba nước Đông Dương", "Nhóm máu O", "Cả lớp cùng hát", "$\\ce{H2SO4}$", "Tất cả học sinh", "Đúng", "Sai", "Hà Nội và Huế", "not a problem", "only a few", "ABCD", "Ca dao", "Ý nghĩa của bài thơ", "12", "", "Trên mặt đất"])("yes: %s", (x) => expect(speaksOfOthers(x)).toBe(false));
  it("a picture that carries the answers under A, B, C, D keeps them", () => {
    const of = (choices: string[]) => { const r = parseQuiz({ harre: 1, title: "T", questions: [{ type: "choice", prompt: "?", choices, answer: 0 }] }); if (!r.ok) throw new Error("quiz"); return movable(r.quiz.questions[0]!); };
    expect([of(["A", "B", "C", "D"]), of(["x", "y", "z"]), of(["x", "Cả A và B"])]).toEqual([false, true, false]);
  });
});
