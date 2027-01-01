/**
 * The question library on this computer (docs/spec/library.md): text and small previews in IndexedDB, rules in core/quiz/library.ts.
 * Nothing here asks the server while the teacher browses; only the first visit, a copy and a selection do.
 */
import { questionImages, questionMedia, resolveTheme, type Question, type Quiz, type Theme } from "@harre/core";
import { questionToInput } from "@harre/core/quiz/export.js";
import { emptyLib, listed, mergeCopy, mergeQuiz, setGone, setPlayed, toCopy, type Lib, type LibChange, type LibEntry, type LibQuiz } from "@harre/core/quiz/library.js";
import { openCopy, packCopy } from "@harre/core/quiz/library-file.js";
import { listSaved, rememberSaved, saveQuiz } from "../../editor/store";
import { makeThumb } from "../../import/thumb";
import { fetchSongs, MediaPack } from "../../net/media";
import { lastPlayed, pickedSame, savePicked, type Picked } from "../home/library";

type Store = "entries" | "quizzes" | "thumbs" | "pics";
/** how many questions this browser had: tells a wiped storage from a new one */
const COUNT = "harre.library";
/** storage blocked: the library lives as long as the page */
let mem: Lib | null = null;
const memPics = { thumbs: new Map<string, Blob>(), pics: new Map<string, Blob>() };
let opened: Promise<IDBDatabase | null> | null = null;

const open = () =>
  (opened ??= new Promise<IDBDatabase | null>((ok) => {
    try {
      const r = indexedDB.open("harre-library", 1);
      r.onupgradeneeded = () => {
        r.result.createObjectStore("entries", { keyPath: "k" });
        r.result.createObjectStore("quizzes", { keyPath: "id" });
        r.result.createObjectStore("thumbs");
        /** full pictures, only of questions that came from a loaded copy: their quiz may be gone from the server */
        r.result.createObjectStore("pics");
      };
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; ok(r.result); };
      r.onerror = r.onblocked = () => ok(null);
    } catch {
      ok(null);
    }
  }));

/** One transaction: read all, change, write what changed. Two tabs can't overwrite each other. */
async function change<T extends object>(fn: (l: Lib) => T & Partial<LibChange>): Promise<{ lib: Lib; out: T }> {
  const db = mem ? null : await open();
  if (db) {
    try {
      const res = await new Promise<{ lib: Lib; out: T }>((ok, no) => {
        const tx = db.transaction(["entries", "quizzes"], "readwrite");
        const es = tx.objectStore("entries"), qs = tx.objectStore("quizzes");
        const a = es.getAll() as IDBRequest<LibEntry[]>, b = qs.getAll() as IDBRequest<LibQuiz[]>;
        let res: { lib: Lib; out: T };
        b.onsuccess = () => {
          try {
            const lib: Lib = { entries: new Map(a.result.map((e) => [e.k, e])), quizzes: new Map(b.result.map((z) => [z.id, z])) };
            const had = new Map(lib.quizzes);
            const out = fn(lib);
            out.put?.forEach((k) => es.put(lib.entries.get(k)!));
            out.del?.forEach((k) => es.delete(k));
            for (const [id, z] of lib.quizzes) if (had.get(id) !== z) qs.put(z);
            res = { lib, out };
          } catch (e) {
            no(e as Error);
            tx.abort();
          }
        };
        tx.oncomplete = () => ok(res);
        tx.onerror = tx.onabort = () => no(tx.error ?? new Error("abort"));
      });
      try { localStorage.setItem(COUNT, String(listed(res.lib).length)); } catch { /* storage blocked */ }
      return res;
    } catch (e) {
      if ((e as Error).message === "bad_copy") throw e;
      mem = await read(); // full or broken: go on in memory
    }
  }
  mem ??= emptyLib();
  const out = fn(mem);
  return { lib: { entries: new Map(mem.entries), quizzes: new Map(mem.quizzes) }, out };
}
async function read(): Promise<Lib> {
  const all = async <T>(s: Store) => (await req<T[]>(s, "readonly", (o) => o.getAll())) ?? [];
  const [es, qs] = await Promise.all([all<LibEntry>("entries"), all<LibQuiz>("quizzes")]);
  return { entries: new Map(es.map((e) => [e.k, e])), quizzes: new Map(qs.map((z) => [z.id, z])) };
}
async function req<T>(store: Store, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T | null> {
  const db = await open();
  if (!db) return null;
  return new Promise((ok) => {
    try {
      const r = fn(db.transaction(store, mode).objectStore(store));
      r.onsuccess = () => ok((r.result as T) ?? null);
      r.onerror = () => ok(null);
    } catch {
      ok(null);
    }
  });
}
const getBlob = async (s: "thumbs" | "pics", path: string) => memPics[s].get(path) ?? (await req<Blob>(s, "readonly", (o) => o.get(path)));
async function putBlob(s: "thumbs" | "pics", path: string, b: Blob) {
  if ((await req(s, "readwrite", (o) => o.put(b, path))) === null) memPics[s].set(path, b);
}
export const thumb = (path: string) => getBlob("thumbs", path);
async function addThumbs(images: Map<string, Blob>) {
  for (const [p, b] of images) {
    if (await thumb(p)) continue;
    const small = await makeThumb(b);
    if (small) await putBlob("thumbs", p, small);
  }
}

// ---------- coming in ----------
/** After every save in the editor. `images` may hold more than the quiz uses. */
export async function noteSaved(id: string, quiz: Quiz, images: Map<string, Blob>) {
  await change((l) => mergeQuiz(l, { id, title: quiz.title, theme: quiz.theme, questions: quiz.questions }, Date.now()));
  const used = new Set(quiz.questions.flatMap(questionImages));
  void addThumbs(new Map([...images].filter(([p]) => used.has(p))));
}
export const notePlayed = (what: string[] | string) => change((l) => setPlayed(l, what, Date.now()));

export interface Opened {
  lib: Lib;
  /** nothing can be kept on this computer */
  blocked: boolean;
  /** the storage had been wiped: how many of the old questions are not there any more */
  wiped: number | null;
  /** titles the server doesn't have, told once */
  lost: string[];
  /** quizzes that could not be read this time */
  later: number;
}
/** Reads the library; quizzes of the home list that are not in it yet are fetched once. */
export async function openLibrary(onStep: (done: number, all: number) => void): Promise<Opened> {
  const db = await open();
  let lib = mem ?? (await read());
  let had = 0;
  try { had = Number(localStorage.getItem(COUNT)) || 0; } catch { /* storage blocked */ }
  const wasEmpty = !lib.entries.size;
  const saved = listSaved();
  const todo = saved.map((z, i) => ({ ...z, i })).filter((z) => { const q = lib.quizzes.get(z.id); return !q?.synced && !q?.lost; });
  const lost: string[] = [];
  let later = 0, done = 0;
  const now = Date.now(), queue = [...todo];
  const one = async (z: (typeof todo)[number]) => {
    const r = await fetch(`/api/quiz/${z.id}`);
    if (r.status === 404) {
      lost.push(z.title || z.id);
      await change((l) => { l.quizzes.set(z.id, { ...(l.quizzes.get(z.id) ?? { id: z.id, title: z.title }), lost: true }); return {}; });
      return;
    }
    if (!r.ok) throw new Error(String(r.status));
    const quiz = (await r.json()) as Quiz;
    await change((l) => mergeQuiz(l, { id: z.id, title: quiz.title, theme: quiz.theme, questions: quiz.questions }, now - z.i * 1000, lastPlayed(z.id)));
    if (quiz.questions.some((q) => questionImages(q).length)) await addThumbs(await packOf(z.id, []).catch(() => new Map<string, Blob>()));
  };
  if (todo.length) {
    onStep(0, todo.length);
    await Promise.all(Array.from({ length: Math.min(4, todo.length) }, async () => {
      for (let z = queue.shift(); z; z = queue.shift()) {
        await one(z).catch(() => { later++; });
        onStep(++done, todo.length);
      }
    }));
    lib = mem ?? (await read());
  }
  const n = listed(lib).length;
  if (wasEmpty && had) try { localStorage.setItem(COUNT, String(n)); } catch { /* storage blocked */ }
  return { lib, blocked: !db || !!mem, wiped: wasEmpty && had > 0 && !!db && !mem ? Math.max(0, had - n) : null, lost, later };
}
/** pictures of the quiz, and the songs of these questions */
async function packOf(id: string, list: readonly Question[]): Promise<Map<string, Blob>> {
  const out = new Map<string, Blob>();
  const { hash } = (await (await fetch(`/api/quiz/${id}/media`)).json()) as { hash: string | null };
  if (!hash) return out;
  const pack = new MediaPack(`/m/${id}/${hash}`);
  await pack.load();
  for (const p of pack.index()) out.set(p, pack.blob(p)!);
  for (const [p, b] of await fetchSongs(`/m/${id}/${hash}`, list)) out.set(p, b);
  return out;
}

export const remove = async (k: string) => (await change((l) => setGone(l, [k], Date.now()))).lib;
export const restore = async (k: string) => (await change((l) => setGone(l, [k], null))).lib;

// ---------- a selection ----------
export interface Made { id: string; editKey: string; n: number; title: string; theme: Theme; missing: { e: LibEntry; why: "source" | "image" | "too_many" }[]; left: LibEntry[] }
export class PickError extends Error { constructor(public code: "overloaded" | "slow" | "nothing_left" | "failed") { super(code); } }

const hasPics = (e: LibEntry) => questionMedia(e.q).length > 0;
export const themeOf = (e: LibEntry, lib: Lib): Theme => { const id = e.src[0]?.quiz ?? e.from; return resolveTheme(lib.quizzes.get(id)?.theme, id); };

async function ask(list: LibEntry[], title: string, theme: Theme | undefined, keep: boolean): Promise<{ id: string; editKey: string; n: number; missing: { i: number; why: "source" | "image" | "too_many" }[] }> {
  const used = new Set<string>();
  const questions = list.map((e) => {
    const id = e.src[0]?.id;
    const { id: _, ...q } = questionToInput(e.q);
    if (!id || used.has(id)) return q;
    used.add(id);
    return { id, ...q };
  });
  const r = await fetch("/api/pick", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ title, theme, keep, questions, from: list.map((e) => (hasPics(e) ? e.from : null)) }) }).catch(() => null);
  const data = (await r?.json().catch(() => null)) as { error?: string; id: string; editKey: string; n: number; missing: { i: number; why: "source" | "image" | "too_many" }[] } | null;
  if (r?.status === 404 && data?.error === "nothing_left") return { ...data, n: 0 };
  if (!r?.ok || !data) throw new PickError(r?.status === 503 ? "overloaded" : r?.status === 429 ? "slow" : "failed");
  return data;
}
/** Pictures that only a loaded copy still has go up once, as a quiz of their own that stands in no list. */
async function rehome(list: LibEntry[]): Promise<Map<string, string>> {
  const moved = new Map<string, string>(), images = new Map<string, Blob>(), full: LibEntry[] = [];
  for (const e of list) {
    const own = await Promise.all(questionMedia(e.q).map(async (p) => [p, await getBlob("pics", p)] as const));
    if (own.some(([, b]) => !b) || images.size + own.length > 120) continue;
    own.forEach(([p, b]) => images.set(p, b!));
    full.push(e);
  }
  if (!full.length) return moved;
  const r = await saveQuiz({ quiz: { harre: 1, title: "-", lang: "vi", questions: full.map((e) => e.q) }, id: null, editKey: null, images, uploaded: new Set() });
  if (!r.ok) return moved;
  await change((l) => {
    const put = new Set<string>();
    for (const e of full) { const x = l.entries.get(e.k); if (x) { l.entries.set(e.k, { ...x, from: r.id }); put.add(e.k); } }
    return { put };
  });
  full.forEach((e) => moved.set(e.k, r.id));
  return moved;
}
async function make(list: LibEntry[], title: string, theme: Theme | undefined, keep: boolean) {
  let r = await ask(list, title, theme, keep);
  if (r.missing.some((m) => m.why !== "too_many")) {
    const moved = await rehome(r.missing.filter((m) => m.why !== "too_many").map((m) => list[m.i]!)).catch(() => new Map<string, string>());
    if (moved.size) {
      list = list.map((e) => (moved.has(e.k) ? { ...e, from: moved.get(e.k)! } : e));
      r = await ask(list, title, theme, keep);
    }
  }
  const out = new Set(r.missing.map((m) => m.i));
  return { ...r, missing: r.missing.map((m) => ({ e: list[m.i]!, why: m.why })), left: list.filter((_, i) => !out.has(i)) };
}

/** "Chơi": the selection as a quiz that lives for 7 days. */
export async function pickToPlay(list: LibEntry[], title: string, theme: Theme): Promise<{ item: Picked; missing: Made["missing"] }> {
  const keys = list.map((e) => `${e.k}.${e.h}.${e.q.timeMs}.${e.q.points}`); // changed since = a new quiz
  const again = pickedSame(list.map((e) => e.k));
  if (again && again.sig === keys.join()) return { item: again, missing: [] };
  const r = await make(list, title, theme, false);
  if (!r.n) throw Object.assign(new PickError("nothing_left"), { missing: r.missing });
  const item: Picked = { id: r.id, editKey: r.editKey, title, n: r.n, theme, keys: r.left.map((e) => e.k), sig: r.missing.length ? "" : keys.join(), at: Date.now() };
  savePicked(item);
  return { item, missing: r.missing };
}
/** "Lưu thành bộ" */
export async function pickToKeep(list: LibEntry[], title: string, theme: Theme): Promise<{ id: string; missing: Made["missing"]; lib: Lib }> {
  const r = await make(list, title, theme, true);
  if (!r.n) throw Object.assign(new PickError("nothing_left"), { missing: r.missing });
  const lib = await adopt(r.id, r.editKey, { title, theme, questions: (await getQuiz(r.id))?.questions ?? r.left.map((e) => e.q) });
  return { id: r.id, missing: r.missing, lib };
}
const getQuiz = async (id: string) => { const r = await fetch(`/api/quiz/${id}`).catch(() => null); return r?.ok ? ((await r.json()) as Quiz) : null; };
async function adopt(id: string, editKey: string, z: { title: string; theme: Theme; questions: Question[] }): Promise<Lib> {
  rememberSaved({ id, editKey, title: z.title, n: z.questions.length, theme: z.theme });
  return (await change((l) => mergeQuiz(l, { id, ...z }, Date.now()))).lib;
}
/** "Lưu thành bộ" after it was played. */
export async function keepPicked(p: Picked, title: string, theme: Theme) {
  const r = await fetch(`/api/quiz/${p.id}/keep`, { method: "PUT", headers: { "content-type": "application/json", "X-Edit-Key": p.editKey }, body: JSON.stringify({ title, theme }) }).catch(() => null);
  if (!r?.ok) throw new PickError(r?.status === 503 ? "overloaded" : r?.status === 429 ? "slow" : "failed");
  const quiz = (await r.json()) as Quiz;
  await adopt(p.id, p.editKey, { title, theme, questions: quiz.questions });
  savePicked(null, p.id);
}

// ---------- full pictures: for the editor and for a copy ----------
/** Pictures of these questions in full size, and their songs. They come as the pack of a throw-away selection, 24 pictures at a time. */
export async function fullPictures(list: LibEntry[], onStep?: (done: number, all: number) => void): Promise<{ pics: Map<string, Blob>; missing: LibEntry[] }> {
  const pics = new Map<string, Blob>(), missing: LibEntry[] = [];
  const rest: LibEntry[] = [];
  for (const e of list) {
    const own = questionMedia(e.q);
    for (const p of own) { const b = pics.get(p) ?? (await getBlob("pics", p)); if (b) pics.set(p, b); }
    if (own.some((p) => !pics.has(p))) rest.push(e);
  }
  const all = rest.length;
  while (rest.length) {
    const part: LibEntry[] = [];
    for (let n = 0; rest.length && part.length < 100 && (!part.length || n + questionMedia(rest[0]!.q).length <= 24); ) { n += questionMedia(rest[0]!.q).length; part.push(rest.shift()!); }
    const r = await make(part, "-", undefined, false);
    missing.push(...r.missing.map((m) => m.e));
    if (r.n) for (const [p, b] of await packOf(r.id, r.left.map((e) => e.q))) pics.set(p, b);
    onStep?.(all - rest.length, all);
  }
  return { pics, missing };
}

export async function copyOut(onStep: (done: number, all: number) => void): Promise<{ file: Blob; n: number; missing: number }> {
  const lib = mem ?? (await read());
  const { pics, missing } = await fullPictures(listed(lib).filter(hasPics), onStep);
  const bytes = new Map<string, Uint8Array>();
  for (const [p, b] of pics) bytes.set(p, new Uint8Array(await b.arrayBuffer()));
  const copy = toCopy(lib);
  return { file: new Blob([packCopy(copy, bytes) as BlobPart], { type: "application/zip" }), n: copy.entries.length, missing: missing.length };
}
/** Throws "bad_copy". */
export async function copyIn(file: Blob): Promise<{ lib: Lib; added: number; bad: number }> {
  const { copy, images } = openCopy(new Uint8Array(await file.arrayBuffer()));
  let before = new Set<string>();
  const { lib, out } = await change((l) => { before = new Set(l.entries.keys()); return mergeCopy(l, copy); });
  const fresh = new Set([...out.put].filter((k) => !before.has(k)).flatMap((k) => questionMedia(lib.entries.get(k)!.q)));
  for (const [p, b] of images) {
    if (!fresh.has(p)) continue;
    const song = p.startsWith("audio/"), blob = new Blob([b as BlobPart], { type: song ? "audio/mpeg" : "image/webp" });
    await putBlob("pics", p, blob);
    if (!song) await addThumbs(new Map([[p, blob]]));
  }
  return { lib, added: out.added, bad: out.bad };
}
