/**
 * Routes (docs/spec/architecture.md "Routing"):
 *   POST /api/rooms            {quizId? | quiz?, settings?} → {code, hostKey, warn}
 *   GET  /ws/<code>?role=host&key=<hostKey> | ?role=play  → RoomDO WebSocket
 *   POST /api/quiz             quiz JSON → {id, editKey}
 *   GET  /api/quiz/<id>        → quiz
 *   PUT  /api/quiz/<id>        quiz JSON, header X-Edit-Key → {ok}
 *   GET  /api/usage            → {day, rooms, warn}
 *   GET  /m/<quizId>/<hash>    media pack (P03)
 * Static assets of apps/web are served by the assets binding (P02).
 */
import { parseQuiz, type Quiz, type Settings } from "@harre/core";
import sample from "@harre/core/quiz/samples/sample-vi.json";
import type { Env } from "./env.js";
import { quizStub } from "./quiz/QuizDO.js";
import { roomStub } from "./room/RoomDO.js";
import { usageStub } from "./usage.js";
import { isOverload, json, randomCode, randomId, randomKey, sha256 } from "./util.js";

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

function sampleQuiz(): Quiz {
  const r = parseQuiz(sample);
  if (!r.ok) throw new Error("sample quiz invalid");
  return r.quiz;
}

async function createRoom(req: Request, env: Env): Promise<Response> {
  const body = ((await readJson(req)) ?? {}) as { quizId?: unknown; quiz?: unknown; settings?: Partial<Settings> };
  let quiz: Quiz;
  if (typeof body.quizId === "string") {
    if (!QUIZ_ID.test(body.quizId)) throw new HttpError(400, "bad_id");
    const q = await quizStub(env, body.quizId).read();
    if (!q) throw new HttpError(404, "no_quiz");
    quiz = q;
  } else if (body.quiz !== undefined) {
    const r = parseQuiz(body.quiz);
    if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
    quiz = r.quiz;
  } else {
    quiz = sampleQuiz();
  }
  const hostKey = randomKey();
  const settings = body.settings && typeof body.settings === "object" ? body.settings : undefined;
  for (let i = 0; i < 8; i++) {
    const code = randomCode();
    if (await roomStub(env, code).init({ code, quiz, hostKey, settings })) {
      const usage = await usageStub(env).hit();
      return json({ code, hostKey, warn: usage.warn }, 201);
    }
  }
  throw new HttpError(503, "no_code");
}

async function quizRoutes(req: Request, env: Env, id: string | null): Promise<Response> {
  if (req.method === "POST" && id === null) {
    const r = parseQuiz(await readJson(req));
    if (!r.ok) throw new HttpError(400, "invalid_quiz", { issues: r.issues });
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
      const qm = path.match(/^\/api\/quiz(?:\/([^/]+))?$/);
      if (qm) return await quizRoutes(req, env, qm[1] ?? null);
      if (path === "/api/usage" && req.method === "GET") return json(await usageStub(env).read());
      if (path.startsWith("/m/")) return json({ error: "not_found" }, 404); // media pack: P03
      return json({ error: "not_found" }, 404);
    } catch (e) {
      if (e instanceof HttpError) return json({ error: e.code, ...e.extra }, e.status);
      if (isOverload(e)) return json({ error: "overloaded" }, 503);
      console.error(e);
      return json({ error: "internal" }, 500);
    }
  },
} satisfies ExportedHandler<Env>;
