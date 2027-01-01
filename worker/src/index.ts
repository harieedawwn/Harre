/**
 * Routes (docs/spec/architecture.md "Routing"):
 *   POST /api/rooms            {quizId? | quiz?, settings?, mode?: any id in core modes} → {code, hostKey, warn}
 *   GET  /api/rooms/<code>     → {ok} | 404 | 503: why a WebSocket could not open
 *   POST /api/rooms/<code>/end {hostKey} → {ok}: closes the room for everybody, also when the host has no socket
 *   GET  /ws/<code>?role=host&key=<hostKey> | ?role=play  → RoomDO WebSocket
 *   POST /api/quiz             quiz JSON → {id, editKey}
 *   GET  /api/quiz/<id>        → quiz
 *   PUT  /api/quiz/<id>        quiz JSON, header X-Edit-Key → {ok}
 *   PUT  /api/quiz/<id>/keep   {title, theme?}, header X-Edit-Key → the quiz (a played selection stays)
 *   POST /api/pick             {title, theme?, questions, from: (quizId|null)[], keep?} → {id, editKey, n, missing: [{i, why}]}
 *                              (questions out of any quizzes become one quiz; pictures are copied here; deleted after 7 days unless kept)
 *   GET  /api/usage            → {day, rooms, warn}
 *   PUT  /api/quiz/<id>/img?path=images/a.webp   image bytes (≤ 1 MB) or path=audio/a.mp3 (≤ 600 KB), header X-Edit-Key → {ok}
 *   GET  /api/quiz/<id>/media  → {hash|null}  (hash of the media pack)
 *   GET  /m/<quizId>/<hash>    media pack: one binary, immutable cache
 *   GET  /m/<quizId>/<hash>/<file>  one image of the pack (phone pinpoint only)
 *   GET  /m/<quizId>/<hash>/audio/<file>  one cut of a song (projector and editor)
 * Static assets of apps/web are served by the assets binding (P02).
 */
import { modes, parseQuiz, type Quiz } from "@harre/core";
import type { Env } from "./env.js";
import { loadQuiz, quizStub } from "./quiz/QuizDO.js";
import { sampleQuiz } from "./quiz/sample.js";
import { roomStub } from "./room/RoomDO.js";
import { usageStub } from "./usage.js";
import { caller, isOverload, json, randomCode, randomId, randomKey, sha256 } from "./util.js";

export { QuizDO } from "./quiz/QuizDO.js";
export { RoomDO } from "./room/RoomDO.js";
export { UsageDO } from "./usage.js";

const MAX_BODY = 512 * 1024;
const QUIZ_ID = /^[0-9A-Za-z]{8}$/;

async function readJson(req: Request): Promise<unknown> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > MAX_BODY) throw new HttpError(413, "too_large");
  const text = await req.text();
  if (text.length > MAX_BODY) throw new HttpError(413, "too_large");
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, "bad_json");
  }
}

class HttpError extends Error {
  constructor(
    public status: number,
    public code: string,
    public extra: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** One quiz out of questions from many. What can't be put together is reported, the rest is made. */
async function pick(req: Request, env: Env): Promise<Response> {
  const body = ((await readJson(req)) ?? {}) as { title?: unknown; theme?: unknown; questions?: unknown; from?: unknown; keep?: unknown };
  const r = parseQuiz({ harre: 1, title: body.title, theme: body.theme, questions: body.questions });
  if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
  const from = body.from;
  if (!Array.isArray(from) || from.length !== r.quiz.questions.length) throw new HttpError(400, "bad_from");
  const sources = from.map((x: unknown) => (typeof x === "string" && QUIZ_ID.test(x) ? x : null));
  if (!(await usageStub(env).make(await caller(req), "pick"))) throw new HttpError(429, "slow");
  const editKey = randomKey();
  const editHash = await sha256(editKey);
  for (let i = 0; i < 4; i++) {
    const id = randomId(8);
    const made = await quizStub(env, id).assemble(r.quiz, sources, editHash, body.keep !== true);
    if (made.taken) continue;
    if (!made.n) throw new HttpError(404, "nothing_left", { missing: made.missing });
    return json({ id, editKey, n: made.n, missing: made.missing }, 201);
  }
  throw new HttpError(503, "no_id");
}

async function createRoom(req: Request, env: Env): Promise<Response> {
  const body = ((await readJson(req)) ?? {}) as { quizId?: unknown; quiz?: unknown; settings?: Record<string, unknown>; mode?: unknown };
  const mode = typeof body.mode === "string" && Object.hasOwn(modes, body.mode) ? body.mode : "classic";
  let quiz: Quiz;
  if (typeof body.quizId === "string") {
    if (!QUIZ_ID.test(body.quizId)) throw new HttpError(400, "bad_id");
    const q = await loadQuiz(env, body.quizId);
    if (!q) throw new HttpError(404, "no_quiz");
    quiz = q;
  } else if (body.quiz !== undefined) {
    const r = parseQuiz(body.quiz);
    if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
    quiz = r.quiz;
  } else {
    quiz = sampleQuiz();
  }
  const usage = await usageStub(env).hit(await caller(req));
  if (usage.full) throw new HttpError(503, "overloaded");
  if (usage.slow) throw new HttpError(429, "slow");
  const hostKey = randomKey();
  const settings = body.settings && typeof body.settings === "object" ? body.settings : undefined;
  for (let i = 0; i < 8; i++) {
    const code = randomCode();
    if (await roomStub(env, code).init({ code, quiz, hostKey, settings, mode })) {
      return json({ code, hostKey, warn: usage.warn }, 201);
    }
  }
  throw new HttpError(503, "no_code");
}

async function quizRoutes(req: Request, env: Env, id: string | null): Promise<Response> {
  if (req.method === "POST" && id === null) {
    const r = parseQuiz(await readJson(req));
    if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
    if (!(await usageStub(env).make(await caller(req), "quiz"))) throw new HttpError(429, "slow");
    const editKey = randomKey();
    const editHash = await sha256(editKey);
    for (let i = 0; i < 4; i++) {
      const newId = randomId(8);
      if (await quizStub(env, newId).create(r.quiz, editHash)) return json({ id: newId, editKey }, 201);
    }
    throw new HttpError(503, "no_id");
  }
  if (id === null || !QUIZ_ID.test(id)) throw new HttpError(404, "not_found");
  if (req.method === "GET") {
    const q = await quizStub(env, id).read();
    return q ? json(q) : json({ error: "not_found" }, 404);
  }
  if (req.method === "PUT") {
    const key = req.headers.get("X-Edit-Key") ?? "";
    if (!key) throw new HttpError(403, "forbidden");
    const r = parseQuiz(await readJson(req));
    if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
    const res = await quizStub(env, id).update(r.quiz, await sha256(key));
    if (res === "missing") throw new HttpError(404, "not_found");
    if (res === "forbidden") throw new HttpError(403, "forbidden");
    return json({ ok: true });
  }
  throw new HttpError(405, "method");
}

const IMG_PATH = /^(images|audio)\/[\w.\-]{1,100}$/;

async function keepQuiz(req: Request, env: Env, id: string): Promise<Response> {
  if (req.method !== "PUT") throw new HttpError(405, "method");
  if (!QUIZ_ID.test(id)) throw new HttpError(404, "not_found");
  const body = ((await readJson(req)) ?? {}) as { title?: unknown; theme?: unknown };
  const r = parseQuiz({ harre: 1, title: body.title, theme: body.theme, questions: [{ type: "info", prompt: "-" }] });
  if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
  const res = await quizStub(env, id).keep(r.quiz.title, r.quiz.theme, await sha256(req.headers.get("X-Edit-Key") ?? ""));
  if (res === "missing") throw new HttpError(404, "not_found");
  if (res === "forbidden") throw new HttpError(403, "forbidden");
  return json(res);
}

async function quizMedia(req: Request, env: Env, id: string, kind: "img" | "media", url: URL): Promise<Response> {
  if (!QUIZ_ID.test(id)) throw new HttpError(404, "not_found");
  const stub = quizStub(env, id);
  if (kind === "media" && req.method === "GET") return json({ hash: await stub.mediaHash() });
  if (kind === "img" && req.method === "PUT") {
    const key = req.headers.get("X-Edit-Key") ?? "";
    const p = url.searchParams.get("path") ?? "";
    if (!key) throw new HttpError(403, "forbidden");
    if (!IMG_PATH.test(p)) throw new HttpError(400, "bad_path");
    const len = Number(req.headers.get("content-length") ?? 0);
    if (len > 1024 * 1024 + 16) throw new HttpError(413, "too_large");
    const type = (req.headers.get("content-type") ?? "").split(";")[0]!.trim();
    const res = await stub.putImage(p, type, await req.arrayBuffer(), await sha256(key));
    if (res === "missing") throw new HttpError(404, "not_found");
    if (res === "forbidden") throw new HttpError(403, "forbidden");
    if (res === "too_large") throw new HttpError(413, "too_large");
    if (res === "bad_type") throw new HttpError(415, "bad_type");
    if (res === "too_many" || res === "songs_full") throw new HttpError(409, res);
    return json({ ok: true });
  }
  throw new HttpError(405, "method");
}

async function mediaPack(req: Request, env: Env, id: string, hash: string): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const buf = await quizStub(env, id).pack(hash);
  if (!buf) return json({ error: "not_found" }, 404);
  const res = new Response(buf, { headers: { "content-type": "application/octet-stream", "cache-control": "public, max-age=31536000, immutable" } });
  await cache.put(req.url, res.clone());
  return res;
}

/** One file: an image only for pinpoint on phones (everything else uses the single pack request), or a song for the projector. */
async function mediaFile(req: Request, env: Env, id: string, hash: string, path: string): Promise<Response> {
  const cache = (caches as unknown as { default: Cache }).default;
  const hit = await cache.match(req.url);
  if (hit) return hit;
  const img = await quizStub(env, id).image(hash, path);
  if (!img) return json({ error: "not_found" }, 404);
  const res = new Response(img.bytes, { headers: { "content-type": img.type, "cache-control": "public, max-age=31536000, immutable" } });
  await cache.put(req.url, res.clone());
  return res;
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      const ws = path.match(/^\/ws\/(\d{6})$/);
      if (ws) {
        if (req.headers.get("Upgrade")?.toLowerCase() !== "websocket") return new Response("expected websocket", { status: 426 });
        return await roomStub(env, ws[1]!).fetch(req);
      }
      if (path === "/api/rooms" && req.method === "POST") return await createRoom(req, env);
      const rm = path.match(/^\/api\/rooms\/(\d{6})$/);
      if (rm && req.method === "GET") return (await roomStub(env, rm[1]!).exists()) ? json({ ok: true }) : json({ error: "no_room" }, 404);
      const re = path.match(/^\/api\/rooms\/(\d{6})\/end$/);
      if (re && req.method === "POST") {
        const { hostKey } = ((await readJson(req)) ?? {}) as { hostKey?: unknown };
        if (typeof hostKey !== "string" || !(await roomStub(env, re[1]!).end(hostKey))) throw new HttpError(404, "no_room");
        return json({ ok: true });
      }
      const qm = path.match(/^\/api\/quiz(?:\/([^/]+))?$/);
      if (qm) return await quizRoutes(req, env, qm[1] ?? null);
      if (path === "/api/pick" && req.method === "POST") return await pick(req, env);
      const qk = path.match(/^\/api\/quiz\/([^/]+)\/keep$/);
      if (qk) return await keepQuiz(req, env, qk[1]!);
      const qs = path.match(/^\/api\/quiz\/([^/]+)\/(img|media)$/);
      if (qs) return await quizMedia(req, env, qs[1]!, qs[2] as "img" | "media", url);
      if (path === "/api/usage" && req.method === "GET") return json(await usageStub(env).read());
      const mm = path.match(/^\/m\/([0-9A-Za-z]{8})\/([0-9a-f]{16})$/);
      if (mm && req.method === "GET") return await mediaPack(req, env, mm[1]!, mm[2]!);
      const mi = path.match(/^\/m\/([0-9A-Za-z]{8})\/([0-9a-f]{16})\/(audio\/)?([\w.\-]{1,100})$/);
      if (mi && req.method === "GET") return await mediaFile(req, env, mi[1]!, mi[2]!, `${mi[3] ?? "images/"}${mi[4]!}`);
      return json({ error: "not_found" }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code, ...e.extra }, e.status);
      if (isOverload(e)) return json({ error: "overloaded" }, 503);
      console.error(e);
      return json({ error: "internal" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
