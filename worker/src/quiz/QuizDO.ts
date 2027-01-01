/** One saved quiz per object (name = "quiz:<id>"): JSON + editKey hash + image rows (SQLite) + media pack builder. */
import { buildPack, imageRefs, onOffer, questionMedia, resolveTheme, SONG_MAX_BYTES, SONGS_MAX_BYTES, sha256Hex, type PackInput, type Question, type Quiz, type QuizTheme } from "@harre/core";
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";

interface Stored {
  quiz: Quiz;
  editHash: string;
  createdAt: number;
  updatedAt: number;
  /** a selection that was only played: deleted at this time unless somebody keeps it */
  until?: number;
}
interface Img { path: string; type: string; hash: string; bytes: ArrayBuffer }
/** why a question of a selection was left out */
export type PickMissing = { i: number; why: "source" | "image" | "too_many" };
export type PickResult = { taken: true } | { taken?: false; n: number; missing: PickMissing[] };

export const MAX_IMAGE_BYTES = 1024 * 1024;
/** pictures and songs */
export const MAX_IMAGES = 120;
export const PICK_TTL = 7 * 24 * 3600 * 1000;
/** one answer between two objects stays well under the 32 MB limit */
const LEND_BYTES = 8 * 1024 * 1024;
const LENDERS = 6;
const MAX_CACHED_PACK = 32 * 1024 * 1024;
const TYPES = new Set(["image/webp", "image/png", "image/jpeg", "image/gif"]), SONG_TYPE = "audio/mpeg";
const isAudio = (path: string) => path.startsWith("audio/");
/** every file the quiz uses */
const usedBy = (quiz: Quiz) => new Set(quiz.questions.flatMap(questionMedia));

export class QuizDO extends DurableObject<Env> {
  /** built once per content hash and kept while the object lives (a big pack is not held) */
  private cached: { hash: string | null; pack: ArrayBuffer | null } | null = null;
  /** changes with every write, so a hash computed meanwhile is not cached */
  private version = 0;
  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.storage.sql.exec("CREATE TABLE IF NOT EXISTS images (path TEXT PRIMARY KEY, hash TEXT NOT NULL, type TEXT NOT NULL, bytes BLOB NOT NULL)");
  }
  /** false if the id is already taken */
  async create(quiz: Quiz, editHash: string): Promise<boolean> {
    if (await this.ctx.storage.get("q")) return false;
    const now = Date.now();
    await this.ctx.storage.put("q", { quiz, editHash, createdAt: now, updatedAt: now } satisfies Stored);
    return true;
  }
  async read(): Promise<Quiz | null> {
    const quiz = (await this.ctx.storage.get<Stored>("q"))?.quiz;
    return quiz ? onOffer(quiz) : null;
  }
  /** "missing" | "forbidden" | "ok" */
  async update(quiz: Quiz, editHash: string): Promise<"missing" | "forbidden" | "ok"> {
    const cur = await this.ctx.storage.get<Stored>("q");
    if (!cur) return "missing";
    if (cur.editHash !== editHash) return "forbidden";
    await this.keepAs(cur, quiz);
    return "ok";
  }
  /** "Lưu thành bộ" on a selection that was played: it stays, under this title and look. */
  async keep(title: string, theme: QuizTheme | undefined, editHash: string): Promise<"missing" | "forbidden" | Quiz> {
    const cur = await this.ctx.storage.get<Stored>("q");
    if (!cur) return "missing";
    if (cur.editHash !== editHash) return "forbidden";
    const quiz: Quiz = { ...cur.quiz, title, ...(theme ? { theme } : {}) };
    await this.keepAs(cur, quiz);
    return quiz;
  }
  private async keepAs({ until, ...cur }: Stored, quiz: Quiz) {
    if (until) await this.ctx.storage.deleteAlarm();
    await this.ctx.storage.put("q", { ...cur, quiz, updatedAt: Date.now() } satisfies Stored);
    this.cached = null;
    this.version++;
  }
  /** Files the quiz no longer uses stay for the question library; the oldest make room when the quiz is full. */
  private makeRoom(quiz: Quiz, songs = false) {
    const used = usedBy(quiz);
    const old = this.ctx.storage.sql.exec<{ path: string }>("SELECT path FROM images ORDER BY rowid").toArray().find((r) => !used.has(r.path) && (!songs || isAudio(r.path)));
    if (old) this.ctx.storage.sql.exec("DELETE FROM images WHERE path = ?", old.path);
    return !!old;
  }

  /** Turns questions of any quizzes into this quiz; the pictures come straight from the objects that hold them. `from[i]` = the quiz with the pictures of question i. */
  async assemble(quiz: Quiz, from: (string | null)[], editHash: string, temp: boolean): Promise<PickResult> {
    if (await this.ctx.storage.get("q")) return { taken: true };
    const missing: PickMissing[] = [];
    const wanted = new Set<string>(), bySource = new Map<string, Set<string>>();
    quiz.questions.forEach((q, i) => {
      const need = questionMedia(q).map((p) => [from[i], p] as const);
      if (!need.length) return;
      if (!from[i]) return void missing.push({ i, why: "source" });
      const more = new Set(need.map(([s, p]) => `${s}|${p}`).filter((x) => !wanted.has(x)));
      if (wanted.size + more.size > MAX_IMAGES) return void missing.push({ i, why: "too_many" });
      more.forEach((x) => wanted.add(x));
      const set = bySource.get(from[i]) ?? new Set<string>();
      need.forEach(([, p]) => set.add(p));
      bySource.set(from[i], set);
    });
    const got = new Map<string, string>(), gone = new Set<string>(), names = new Map<string, string>();
    const take = async (source: string, paths: string[]) => {
      while (paths.length) {
        const r = await quizStub(this.env, source).lend(paths);
        if (!r) return void gone.add(source);
        for (const x of r.images) {
          // two quizzes may use one name for different pictures
          const path = (names.get(x.path) ?? x.hash) === x.hash ? x.path : x.type === SONG_TYPE ? `audio/${x.hash}.mp3` : `images/${x.hash}.${x.type.split("/")[1]}`;
          if (!names.has(path)) this.ctx.storage.sql.exec("INSERT INTO images (path, hash, type, bytes) VALUES (?, ?, ?, ?)", path, x.hash, x.type, x.bytes);
          names.set(path, x.hash);
          got.set(`${source}|${x.path}`, path);
        }
        paths = r.left;
      }
    };
    try {
      const queue = [...bySource];
      await Promise.all(Array.from({ length: Math.min(LENDERS, queue.length) }, async () => {
        for (let x = queue.shift(); x; x = queue.shift()) await take(x[0], [...x[1]]);
      }));
      const out = new Set(missing.map((m) => m.i));
      const questions: Question[] = [];
      quiz.questions.forEach((q, i) => {
        if (out.has(i)) return;
        const at = (p: string) => got.get(`${from[i]}|${p}`);
        if (questionMedia(q).some((p) => !at(p))) return void missing.push({ i, why: gone.has(from[i]!) ? "source" : "image" });
        const fix = <T extends string | null>(p: T) => (p ? at(p)! : p);
        const c = { ...q, qid: `q${questions.length + 1}`, image: fix(q.image), explain: q.explain && { ...q.explain, image: fix(q.explain.image) } } as Question;
        if (c.type === "choice" || c.type === "multi") c.choices = c.choices.map((x) => ({ ...x, image: fix(x.image) }));
        if (c.type === "song") c.audio = fix(c.audio);
        questions.push(c);
      });
      missing.sort((a, b) => a.i - b.i);
      if (!questions.length) {
        await this.ctx.storage.deleteAll();
        return { n: 0, missing };
      }
      const now = Date.now(), until = temp ? now + PICK_TTL : undefined;
      await this.ctx.storage.put("q", { quiz: { ...quiz, questions }, editHash, createdAt: now, updatedAt: now, ...(until ? { until } : {}) } satisfies Stored);
      if (until) await this.ctx.storage.setAlarm(until);
      return { n: questions.length, missing };
    } catch (e) {
      await this.ctx.storage.deleteAll();
      throw e;
    }
  }
  /** Pictures for a selection, as many as fit in one answer; `left` = ask again. Unknown paths are simply not there. null = no such quiz. */
  async lend(paths: string[]): Promise<{ images: Img[]; left: string[] } | null> {
    if (!(await this.ctx.storage.get("q"))) return null;
    const images: Img[] = [];
    let size = 0, i = 0;
    for (; i < paths.length && size < LEND_BYTES; i++) {
      const r = this.ctx.storage.sql.exec<{ path: string; type: string; hash: string; bytes: ArrayBuffer }>("SELECT path, type, hash, bytes FROM images WHERE path = ?", paths[i]!).toArray()[0];
      if (r) images.push(r), (size += r.bytes.byteLength);
    }
    return { images, left: paths.slice(i) };
  }
  override async alarm() {
    const until = (await this.ctx.storage.get<Stored>("q"))?.until;
    if (!until) return;
    if (Date.now() < until) return this.ctx.storage.setAlarm(until);
    await this.ctx.storage.deleteAll();
    this.cached = null;
    this.version++;
  }
  /** Store one already-compressed image or cut of a song under the path the quiz references. */
  async putImage(path: string, type: string, bytes: ArrayBuffer, editHash: string): Promise<"ok" | "missing" | "forbidden" | "too_large" | "bad_type" | "too_many" | "songs_full"> {
    const cur = await this.ctx.storage.get<Stored>("q");
    if (!cur) return "missing";
    if (cur.editHash !== editHash) return "forbidden";
    const song = isAudio(path);
    if (song ? type !== SONG_TYPE : !TYPES.has(type)) return "bad_type";
    if (bytes.byteLength > (song ? SONG_MAX_BYTES : MAX_IMAGE_BYTES)) return "too_large";
    const songs = () => this.ctx.storage.sql.exec<{ n: number | null }>("SELECT sum(length(bytes)) AS n FROM images WHERE path LIKE 'audio/%' AND path != ?", path).one().n ?? 0;
    while (song && songs() + bytes.byteLength > SONGS_MAX_BYTES) if (!this.makeRoom(cur.quiz, true)) return "songs_full";
    const count = this.ctx.storage.sql.exec<{ n: number }>("SELECT count(*) AS n FROM images WHERE path != ?", path).one().n;
    if (count >= MAX_IMAGES && !this.makeRoom(cur.quiz)) return "too_many";
    const hash = (await sha256Hex(new Uint8Array(bytes))).slice(0, 16);
    this.ctx.storage.sql.exec("INSERT OR REPLACE INTO images (path, hash, type, bytes) VALUES (?, ?, ?, ?)", path, hash, type, bytes);
    this.cached = null;
    this.version++;
    return "ok";
  }
  /** Content hash of the images and songs the quiz references, or null when it has none. Changes whenever any of them changes. */
  async mediaHash(): Promise<string | null> {
    if (this.cached) return this.cached.hash;
    const version = this.version;
    const hash = await this.computeHash();
    if (version === this.version) this.cached = { hash, pack: null };
    return hash;
  }
  private async computeHash(): Promise<string | null> {
    const q = (await this.ctx.storage.get<Stored>("q"))?.quiz;
    if (!q) return null;
    const used = usedBy(q);
    const rows = this.ctx.storage.sql.exec<{ path: string; hash: string }>("SELECT path, hash FROM images ORDER BY path").toArray().filter((r) => used.has(r.path));
    if (!rows.length) return null;
    return (await sha256Hex(rows.map((r) => `${r.path}:${r.hash}`).join("\n"))).slice(0, 16);
  }
  /** One image (for the phone's pinpoint question) or song of the quiz at `hash`; null if the quiz changed or the path is not used. */
  async image(hash: string, path: string): Promise<{ type: string; bytes: ArrayBuffer } | null> {
    if ((await this.mediaHash()) !== hash) return null;
    const q = (await this.ctx.storage.get<Stored>("q"))!.quiz;
    if (!usedBy(q).has(path)) return null;
    const r = this.ctx.storage.sql.exec<{ type: string; bytes: ArrayBuffer }>("SELECT type, bytes FROM images WHERE path = ?", path).toArray()[0];
    return r ?? null;
  }
  /** The media pack for `hash`: the images, songs come one by one. null if the quiz changed since (or has no files). */
  async pack(hash: string): Promise<ArrayBuffer | null> {
    if ((await this.mediaHash()) !== hash) return null;
    if (this.cached?.pack) return this.cached.pack;
    const q = (await this.ctx.storage.get<Stored>("q"))!.quiz;
    const used = new Set(imageRefs(q).map(([, p]) => p));
    const inputs: PackInput[] = this.ctx.storage.sql
      .exec<{ path: string; type: string; bytes: ArrayBuffer }>("SELECT path, type, bytes FROM images ORDER BY path")
      .toArray()
      .filter((r) => used.has(r.path))
      .map((r) => ({ path: r.path, type: r.type, bytes: new Uint8Array(r.bytes) }));
    const out = buildPack(inputs);
    const pack = out.buffer.slice(out.byteOffset, out.byteOffset + out.byteLength) as ArrayBuffer;
    if (this.cached?.hash === hash && pack.byteLength <= MAX_CACHED_PACK) this.cached.pack = pack;
    return pack;
  }
}

export function quizStub(env: Env, id: string) {
  return env.QUIZ.get(env.QUIZ.idFromName(`quiz:${id}`), { locationHint: "apac" });
}

/** A quiz ready for a room: its theme settled (by id when the author chose none) and the path of its media pack when it has images or songs. */
export async function loadQuiz(env: Env, id: string): Promise<Quiz | null> {
  const stub = quizStub(env, id);
  const [q, hash] = await Promise.all([stub.read(), stub.mediaHash()]);
  return q && { ...q, theme: resolveTheme(q.theme, id), ...(hash ? { pack: `/m/${id}/${hash}` } : {}) };
}
