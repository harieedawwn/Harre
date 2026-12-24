import { describe, expect, it } from "vitest";
import { parseQuiz, type Question } from "./schema.js";
import { quizToInput } from "./export.js";
import { openCopy, packCopy } from "./library-file.js";
import { contentKey, emptyLib, fold, listed, matches, mergeCopy, mergeQuiz, searchText, setGone, setPlayed, toCopy, withIds, type Lib } from "./library.js";

const quiz = (id: string, title: string, prompts: (string | Record<string, unknown>)[]) => {
  const r = parseQuiz({ harre: 1, title, questions: prompts.map((p) => ({ type: "choice", choices: ["a", "b"], answer: "A", ...(typeof p === "string" ? { prompt: p } : p) })) });
  if (!r.ok) throw new Error(JSON.stringify(r.issues));
  return { id, title, questions: withIds(r.quiz.questions) };
};
const prompts = (l: Lib) => listed(l).map((e) => e.q.prompt);
const edit = (q: Question, p: Partial<Question>) => ({ ...q, ...p }) as Question;

describe("question ids", () => {
  it("survive the file format, bad or doubled ones are dropped, old files stay valid", () => {
    const r = parseQuiz({ harre: 1, title: "t", questions: [{ id: "abc", type: "info", prompt: "1" }, { id: "abc", type: "info", prompt: "2" }, { id: 7, type: "info", prompt: "3" }, { type: "info", prompt: "4" }] });
    expect(r.ok && r.quiz.questions.map((q) => q.id)).toEqual(["abc", undefined, undefined, undefined]);
    const again = r.ok && parseQuiz(quizToInput(r.quiz));
    expect(again && again.ok && again.quiz.questions[0]!.id).toBe("abc");
  });
  it("made from content are the same each time and different inside a quiz", () => {
    const a = quiz("A", "A", ["x", "x", "y"]).questions.map((q) => q.id);
    expect(a).toEqual(quiz("A", "A", ["x", "x", "y"]).questions.map((q) => q.id));
    expect(new Set(a).size).toBe(3);
  });
});

describe("library", () => {
  it("brings in old quizzes once, however often they are read", () => {
    const l = emptyLib();
    for (let i = 0; i < 2; i++) {
      mergeQuiz(l, quiz("A", "Đề A", ["1", "2"]), 20, 5);
      mergeQuiz(l, quiz("B", "Đề B", ["3"]), 10);
    }
    expect(prompts(l)).toEqual(["1", "2", "3"]);
    expect(listed(l).map((e) => e.played)).toEqual([5, 5, 0]);
  });

  it("saving again updates the entry; moving changes nothing; a question taken out of the quiz stays", () => {
    const l = emptyLib(), a = quiz("A", "A", ["1", "2", "3"]);
    mergeQuiz(l, a, 1);
    const keys = listed(l).map((e) => e.k);
    const [q1, q2, q3] = a.questions as [Question, Question, Question];
    mergeQuiz(l, { ...a, questions: [q3, q1, q2] }, 2);
    expect(listed(l).map((e) => e.k)).toEqual(keys);
    mergeQuiz(l, { ...a, title: "A mới", questions: [edit(q1, { prompt: "1 sửa" }), edit(q2, { timeMs: 60000 })] }, 3);
    expect(prompts(l)).toEqual(["1 sửa", "2", "3"]);
    expect(listed(l).map((e) => e.k)).toEqual(keys);
    expect(listed(l)[1]!.q.timeMs).toBe(60000);
    expect(l.quizzes.get("A")!.title).toBe("A mới");
  });

  it("same question in two quizzes is one entry, until one of them is changed", () => {
    const l = emptyLib(), a = quiz("A", "A", ["chung", "a"]), b = quiz("B", "B", ["chung", "b"]);
    mergeQuiz(l, a, 1);
    mergeQuiz(l, b, 2);
    expect(prompts(l).filter((p) => p === "chung")).toHaveLength(1);
    expect(listed(l).find((e) => e.q.prompt === "chung")!.src.map((s) => s.quiz)).toEqual(["A", "B"]);
    const b2 = { ...b, questions: [edit(b.questions[0]!, { prompt: "riêng" }), b.questions[1]!] };
    mergeQuiz(l, b2, 3);
    expect(prompts(l).sort()).toEqual(["a", "b", "chung", "riêng"]);
    mergeQuiz(l, b, 4); // changed back: one again
    expect(prompts(l).sort()).toEqual(["a", "b", "chung"]);
  });

  it("deleted stays deleted when its quiz is saved, comes back by undo, never touches the quiz", () => {
    const l = emptyLib(), a = quiz("A", "A", ["1", "2"]), before = JSON.stringify(a);
    mergeQuiz(l, a, 1);
    const k = listed(l)[0]!.k;
    setGone(l, [k], 9);
    mergeQuiz(l, a, 2);
    expect(prompts(l)).toEqual(["2"]);
    setGone(l, [k], null);
    expect(prompts(l)).toEqual(["1", "2"]);
    expect(JSON.stringify(a)).toBe(before);
  });

  it("copy out and in: complete on an empty computer, nothing doubled the second time, newer text here wins", () => {
    const l = emptyLib(), a = quiz("A", "Đề A", ["1", { prompt: "2", image: "images/a.webp" }]);
    mergeQuiz(l, a, 1);
    setPlayed(l, "A", 77);
    const file = JSON.parse(JSON.stringify(toCopy(l)));
    const other = emptyLib();
    expect(mergeCopy(other, file).added).toBe(2);
    expect(mergeCopy(other, file).added).toBe(0);
    expect(prompts(other)).toEqual(["1", "2"]);
    expect(listed(other)[1]).toMatchObject({ played: 77, from: "A", h: listed(l)[1]!.h });
    mergeQuiz(other, a, 5); // the same quiz is then read from the server
    expect(prompts(other)).toHaveLength(2);
    mergeQuiz(l, { ...a, questions: [edit(a.questions[0]!, { prompt: "1 mới" }), a.questions[1]!] }, 6);
    expect(mergeCopy(l, file).added).toBe(0);
    expect(prompts(l)).toEqual(["1 mới", "2"]);
    expect(() => mergeCopy(l, { hello: 1 })).toThrow("bad_copy");
    expect(mergeCopy(l, { harreLibrary: 1, entries: [{ q: { type: "nope" } }, null] })).toMatchObject({ added: 0, bad: 2 });
  });

  it("the file holds text and pictures; anything else is refused", () => {
    const l = emptyLib();
    mergeQuiz(l, quiz("A", "Đề A", [{ prompt: "2", image: "images/a.webp" }]), 1);
    const got = openCopy(packCopy(toCopy(l), new Map([["images/a.webp", new Uint8Array([1, 2, 3])]])));
    expect(got.images).toEqual(new Map([["images/a.webp", new Uint8Array([1, 2, 3])]]));
    expect(mergeCopy(emptyLib(), got.copy).added).toBe(1);
    expect(() => openCopy(new Uint8Array([1, 2, 3]))).toThrow("bad_copy");
  });

  it("after a wipe the quiz list gives the same questions back", () => {
    const zs = [quiz("A", "A", ["1", "2"]), quiz("B", "B", ["2", "3"])];
    const one = emptyLib(), two = emptyLib();
    for (const l of [one, two]) zs.forEach((z, i) => mergeQuiz(l, z, 10 - i));
    expect(listed(two).map((e) => e.h)).toEqual(listed(one).map((e) => e.h));
  });

  it("last played goes to the chosen entries or to everything in a quiz", () => {
    const l = emptyLib();
    mergeQuiz(l, quiz("A", "A", ["1", "2"]), 1);
    setPlayed(l, [listed(l)[1]!.k], 50);
    expect(listed(l).map((e) => e.played)).toEqual([0, 50]);
    setPlayed(l, "A", 40);
    expect(listed(l).map((e) => e.played)).toEqual([40, 50]);
  });

  it("seconds and points are not content; answers and pictures are", () => {
    const [q] = quiz("A", "A", ["1"]).questions as [Question];
    expect(contentKey(edit(q, { timeMs: 5000, points: "double", id: "z" }))).toBe(contentKey(q));
    expect(contentKey(edit(q, { image: "images/x.webp" }))).not.toBe(contentKey(q));
    if (q.type === "choice") expect(contentKey(edit(q, { choices: q.choices.map((c) => ({ ...c, correct: !c.correct })) }))).not.toBe(contentKey(q));
  });

  it("search: with or without marks, over question, choices and quiz title, never over accepted answers", () => {
    const l = emptyLib();
    mergeQuiz(l, quiz("A", "Địa lí 7", [{ prompt: "Thủ đô của Đức?", choices: ["Béc-lin", "Pa-ri"] }, { type: "text", prompt: "Sông dài nhất?", choices: undefined, answer: undefined, accept: ["Nin"] }]), 1);
    const [a, b] = listed(l).map((e) => searchText(e, l.quizzes)) as [string, string];
    for (const x of ["thu do", "THỦ ĐÔ", "bec-lin", "dia li", "đức thủ", ""]) expect(matches(a, x)).toBe(true);
    expect(matches(b, "nin")).toBe(false);
    expect(fold("  Đường  ĐI ")).toBe("duong di");
  });
});
