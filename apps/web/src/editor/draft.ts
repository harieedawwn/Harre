/** Unsaved work, kept in IndexedDB (images included) so a closed tab or a flat battery loses nothing. */
import type { Quiz } from "@harre/core";

export interface Draft { quiz: Quiz; images: Map<string, Blob>; at: number }
const db = () =>
  new Promise<IDBDatabase>((ok, no) => {
    const r = indexedDB.open("harre", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("drafts");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
async function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  try {
    const d = await db();
    return await new Promise<T>((ok, no) => {
      const tx = d.transaction("drafts", mode);
      const r = fn(tx.objectStore("drafts"));
      tx.oncomplete = () => { d.close(); ok(r.result); };
      tx.onerror = tx.onabort = () => { d.close(); no(tx.error); };
    });
  } catch {
    return null; // private mode or a full disk: the editor works without drafts
  }
}
export const readDraft = async (key: string) => ((await run("readonly", (s) => s.get(key))) as Draft | undefined | null) ?? null;
export const writeDraft = async (key: string, d: Draft) => (await run("readwrite", (s) => s.put(d, key))) !== null;
export const dropDraft = (key: string) => run("readwrite", (s) => s.delete(key));
