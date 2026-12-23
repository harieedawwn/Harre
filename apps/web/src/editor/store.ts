import type { Quiz, QuizTheme } from "@harre/core";
import { quizToInput } from "@harre/core";

const KEY = "harre.quizzes";
export interface Saved {
  id: string;
  editKey: string;
  title: string;
  /** question count, shown at home */
  n?: number;
  /** colour and ground as written in the quiz ({} = none chosen), for the covers at home */
  theme?: QuizTheme;
}

export function listSaved(): Saved[] {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is Saved => typeof x?.id === "string" && typeof x?.editKey === "string") : [];
  } catch {
    return [];
  }
}
export function rememberSaved(s: Saved) {
  const rest = listSaved().filter((x) => x.id !== s.id);
  localStorage.setItem(KEY, JSON.stringify([s, ...rest]));
}
export function exportSaved(): string {
  return JSON.stringify({ harreQuizzes: 1, list: listSaved() });
}
/** Merge an exported list; returns how many were new. */
export function importSaved(text: string): number {
  const v = JSON.parse(text) as { harreQuizzes?: number; list?: Saved[] };
  if (v.harreQuizzes !== 1 || !Array.isArray(v.list)) throw new Error("bad_list");
  const have = new Set(listSaved().map((x) => x.id));
  const add = v.list.filter((x) => typeof x?.id === "string" && typeof x?.editKey === "string" && !have.has(x.id));
  localStorage.setItem(KEY, JSON.stringify([...listSaved(), ...add.map((x) => ({ id: x.id, editKey: x.editKey, title: String(x.title ?? ""), ...(typeof x.n === "number" ? { n: x.n } : {}), ...(x.theme ? { theme: x.theme } : {}) }))]));
  return add.length;
}

export interface SaveInput {
  quiz: Quiz;
  id: string | null;
  editKey: string | null;
  /** images by path: only the ones not yet on the server need to be sent */
  images: Map<string, Blob>;
  uploaded: Set<string>;
}
export type SaveResult = { ok: true; id: string; editKey: string } | { ok: false; error: string; issues?: { path: string; code: string; message: string }[] };

export async function saveQuiz(inp: SaveInput): Promise<SaveResult> {
  const body = JSON.stringify(quizToInput(inp.quiz));
  let id = inp.id;
  let editKey = inp.editKey;
  const headers = { "content-type": "application/json" };
  let res: Response;
  if (id && editKey) res = await fetch(`/api/quiz/${id}`, { method: "PUT", headers: { ...headers, "X-Edit-Key": editKey }, body });
  else res = await fetch("/api/quiz", { method: "POST", headers, body });
  const data = (await res.json().catch(() => ({}))) as { id?: string; editKey?: string; error?: string; issues?: never[] };
  if (!res.ok) return { ok: false, error: data.error ?? String(res.status), issues: data.issues };
  if (data.id && data.editKey) ({ id, editKey } = data as { id: string; editKey: string });
  for (const [path, blob] of inp.images) {
    if (inp.uploaded.has(path)) continue;
    const r = await fetch(`/api/quiz/${id}/img?path=${encodeURIComponent(path)}`, { method: "PUT", headers: { "X-Edit-Key": editKey!, "content-type": blob.type }, body: blob });
    if (!r.ok) return { ok: false, error: ((await r.json().catch(() => ({}))) as { error?: string }).error ?? String(r.status) };
    inp.uploaded.add(path);
  }
  return { ok: true, id: id!, editKey: editKey! };
}
