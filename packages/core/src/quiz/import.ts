/**
 * Import a quiz upload: plain quiz.json text, or a .zip with quiz.json + images/.
 * Pure (fflate is pure JS). Image decoding/recompression happens in the browser (apps/web/src/import).
 */
import { unzipSync } from "fflate";
import { imageRefs, parseQuiz, type Quiz, type QuizIssue } from "./schema.js";

export interface ImportOk {
  ok: true;
  quiz: Quiz;
  /** image path (as referenced in the quiz) → raw bytes from the zip */
  images: Map<string, Uint8Array>;
}
export type ImportResult = ImportOk | { ok: false; issues: QuizIssue[] };

const MAX_ZIP = 40 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: false });

function normPath(p: string): string {
  return p.replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^\/+/, "");
}

function fail(path: string, code: string, message: string): ImportResult {
  return { ok: false, issues: [{ path, code, message }] };
}

/** quiz.json text (BOM tolerated). Images can't be present: any image reference is reported missing. */
export function importJsonText(text: string): ImportResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text.replace(/^\uFEFF/, ""));
  } catch (e) {
    return fail("", "bad_json", (e as Error).message);
  }
  const r = parseQuiz(raw, { files: new Set() });
  return r.ok ? { ok: true, quiz: r.quiz, images: new Map() } : r;
}

export function importFiles(files: Map<string, Uint8Array>): ImportResult {
  const names = [...files.keys()];
  const jsonName = names.find((n) => n === "quiz.json") ?? names.find((n) => /(^|\/)quiz\.json$/.test(n) && n.split("/").length <= 2);
  if (!jsonName) return fail("quiz.json", "zip_no_quiz", "quiz.json not found in the zip");
  // everything in a zip may sit under one top folder: strip it
  const prefix = jsonName.slice(0, jsonName.length - "quiz.json".length);
  const rel = new Map<string, Uint8Array>();
  for (const [n, b] of files) if (n.startsWith(prefix)) rel.set(n.slice(prefix.length), b);
  let raw: unknown;
  try {
    raw = JSON.parse(decoder.decode(rel.get("quiz.json")!).replace(/^\uFEFF/, ""));
  } catch (e) {
    return fail("quiz.json", "bad_json", (e as Error).message);
  }
  const r = parseQuiz(raw, { files: new Set(rel.keys()) });
  if (!r.ok) return r;
  const images = new Map<string, Uint8Array>();
  for (const [, p] of imageRefs(r.quiz)) images.set(p, rel.get(p)!);
  return { ok: true, quiz: r.quiz, images };
}

export function importZip(bytes: Uint8Array): ImportResult {
  if (bytes.length > MAX_ZIP) return fail("", "zip_too_large", "zip larger than 40 MB");
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: (f) => !f.name.endsWith("/") && !f.name.startsWith("__MACOSX/") && f.originalSize <= 20 * 1024 * 1024 });
  } catch (e) {
    return fail("", "zip_bad", (e as Error).message);
  }
  return importFiles(new Map(Object.entries(entries).map(([n, b]) => [normPath(n), b])));
}

/** Plain-text error report the user pastes back to the AI ("path: message"; message = English code text). */
export function issuesReport(issues: QuizIssue[], explain: (i: QuizIssue) => string = (i) => i.message): string {
  return issues.map((i) => `${i.path || "(root)"}: ${explain(i)}`).join("\n");
}
