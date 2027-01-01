/**
 * Import a quiz upload: plain quiz.json text, or a .zip with quiz.json + images/. Forgives what AIs get wrong about files: folders, names,
 * slashes, capitals, picture endings, a ``` fence. A picture that still cannot be found leaves the quiz (`missing` names it), never blocks it.
 * Pure (fflate is pure JS). Image decoding/recompression happens in the browser (apps/web/src/import).
 */
import { unzipSync } from "fflate";
import { parseQuiz, type Question, type Quiz, type QuizIssue } from "./schema.js";

/** a question that lost pictures: its number from 1, and the paths it asked for */
export interface MissingImages { n: number; paths: string[] }
export interface ImportOk {
  ok: true;
  quiz: Quiz;
  /** image path (as referenced in the quiz) → raw bytes from the zip */
  images: Map<string, Uint8Array>;
  /** the same for the files of song questions: whole songs, not cut yet */
  audio: Map<string, Uint8Array>;
  /** each question once */
  missing: MissingImages[];
}
export type ImportResult = ImportOk | { ok: false; issues: QuizIssue[] };

const MAX_ZIP = 40 * 1024 * 1024;
const PICTURE = /\.(webp|png|jpe?g|gif|svg)$/i, SOUND = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac|webm)$/i;
const decoder = new TextDecoder("utf-8", { fatal: false });

const normPath = (p: string) => p.normalize("NFC").replace(/\\/g, "/").replace(/^(\.?\/)+/, "");
/** what a Mac adds to every zip */
const junk = (p: string) => /(^|\/)(__MACOSX\/|\._|\.DS_Store$)/.test(p);
const base = (p: string) => p.slice(p.lastIndexOf("/") + 1);

function fail(path: string, code: string, message: string): ImportResult {
  return { ok: false, issues: [{ path, code, message }] };
}

/** the JSON of an answer that may have a fence or words around it */
function readJson(text: string): unknown {
  const s = text.replace(/^\uFEFF/, "");
  try {
    return JSON.parse(s);
  } catch (e) {
    for (const part of [/```[a-z]*\s*\n([\s\S]*?)\n\s*```/i.exec(s)?.[1], s.slice(s.indexOf("{"), s.lastIndexOf("}") + 1)]) {
      if (part) try { return JSON.parse(part); } catch { /* the first error says where it is broken */ }
    }
    throw e;
  }
}

/** The file a path in the quiz means: as written, else in other capitals, with another ending, in another folder; never a guess between two. */
function finder(all: Iterable<string>, kind: RegExp): (ref: string) => string | null {
  const names = [...all].filter((n) => kind.test(n));
  const keys = [(p: string) => p, (p: string) => p.toLowerCase(), (p: string) => p.toLowerCase().replace(kind, ""), (p: string) => base(p).toLowerCase(), (p: string) => base(p).toLowerCase().replace(kind, "")];
  const maps = keys.map((key) => {
    const m = new Map<string, string[]>();
    for (const n of names) m.set(key(n), [...(m.get(key(n)) ?? []), n]);
    return m;
  });
  return (ref) => {
    for (const [i, key] of keys.entries()) {
      const hit = maps[i]!.get(key(ref));
      if (hit?.length === 1) return hit[0]!;
    }
    return null;
  };
}

function build(raw: unknown, files: Map<string, Uint8Array>): ImportResult {
  const r = parseQuiz(raw);
  if (!r.ok) return r;
  const picture = finder(files.keys(), PICTURE), sound = finder(files.keys(), SOUND), missing: MissingImages[] = [];
  const images = new Map<string, Uint8Array>(), audio = new Map<string, Uint8Array>();
  const questions = r.quiz.questions.map((q, i) => {
    const lost = new Set<string>();
    const fix = (p: string | null, find = picture, into = images) => {
      const name = p && find(normPath(p));
      if (name) into.set(name, files.get(name)!);
      else if (p) lost.add(p);
      return name || null;
    };
    const c = { ...q, image: fix(q.image), explain: q.explain && { ...q.explain, image: fix(q.explain.image) } } as Question;
    if (c.explain && !c.explain.text && !c.explain.image) c.explain = null;
    if (c.type === "choice" || c.type === "multi") c.choices = c.choices.map((x) => ({ ...x, image: fix(x.image) }));
    if (c.type === "song") c.audio = fix(c.audio, sound, audio);
    if (lost.size) missing.push({ n: i + 1, paths: [...lost] });
    return c;
  });
  return { ok: true, quiz: { ...r.quiz, questions }, images, audio, missing };
}

/** quiz.json text. Pictures can't be present: every question that wants one is in `missing`. */
export function importJsonText(text: string): ImportResult {
  let raw: unknown;
  try {
    raw = readJson(text);
  } catch (e) {
    return fail("", "bad_json", (e as Error).message);
  }
  return build(raw, new Map());
}

export function importFiles(files: Map<string, Uint8Array>): ImportResult {
  const real = new Map([...files].map(([n, b]) => [normPath(n), b] as const).filter(([n]) => !junk(n)));
  const jsons = [...real.keys()].filter((n) => /\.json$/i.test(n)), depth = (n: string) => n.split("/").length;
  const own = jsons.filter((n) => base(n).toLowerCase() === "quiz.json").sort((a, b) => depth(a) - depth(b))[0], jsonName = own ?? (jsons.length === 1 ? jsons[0] : undefined);
  if (!jsonName) return fail("quiz.json", "zip_no_quiz", "quiz.json not found in the zip");
  // everything in a zip may sit in a folder: paths count from where the JSON is
  const prefix = jsonName.slice(0, jsonName.length - base(jsonName).length);
  const rel = new Map([...real].map(([n, b]) => [n.startsWith(prefix) ? n.slice(prefix.length) : n, b]));
  let raw: unknown;
  try {
    raw = readJson(decoder.decode(real.get(jsonName)!));
  } catch (e) {
    return fail(base(jsonName), "bad_json", (e as Error).message);
  }
  return build(raw, rel);
}

export function importZip(bytes: Uint8Array): ImportResult {
  if (bytes.length > MAX_ZIP) return fail("", "zip_too_large", "zip larger than 40 MB");
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes, { filter: (f) => !/[/\\]$/.test(f.name) && f.originalSize <= (SOUND.test(f.name) ? 50 : 20) * 1024 * 1024 });
  } catch (e) {
    return fail("", "zip_bad", (e as Error).message);
  }
  return importFiles(new Map(Object.entries(entries)));
}

/** Plain-text error report the user pastes back to the AI ("path: message"; message = English code text). */
export function issuesReport(issues: QuizIssue[], explain: (i: QuizIssue) => string = (i) => i.message): string {
  return issues.map((i) => `${i.path || "(root)"}: ${explain(i)}`).join("\n");
}
