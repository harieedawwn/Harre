/** One saved quiz per object (name = "quiz:<id>"): JSON + editKey hash + image rows (SQLite) + media pack builder. */
import { buildPack, imageRefs, resolveTheme, sha256Hex, type PackInput, type Quiz } from "@harre/core";
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";

interface Stored {
  quiz: Quiz;
  editHash: string;
  createdAt: number;
  updatedAt: number;
}

export const MAX_IMAGE_BYTES = 1024 * 1024;
export const MAX_IMAGES = 120;
const MAX_CACHED_PACK = 32 * 1024 * 1024;
const TYPES = new Set(["image/webp", "image/png", "image/jpeg", "image/gif"]);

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
    return (await this.ctx.storage.get<Stored>("q"))?.quiz ?? null;
  }
  /** "missing" | "forbidden" | "ok" */
  async update(quiz: Quiz, editHash: string): Promise<"missing" | "forbidden" | "ok"> {
    const cur = await this.ctx.storage.get<Stored>("q");
    if (!cur) return "missing";
    if (cur.editHash !== editHash) return "forbidden";
    await this.ctx.storage.put("q", { ...cur, quiz, updatedAt: Date.now() } satisfies Stored);
    this.dropUnused(quiz);
    this.cached = null;
    this.version++;
    return "ok";
  }
  private dropUnused(quiz: Quiz) {
    const used = new Set(imageRefs(quiz).map(([, p]) => p));
    for (const r of this.ctx.storage.sql.exec<{ path: string }>("SELECT path FROM images").toArray())
      if (!used.has(r.path)) this.ctx.storage.sql.exec("DELETE FROM images WHERE path = ?", r.path);
  }
  /** Store one already-compressed image under the path the quiz references. */
  async putImage(path: string, type: string, bytes: ArrayBuffer, editHash: string): Promise<"ok" | "missing" | "forbidden" | "too_large" | "bad_type" | "too_many"> {
    const cur = await this.ctx.storage.get<Stored>("q");
    if (!cur) return "missing";
    if (cur.editHash !== editHash) return "forbidden";
    if (!TYPES.has(type)) return "bad_type";
    if (bytes.byteLength > MAX_IMAGE_BYTES) return "too_large";
    const count = this.ctx.storage.sql.exec<{ n: number }>("SELECT count(*) AS n FROM images WHERE path != ?", path).one().n;
    if (count >= MAX_IMAGES) return "too_many";
    const hash = (await sha256Hex(new Uint8Array(bytes))).slice(0, 16);
    this.ctx.storage.sql.exec("INSERT OR REPLACE INTO images (path, hash, type, bytes) VALUES (?, ?, ?, ?)", path, hash, type, bytes);
    this.cached = null;
    this.version++;
    return "ok";
  }
  /** Content hash of the images the quiz references, or null when it has none. Changes whenever any image changes. */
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
    const used = new Set(imageRefs(q).map(([, p]) => p));
    const rows = this.ctx.storage.sql.exec<{ path: string; hash: string }>("SELECT path, hash FROM images ORDER BY path").toArray().filter((r) => used.has(r.path));
    if (!rows.length) return null;
    return (await sha256Hex(rows.map((r) => `${r.path}:${r.hash}`).join("\n"))).slice(0, 16);
  }
  /** One image (for the phone's pinpoint question) of the pack `hash`; null if the quiz changed or the path is not used. */
  async image(hash: string, path: string): Promise<{ type: string; bytes: ArrayBuffer } | null> {
    if ((await this.mediaHash()) !== hash) return null;
    const q = (await this.ctx.storage.get<Stored>("q"))!.quiz;
    if (!imageRefs(q).some(([, p]) => p === path)) return null;
    const r = this.ctx.storage.sql.exec<{ type: string; bytes: ArrayBuffer }>("SELECT type, bytes FROM images WHERE path = ?", path).toArray()[0];
    return r ?? null;
  }
  /** The media pack for `hash`, or null if the quiz changed since (or has no images). */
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

/** A quiz ready for a room: its theme settled (by id when the author chose none) and the path of its media pack when it has images. */
export async function loadQuiz(env: Env, id: string): Promise<Quiz | null> {
  const stub = quizStub(env, id);
  const [q, hash] = await Promise.all([stub.read(), stub.mediaHash()]);
  return q && { ...q, theme: resolveTheme(q.theme, id), ...(hash ? { pack: `/m/${id}/${hash}` } : {}) };
}
