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
export function markPlayed(id: string, mode: ModeId) {
  try {
    localStorage.setItem(MODE, JSON.stringify({ ...lastModes(), [id]: mode }));
    localStorage.setItem(PLAYED, JSON.stringify({ ...((read(PLAYED) as object) ?? {}), [id]: Date.now() }));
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
