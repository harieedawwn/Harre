/**
 * The question library of one browser, as plain data (docs/spec/library.md). Storage is apps/web/src/host/library/store.ts.
 * An entry is one question. It knows every place it stands in (`src`: quiz + question id), so saving a quiz again
 * finds its entries, and the same content in two quizzes is one entry with two places.
 */
import { cleanText, stripDiacritics } from "../text-normalize.js";
import { questionToInput } from "./export.js";
import { hasChoices, parseQuiz, type Question } from "./schema.js";
import { answerMs } from "./song.js";
import type { QuizTheme } from "../theme.js";

export interface LibSource { quiz: string; id: string }
export interface LibEntry {
  k: string;
  /** contentKey(q) */
  h: string;
  q: Question;
  src: LibSource[];
  /** the quiz on the server that holds its pictures */
  from: string;
  /** when it came in, and its place in that quiz: the order of the list */
  at: number;
  n: number;
  /** last played, 0 = never */
  played: number;
  /** taken out of the library; kept so that saving its quiz again doesn't bring it back */
  gone?: number;
}
export interface LibQuiz {
  id: string;
  title: string;
  /** as written in the quiz: a selection takes the look of its first question's quiz */
  theme?: QuizTheme;
  /** its questions were read from the quiz itself (not only named by a loaded copy) */
  synced?: boolean;
  /** the server doesn't have it any more */
  lost?: boolean;
}
export interface Lib { entries: Map<string, LibEntry>; quizzes: Map<string, LibQuiz> }
/** what a change touched, for the storage */
export interface LibChange { put: Set<string>; del: Set<string> }

export const emptyLib = (): Lib => ({ entries: new Map(), quizzes: new Map() });
const change = (): LibChange => ({ put: new Set(), del: new Set() });

export function newId(): string {
  return [...crypto.getRandomValues(new Uint8Array(10))].map((b) => (b % 36).toString(36)).join("");
}

/** 53-bit string hash (cyrb53): plenty for telling a few thousand questions apart. */
function hash53(s: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909);
  b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909);
  return (4294967296 * (2097151 & b) + (a >>> 0)).toString(36);
}

/** Same words, pictures and answers = same key. Seconds and points are settings, not content. */
export function contentKey(q: Question): string {
  const c = cleanText;
  const own =
    q.type === "info" ? c(q.body)
    : q.type === "text" ? [q.accept.map(c), q.ignoreDiacritics]
    : q.type === "order" ? q.items.map(c)
    : q.type === "pinpoint" ? q.regions.map((r) => [r.x, r.y, r.w, r.h])
    : q.type === "song" ? [q.audio, q.choices.map((x) => [c(x.text), x.correct])]
    : q.choices.map((x) => [c(x.text), x.image, x.correct]);
  const ex = q.explain && (q.explain.text || q.explain.image) ? [c(q.explain.text), q.explain.image] : null;
  return hash53(JSON.stringify([q.type, c(q.prompt), q.image, own, ex]));
}

/** Every question gets an id. One without gets it from its content, so the editor and the library agree on old quizzes. */
export function withIds(questions: Question[]): Question[] {
  const used = new Set(questions.map((q) => q.id));
  return questions.map((q) => {
    if (q.id) return q;
    const base = `h${contentKey(q)}`;
    let id = base;
    for (let i = 2; used.has(id); i++) id = `${base}-${i}`;
    used.add(id);
    return { ...q, id };
  });
}

const place = (s: LibSource) => `${s.quiz}:${s.id}`;
function indexes(lib: Lib) {
  const byHash = new Map<string, LibEntry>(), byPlace = new Map<string, LibEntry>();
  for (const e of lib.entries.values()) {
    if (!byHash.has(e.h) || byHash.get(e.h)!.gone) byHash.set(e.h, e);
    for (const s of e.src) byPlace.set(place(s), e);
  }
  return { byHash, byPlace };
}

/** A quiz was saved (or read for the first time): its questions come in or are updated. Nothing ever leaves here. */
export function mergeQuiz(lib: Lib, quiz: { id: string; title: string; theme?: QuizTheme; questions: Question[] }, now: number, played = 0): LibChange {
  const ch = change();
  const { byHash, byPlace } = indexes(lib);
  lib.quizzes.set(quiz.id, { id: quiz.id, title: quiz.title, ...(quiz.theme ? { theme: quiz.theme } : {}), synced: true });
  const put = (e: LibEntry) => {
    lib.entries.set(e.k, e);
    byHash.set(e.h, e);
    for (const s of e.src) byPlace.set(place(s), e);
    ch.put.add(e.k);
  };
  withIds(quiz.questions).forEach((q, n) => {
    const s = { quiz: quiz.id, id: q.id! }, h = contentKey(q);
    const cur = byPlace.get(place(s)), same = byHash.get(h);
    if (cur && cur.h === h) return put({ ...cur, q, from: quiz.id });
    if (same) {
      // the content is here already: this place joins it
      const joined = { ...same, q, src: [...same.src, s], from: quiz.id, played: Math.max(same.played, cur?.played ?? 0, played) };
      if (same.gone && !cur) delete joined.gone; // written anew in another quiz
      if (cur) leave(cur, s);
      return put(joined);
    }
    if (cur && cur.src.length === 1) {
      if (byHash.get(cur.h) === cur) byHash.delete(cur.h);
      return put({ ...cur, q, h, from: quiz.id });
    }
    if (cur) leave(cur, s);
    put({ k: newId(), h, q, src: [s], from: quiz.id, at: now, n, played: cur?.played ?? played });
  });
  return ch;

  function leave(e: LibEntry, s: LibSource) {
    const src = e.src.filter((x) => place(x) !== place(s));
    if (src.length) return put({ ...e, src });
    lib.entries.delete(e.k);
    if (byHash.get(e.h) === e) byHash.delete(e.h);
    ch.put.delete(e.k);
    ch.del.add(e.k);
  }
}

export function setGone(lib: Lib, keys: string[], at: number | null): LibChange {
  const ch = change();
  for (const k of keys) {
    const e = lib.entries.get(k);
    if (!e) continue;
    const { gone: _, ...rest } = e;
    lib.entries.set(k, at === null ? rest : { ...rest, gone: at });
    ch.put.add(k);
  }
  return ch;
}

/** `keys` = the entries of a selection; a quiz id = everything that stands in it. */
export function setPlayed(lib: Lib, what: string[] | string, at: number): LibChange {
  const ch = change();
  for (const e of lib.entries.values())
    if (typeof what === "string" ? e.src.some((s) => s.quiz === what) : what.includes(e.k)) {
      lib.entries.set(e.k, { ...e, played: Math.max(e.played, at) });
      ch.put.add(e.k);
    }
  return ch;
}

/** What the screen lists: newest quiz first, in the quiz's order. */
export function listed(lib: Lib): LibEntry[] {
  return [...lib.entries.values()].filter((e) => !e.gone).sort((a, b) => b.at - a.at || a.n - b.n);
}

// ---------- copy for another computer ----------
interface CopyEntry { q: Record<string, unknown>; src: LibSource[]; from: string; at: number; n: number; played: number }
export interface LibCopy { harreLibrary: 1; quizzes: { id: string; title: string; theme?: QuizTheme }[]; entries: CopyEntry[] }

export function toCopy(lib: Lib): LibCopy {
  const entries = listed(lib);
  const used = new Set(entries.flatMap((e) => e.src.map((s) => s.quiz)));
  return {
    harreLibrary: 1,
    quizzes: [...lib.quizzes.values()].filter((z) => used.has(z.id)).map(({ id, title, theme }) => ({ id, title, ...(theme ? { theme } : {}) })),
    entries: entries.map(({ q, src, from, at, n, played }) => ({ q: questionToInput(q), src, from, at, n, played })),
  };
}

const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
/** Loads a copy: known questions are not doubled, and what is here already wins over an older version in the copy. Throws "bad_copy". */
export function mergeCopy(lib: Lib, raw: unknown): LibChange & { added: number; bad: number } {
  const copy = raw as Partial<LibCopy> | null;
  if (copy?.harreLibrary !== 1 || !Array.isArray(copy.entries)) throw new Error("bad_copy");
  const ch = { ...change(), added: 0, bad: 0 };
  const { byHash, byPlace } = indexes(lib);
  for (const z of Array.isArray(copy.quizzes) ? copy.quizzes : [])
    if (typeof z?.id === "string" && !lib.quizzes.has(z.id)) lib.quizzes.set(z.id, { id: z.id, title: String(z.title ?? ""), ...(z.theme && typeof z.theme === "object" ? { theme: z.theme } : {}) });
  for (const x of copy.entries) {
    const r = parseQuiz({ harre: 1, title: "x", questions: [x?.q] });
    if (!r.ok) { ch.bad++; continue; }
    const q = r.quiz.questions[0]!, h = contentKey(q);
    const src = (Array.isArray(x.src) ? x.src : []).filter((s) => typeof s?.quiz === "string" && typeof s?.id === "string").map(({ quiz, id }) => ({ quiz, id }));
    const free = src.filter((s) => !byPlace.has(place(s)));
    const same = byHash.get(h);
    let e: LibEntry;
    if (same) {
      const { gone, ...rest } = same;
      if (gone) ch.added++;
      e = { ...rest, src: [...same.src, ...free], played: Math.max(same.played, num(x.played)) };
    } else if (free.length < src.length) continue; // the same question, changed here since
    else {
      ch.added++;
      e = { k: newId(), h, q, src, from: typeof x.from === "string" ? x.from : "", at: num(x.at), n: num(x.n), played: num(x.played) };
    }
    lib.entries.set(e.k, e);
    byHash.set(h, e);
    for (const s of e.src) byPlace.set(place(s), e);
    ch.put.add(e.k);
  }
  return ch;
}

// ---------- searching and choosing ----------
/** Lower case, no Vietnamese marks, single spaces. */
export const fold = (s: string): string => stripDiacritics(cleanText(s)).toLowerCase();

/** What the search looks through: question, choices and quiz titles. Accepted answers stay out, a hit would give them away. */
export function searchText(e: LibEntry, quizzes: ReadonlyMap<string, LibQuiz>): string {
  const q = e.q;
  const own = hasChoices(q) ? q.choices.map((c) => c.text) : q.type === "order" ? q.items : q.type === "info" ? [q.body] : [];
  return fold([q.prompt, ...own, ...new Set(e.src.map((s) => quizzes.get(s.quiz)?.title ?? ""))].join(" \n "));
}
/** Every word must be there, in any order. */
export function matches(text: string, query: string): boolean {
  return fold(query).split(" ").every((w) => text.includes(w));
}

/** Time to answer plus about 15 s for reading, the answer and the board; an info page about 20 s. */
export function roughMinutes(questions: readonly Question[]): number {
  return Math.max(1, Math.round(questions.reduce((a, q) => a + (q.type === "info" ? 20 : answerMs(q) / 1000 + 15), 0) / 60));
}
