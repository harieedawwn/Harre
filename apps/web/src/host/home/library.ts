/** The quiz list of this browser (key shared with editor/store.ts) plus what home adds: question count and last played. */
export interface LibraryItem { id: string; title: string; n?: number; at?: number }
const KEY = "harre.quizzes", PLAYED = "harre.played";
const read = (k: string): unknown => { try { return JSON.parse(localStorage.getItem(k) ?? "null"); } catch { return null; } };

/** Most recently played or edited first; the sample is not in here. */
export function library(): LibraryItem[] {
  const v = read(KEY), played = (read(PLAYED) ?? {}) as Record<string, number>;
  if (!Array.isArray(v)) return [];
  return v.filter((x) => typeof x?.id === "string").map((x) => ({ id: x.id, title: String(x.title || x.id), n: typeof x.n === "number" ? x.n : undefined, at: played[x.id] }));
}
export function markPlayed(id: string) {
  try {
    localStorage.setItem(PLAYED, JSON.stringify({ ...((read(PLAYED) as object) ?? {}), [id]: Date.now() }));
  } catch { /* storage blocked */ }
}
/** Quizzes saved before the count was stored: ask the server once and keep it. */
export async function fillCounts(items: LibraryItem[]): Promise<boolean> {
  const todo = items.filter((x) => x.n === undefined).slice(0, 12);
  const got = new Map<string, number>();
  await Promise.all(todo.map(async (x) => {
    const r = await fetch(`/api/quiz/${x.id}`).catch(() => null);
    if (r?.ok) got.set(x.id, ((await r.json()) as { questions: unknown[] }).questions.length);
  }));
  const v = read(KEY);
  if (!got.size || !Array.isArray(v)) return false;
  try { localStorage.setItem(KEY, JSON.stringify(v.map((x) => (got.has(x?.id) ? { ...x, n: got.get(x.id) } : x)))); } catch { return false; }
  return true;
}
