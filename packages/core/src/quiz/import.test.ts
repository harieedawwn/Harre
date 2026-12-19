import { readFileSync } from "node:fs";
import { zipSync, strToU8 } from "fflate";
import { describe, expect, it } from "vitest";
import { buildPack, fitWithin, nextAttempt, openPack, sha256Hex } from "../media.js";
import { importFiles, importJsonText, importZip, issuesReport } from "./import.js";
import { imageRefs } from "./schema.js";

const md = readFileSync(new URL("../../../../docs/spec/quiz-format.md", import.meta.url), "utf8");
const examples = [...md.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
const png = new Uint8Array([137, 80, 78, 71, 1, 2, 3]);

describe("import", () => {
  it("round-trips every quiz-format.md example through a zip (images included)", () => {
    for (const ex of examples) {
      const refs = [...ex.matchAll(/"(images\/[^"]+)"/g)].map((m) => m[1]!);
      const files: Record<string, Uint8Array> = { "quiz.json": strToU8(ex) };
      for (const p of refs) files[p] = png;
      const r = importZip(zipSync(files));
      expect(r.ok ? [] : r.issues).toEqual([]);
      if (r.ok) {
        expect([...r.images.keys()].sort()).toEqual(imageRefs(r.quiz).map(([, p]) => p).sort());
        const again = importJsonText(JSON.stringify(r.quiz)); // normalised output re-imports (images aside)
        expect(again.ok || again.issues.every((i) => i.code === "image_missing")).toBe(true);
      }
    }
  });

  it("reports a missing image with its path, and builds a pasteable report", () => {
    const quiz = { harre: 1, title: "T", questions: [{ type: "info", prompt: "p", image: "images/nope.webp" }] };
    const r = importZip(zipSync({ "quiz.json": strToU8(JSON.stringify(quiz)) }));
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.issues).toEqual([expect.objectContaining({ path: "questions[0].image", code: "image_missing" })]);
    expect(issuesReport(r.issues)).toContain("questions[0].image: ");
    expect(issuesReport(r.issues)).toContain("images/nope.webp");
  });

  it("accepts a zip wrapped in one folder, with ./ and backslash paths, ignoring __MACOSX", () => {
    const quiz = { harre: 1, title: "T", questions: [{ type: "info", prompt: "p", image: "images/a.png" }] };
    const r = importZip(zipSync({ "bai/quiz.json": strToU8(JSON.stringify(quiz)), "bai/images/a.png": png, "__MACOSX/x": png }));
    expect(r.ok).toBe(true);
  });

  it("errors: bad json, bad zip, no quiz.json", () => {
    expect(importJsonText("{nope")).toMatchObject({ ok: false, issues: [{ code: "bad_json" }] });
    expect(importZip(new Uint8Array([1, 2, 3]))).toMatchObject({ ok: false, issues: [{ code: "zip_bad" }] });
    expect(importFiles(new Map([["a.txt", png]]))).toMatchObject({ ok: false, issues: [{ code: "zip_no_quiz" }] });
  });

  it("plain JSON with an image reference reports it missing; shorthand still works", () => {
    const q = { harre: 1, title: "T", questions: [{ type: "choice", prompt: "p", image: "images/a.png", choices: ["x", "y"], answer: "A" }] };
    expect(importJsonText(JSON.stringify(q))).toMatchObject({ ok: false, issues: [{ code: "image_missing" }] });
    q.questions[0]!.image = undefined as never;
    expect(importJsonText(JSON.stringify(q)).ok).toBe(true);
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
  it("its example imports cleanly as json and inside a zip", () => {
    const guide = readFileSync(new URL("../../../../docs/spec/ai-guide.md", import.meta.url), "utf8");
    const ex = [...guide.matchAll(/```json\n([\s\S]*?)```/g)].map((m) => m[1]!);
    expect(ex.length).toBeGreaterThan(0);
    for (const e of ex) {
      expect(importJsonText(e)).toMatchObject({ ok: true });
      expect(importZip(zipSync({ "quiz.json": strToU8(e) }))).toMatchObject({ ok: true });
    }
  });
});
