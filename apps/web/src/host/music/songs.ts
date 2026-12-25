/** The host's own songs: files of this computer, kept in its browser (IndexedDB), never uploaded. */
import { measure } from "../../sound/music/loudness";

export interface Song { id: string; name: string; blob: Blob; /** dB that bring it near −16 LUFS, at most 6 either way */ gain: number }
const TARGET = -16, MOST = 6, CEILING = -1;
/** decoding a whole hour only to measure it could cost a gigabyte */
const LONGEST = 15 * 60;

let list: readonly Song[] = [];
const subs = new Set<() => void>();
export const songs = () => list;
export const onSongs = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
const set = (x: readonly Song[]) => { list = x; subs.forEach((f) => f()); };

const db = new Promise<IDBDatabase | null>((ok) => {
  try {
    const r = indexedDB.open("harre.music", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("songs", { keyPath: "id" });
    r.onsuccess = () => ok(r.result);
    r.onerror = () => ok(null);
  } catch { ok(null); }
});
/** without storage (private window, disk full) the songs last until the page closes */
async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | null> {
  const d = await db;
  if (!d) return null;
  return new Promise((ok) => {
    try {
      const tx = d.transaction("songs", mode), r = f(tx.objectStore("songs"));
      tx.oncomplete = () => ok(r.result);
      tx.onerror = tx.onabort = () => ok(null);
    } catch { ok(null); }
  });
}
void store("readonly", (s) => s.getAll() as IDBRequest<Song[]>).then((x) => x?.length && set([...x.sort((a, b) => (a.id < b.id ? -1 : 1)), ...list]));

/** seconds, or null when this browser cannot play it */
function length(url: string): Promise<number | null> {
  return new Promise((ok) => {
    const a = new Audio();
    a.preload = "metadata";
    a.onloadedmetadata = () => ok(a.duration);
    a.onerror = () => ok(null);
    a.src = url;
  });
}
async function gainOf(blob: Blob, secs: number): Promise<number> {
  if (!(secs <= LONGEST)) return -3;
  try {
    const { lufs, peak } = await measure(await new OfflineAudioContext(2, 1, 44100).decodeAudioData(await blob.arrayBuffer()));
    return Number.isFinite(lufs) ? Math.max(-MOST, Math.min(MOST, TARGET - lufs, CEILING - peak)) : 0;
  } catch {
    return -3;
  }
}

/** @returns names of the files that cannot be played here; `added` hears of each song as soon as it is ready */
export async function add(files: readonly File[], added: (s: Song) => void): Promise<string[]> {
  const bad: string[] = [];
  for (const [i, f] of files.entries()) {
    const url = URL.createObjectURL(f), secs = await length(url);
    URL.revokeObjectURL(url);
    if (secs === null) { bad.push(f.name); continue; }
    const song: Song = { id: `${Date.now().toString(36).padStart(9, "0")}-${String(i).padStart(3, "0")}`, name: f.name.replace(/\.\w{2,4}$/, ""), blob: f, gain: await gainOf(f, secs) };
    set([...list, song]);
    void store("readwrite", (s) => s.put(song));
    added(song);
  }
  return bad;
}
export function remove(id: string): void {
  set(list.filter((x) => x.id !== id));
  void store("readwrite", (s) => s.delete(id));
}
