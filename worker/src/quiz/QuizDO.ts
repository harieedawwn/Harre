/** One saved quiz per object (name = "quiz:<id>"): JSON + editKey hash. Images and the media pack arrive in P03. */
import type { Quiz } from "@harre/core";
import { DurableObject } from "cloudflare:workers";
import type { Env } from "../env.js";

interface Stored {
  quiz: Quiz;
  editHash: string;
  createdAt: number;
  updatedAt: number;
}

export class QuizDO extends DurableObject<Env> {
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
    return "ok";
  }
}

export function quizStub(env: Env, id: string) {
  return env.QUIZ.get(env.QUIZ.idFromName(`quiz:${id}`), { locationHint: "apac" });
}
