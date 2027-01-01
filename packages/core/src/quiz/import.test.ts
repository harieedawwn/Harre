import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { buildPack, fitWithin, nextAttempt, openPack, sha256Hex } from "../media.js";
import { importFiles, importJsonText, importZip, issuesReport } from "./import.js";
import { imageRefs } from "./schema.js";
import { duelNeeds } from "../modes/cup/plan.js";
import { ringMs } from "../modes/cup/timing.js";
import { DEFAULT_CUP_CONFIG } from "../protocol.js";
import { KEEPS } from "./keep.js";

const md = readFileSync(new URL("../../../../docs/spec/quiz-format.md", import.meta.url), "utf8");
const examples = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

describe("import", () => {
  it("round-trips every quiz-format.md example through a zip (images and songs included)", () => {
    for (const ex of examples) {
      const refs = [...ex.matchAll(/"((?:images|audio)\/[^"]+)"/g)].map((m) => m[1]!);
      const files: Record<string, Uint8Array> = { "quiz.json": strToU8(ex) };
      for (const p of refs) files[p] = png;
      const r = importZip(zipSync(files));
      expect(r.ok ? [] : r.issues).toEqual([]);
      if (r.ok) {
        expect([...r.images.keys()].sort()).toEqual(imageRefs(r.quiz).map(([, p]) => p).sort());
        const again = importJsonText(JSON.stringify(r.quiz)); // normalised output re-imports (images aside)
        expect(again.ok).toBe(true);
      }
    }
  });

  /** a zip of these files; the quiz has one question with `image` */
  const zipOf = (image: string, files: Record<string, Uint8Array>, json = "quiz.json", wrap = (x: string) => x) =>
    importZip(zipSync({ [json]: strToU8(wrap(JSON.stringify({ harre: 1, title: "T", questions: [{ type: "info", prompt: "p", image }] }))), ...files }));
  const found = (r: ReturnType<typeof importZip>) => (r.ok ? { missing: r.missing, n: r.images.size, same: r.images.has(r.quiz.questions[0]!.image ?? "") } : r.issues);
  const fine = { missing: [], n: 1, same: true };

  it("a picture that is not there: the quiz opens, each question is named once", () => {
    const quiz = { harre: 1, title: "T", questions: [{ type: "info", prompt: "p" }, { type: "choice", prompt: "p", image: "images/a.png", choices: [{ image: "images/b.png", correct: true }, "x"] }, { type: "pinpoint", prompt: "p", image: "images/map.png", regions: [{ x: 0, y: 0, w: 1, h: 1 }] }] };
    for (const r of [importZip(zipSync({ "quiz.json": strToU8(JSON.stringify(quiz)) })), importJsonText(JSON.stringify(quiz))]) {
      if (!r.ok) throw new Error(issuesReport(r.issues));
      expect(r.missing).toEqual([{ n: 2, paths: ["images/a.png", "images/b.png"] }, { n: 3, paths: ["images/map.png"] }]);
      expect(imageRefs(r.quiz)).toEqual([]);
    }
  });
  it("everything inside one folder", () => {
    expect(found(zipOf("images/a.png", { "bai/images/a.png": png }, "bai/quiz.json"))).toEqual(fine);
    expect(found(zipOf("images/a.png", { "x/bai/images/a.png": png }, "x/bai/quiz.json"))).toEqual(fine);
  });
  it("the only JSON may have any name, two unknown ones may not", () => {
    expect(found(zipOf("images/a.png", { "images/a.png": png }, "de-thi.JSON"))).toEqual(fine);
    expect(zipOf("images/a.png", { "b.json": strToU8("{}") }, "a.json")).toMatchObject({ ok: false, issues: [{ code: "zip_no_quiz" }] });
  });
  it("Windows backslashes, in the zip and in the JSON", () => {
    expect(found(zipOf("images/a.png", { "bai\\images\\a.png": png }, "bai\\quiz.json"))).toEqual(fine);
    expect(found(zipOf(".\\images\\a.png", { "images/a.png": png }))).toEqual(fine);
  });
  it("__MACOSX and its twins do not count", () => {
    expect(found(zipOf("images/a.png", { "images/a.png": png, "__MACOSX/._de.json": png, "__MACOSX/images/._a.png": png, "images/._a.png": png }, "de.json"))).toEqual(fine);
  });
  it("upper and lower case", () => {
    expect(found(zipOf("images/cau-01.png", { "Images/Cau-01.PNG": png }, "Quiz.json"))).toEqual(fine);
  });
  it("another picture ending than written, but never a guess between two", () => {
    expect(found(zipOf("images/cau-01.png", { "images/cau-01.jpg": png, "images/cau-01-a.jpg": png }))).toEqual(fine);
    expect(found(zipOf("images/cau-01.png", { "images/cau-01.jpg": png, "images/cau-01.webp": png }))).toMatchObject({ missing: [{ n: 1 }] });
  });
  it("pictures beside the JSON instead of in images/", () => {
    expect(found(zipOf("images/a.png", { "a.png": png }))).toEqual(fine);
    expect(found(zipOf("a.png", { "images/a.png": png }))).toEqual(fine);
  });
  it("JSON inside a fence, with words around it", () => {
    const fence = (x: string) => `Đây là bộ câu hỏi {xong}:\n\`\`\`json\n${x}\n\`\`\`\nChúc bạn dạy tốt!`;
    expect(found(zipOf("images/a.png", { "images/a.png": png }, "quiz.json", fence))).toEqual(fine);
    expect(importJsonText(fence('{"harre":1,"title":"T","questions":[{"type":"info","prompt":"p"}]}')).ok).toBe(true);
    expect(importJsonText('Của bạn: {"harre":1,"title":"T","questions":[{"type":"info","prompt":"p"}]}').ok).toBe(true);
  });

  it("errors: bad json, bad zip, no quiz.json", () => {
    expect(importJsonText("{nope")).toMatchObject({ ok: false, issues: [{ code: "bad_json" }] });
    expect(importZip(new Uint8Array([1, 2, 3]))).toMatchObject({ ok: false, issues: [{ code: "zip_bad" }] });
    expect(importFiles(new Map([["a.txt", png]]))).toMatchObject({ ok: false, issues: [{ code: "zip_no_quiz" }] });
  });

  it("shorthand works in plain JSON", () => {
    expect(importJsonText(JSON.stringify({ harre: 1, title: "T", questions: [{ type: "choice", prompt: "p", choices: ["x", "y"], answer: "A" }] })).ok).toBe(true);
  });
});

describe("media pack", () => {
  it("slices back byte-identical, in one buffer", async () => {
    const a = new Uint8Array(1000).map((_, i) => i % 251);
    const b = new Uint8Array(70_000).map((_, i) => (i * 7) % 256);
    const pack = buildPack([
      { path: "images/a.webp", type: "image/webp", bytes: a },
      { path: "images/b.webp", type: "image/webp", bytes: b },
    ]);
    const p = openPack(new Uint8Array(pack.buffer.slice(0))); // also works on a fresh copy
    expect(p.bytes("images/a.webp")).toEqual(a);
    expect(p.bytes("images/b.webp")).toEqual(b);
    expect(p.bytes("nope")).toBeNull();
    expect(await sha256Hex(pack)).toMatch(/^[0-9a-f]{64}$/);
    expect(() => openPack(pack.subarray(0, 50))).toThrow();
  });
  it("empty pack opens", () => {
    expect(openPack(buildPack([])).index.items).toEqual([]);
  });
});

describe("image sizing", () => {
  it("fits long edge ≤ 1600 keeping aspect, never upscales", () => {
    expect(fitWithin(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(fitWithin(800, 600)).toEqual({ w: 800, h: 600 });
    expect(fitWithin(1000, 6400)).toEqual({ w: 250, h: 1600 });
  });
  it("oversize result steps quality down, then scale, then gives up", () => {
    const big = 2 * 1024 * 1024;
    expect(nextAttempt(500, 0.85, 1)).toBeNull();
    expect(nextAttempt(big, 0.85, 1)).toEqual({ q: 0.7, scale: 1 });
    expect(nextAttempt(big, 0.5, 1)).toEqual({ q: 0.7, scale: 0.8 });
    expect(nextAttempt(big, 0.5, 0.3)).toBeNull();
  });
});

describe("export", () => {
  it("quizToInput re-imports to the same quiz", async () => {
    const { quizToInput } = await import("./export.js");
    const { parseQuiz } = await import("./schema.js");
    for (const ex of examples) {
      const r = parseQuiz(JSON.parse(ex));
      if (!r.ok) continue;
      const back = parseQuiz(quizToInput(r.quiz));
      expect(back).toEqual(r);
    }
  });
});

describe("ai-guide.md", () => {
  const guide = readFileSync(new URL("../../../../docs/spec/ai-guide.md", import.meta.url), "utf8");
  it("its example imports cleanly as json and inside a zip", () => {
    const ex = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
    expect(ex.length).toBeGreaterThan(0);
    for (const e of ex) {
      expect(importJsonText(e)).toMatchObject({ ok: true });
      const refs = [...e.matchAll(/"((?:images|audio)\/[^"]+)"/g)].map((m) => m[1]!);
      expect(importZip(zipSync({ "quiz.json": strToU8(e), ...Object.fromEntries(refs.map((p) => [p, png])) }))).toMatchObject({ ok: true, missing: [] });
    }
  });
  it("names every round a question can be kept for, and its example keeps one", () => {
    for (const k of KEEPS) expect(guide).toContain(`| \`"${k}"\` |`);
    const r = importJsonText(/```json\n([\s\S]*?)```/.exec(guide)![1]!);
    expect(r.ok && r.quiz.questions.filter((q) => "keep" in q && q.keep).map((q) => "keep" in q && q.keep)).toEqual(["final"]);
  });
  it("its numbers for the duels are those of the real clock", () => {
    const ask = { prompt: "x".repeat(70), picture: false, ring: ringMs(Array(4).fill("x".repeat(15))) };
    const need = (clock: 30 | 60 | 120) => duelNeeds([ask], { ...DEFAULT_CUP_CONFIG, clock });
    expect([need(30), need(60), need(120)]).toEqual([4, 7, 14]);
    expect(guide).toContain("khoảng 7 câu mỗi trận 1 phút");
    expect(guide).toContain("Trận 30 giây cần khoảng 4 câu, trận 2 phút khoảng 14 câu");
  });
});
