/** The quiz list of this browser (key shared with editor/store.ts) plus what home adds: question count and last played. */
import { resolveTheme, type Theme } from "@harre/core";
import type { ModeId } from "../modes";

export interface LibraryItem { id: string; title: string; n?: number; at?: number; theme: Theme; /** the mode it was last played in */ mode?: ModeId }
const KEY = "harre.quizzes", PLAYED = "harre.played", MODE = "harre.lastMode";
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };

const lastModes = () => (read(MODE) ?? {}) as Record<string, ModeId>;
export const lastMode = (id: string): ModeId | undefined => lastModes()[id];
/** Most recently played or edited first; the sample is not in here. */
export function library(): LibraryItem[] {
  const v = read(KEY), played = (read(PLAYED) ?? {}) as Record<string, number>, mode = lastModes();
  if (!Array.isArray(v)) return [];
  return v.filter((x) => typeof x?.id === "string").map((x) => ({ id: x.id, title: String(x.title || x.id), n: typeof x.n === "number" ? x.n : undefined, at: played[x.id], theme: resolveTheme(x.theme, x.id), mode: mode[x.id] }));
}
const saved = (): { id?: unknown }[] => { const v = read(KEY); return Array.isArray(v) ? v : []; };
const store = (list: unknown[]) => { try { localStorage.setItem(KEY, JSON.stringify(list)); } catch { /* storage blocked */ } };
/** a deleted quiz as stored, and where it was */
export interface Removed { entry: { id?: unknown }; at: number; before?: unknown }
export function removeQuiz(id: string): Removed | null {
  const all = saved(), at = all.findIndex((x) => x?.id === id);
  if (at < 0) return null;
  store(all.filter((_, i) => i !== at));
  return { entry: all[at]!, at, before: all[at - 1]?.id };
}
/** Back behind its old neighbour, into the list as it is now. */
export function restoreQuiz({ entry, at, before }: Removed) {
  const all = saved();
  if (all.some((x) => x?.id === entry.id)) return;
  const i = all.findIndex((x) => x?.id === before);
  all.splice(before === undefined ? 0 : i < 0 ? at : i + 1, 0, entry);
  store(all);
}
/** A selection from the question library that was only played: not in the home list, gone from the server after 7 days. */
export interface Picked { id: string; editKey: string; title: string; n: number; theme: Theme; /** its library entries, in order */ keys: string[]; /** those entries as they were then */ sig: string; at: number }
const PICKED = "harre.picked", TICKS = "harre.library.ticks";
const pickedAll = () => { const v = read(PICKED); return (Array.isArray(v) ? v as Picked[] : []).filter((x) => Date.now() - x.at < 6.5 * 864e5); };
export const picked = (id: string | undefined): Picked | undefined => (id ? pickedAll().find((x) => x.id === id) : undefined);
/** the same selection again needs no new quiz */
export const pickedSame = (keys: string[]): Picked | undefined => pickedAll().find((x) => x.keys.join() === keys.join());
export function savePicked(p: Picked | null, drop?: string) {
  try { localStorage.setItem(PICKED, JSON.stringify([...(p ? [p] : []), ...pickedAll().filter((x) => x.id !== (p?.id ?? drop))].slice(0, 40))); } catch { /* storage blocked */ }
}
export const pickedItem = (p: Picked): LibraryItem => ({ id: p.id, title: p.title, n: p.n, theme: p.theme, mode: lastMode("picked") });
/** what is ticked in the library, until it is played */
export const ticks = {
  read: (): string[] => { try { const v = JSON.parse(sessionStorage.getItem(TICKS) ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x) => typeof x === "string") : []; } catch { return []; } },
  write: (keys: string[]) => { try { if (keys.length) sessionStorage.setItem(TICKS, JSON.stringify(keys)); else sessionStorage.removeItem(TICKS); } catch { /* storage blocked */ } },
};
export const lastPlayed = (id: string): number => ((read(PLAYED) ?? {}) as Record<string, number>)[id] ?? 0;
export function markPlayed(id: string, mode: ModeId) {
  const p = picked(id);
  if (id) void import("../library/store").then((m) => m.notePlayed(p ? p.keys : id)).catch(() => {});
  if (p) id = "picked";
  try {
    localStorage.setItem(MODE, JSON.stringify({ ...lastModes(), [id]: mode }));
    if (!p) localStorage.setItem(PLAYED, JSON.stringify({ ...((read(PLAYED) as object) ?? {}), [id]: Date.now() }));
  } catch { /* storage blocked */ }
}
/** Quizzes saved before the count or the theme was stored: ask the server once and keep the answer. */
export async function fillCounts(items: LibraryItem[]): Promise<boolean> {
  const v = read(KEY);
  if (!Array.isArray(v)) return false;
  const todo = v.filter((x) => items.some((i) => i.id === x?.id) && (x.n === undefined || x.theme === undefined)).slice(0, 12);
  const got = new Map<string, { n: number; theme: object }>();
  await Promise.all(todo.map(async (x) => {
    const r = await fetch(`/api/quiz/${x.id}`).catch(() => null);
    if (!r?.ok) return;
    const q = (await r.json()) as { questions: unknown[]; theme?: object };
    got.set(x.id, { n: q.questions.length, theme: q.theme ?? {} });
  }));
  const now = read(KEY); // may have changed while asking
  if (!got.size || !Array.isArray(now)) return false;
  try { localStorage.setItem(KEY, JSON.stringify(now.map((x) => (got.has(x?.id) ? { ...x, ...got.get(x.id) } : x)))); } catch { return false; }
  return true;
}
