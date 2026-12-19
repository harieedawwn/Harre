/**
 * Wire protocol (docs/spec/protocol.md). One JSON message per WebSocket frame, shape { t, ... }.
 * Client → server messages are validated with ClientMsg; server → client messages are typed by ServerMsg
 * (zod too, so tests can validate every outgoing frame).
 */
import { z } from "zod";

export const ROOM_CAP = 80;
export const ANSWER_MAX = 80;
export const WALL_MAX = 140;
export const RATE_LIMIT_PER_SEC = 10;
export const ROOM_TTL_MS = 2 * 60 * 60 * 1000;
export const KEEPALIVE_PING = "p";
export const KEEPALIVE_PONG = "q";

// ---------- shared shapes ----------
export const Phase = z.enum(["lobby", "intro", "open", "closed", "reveal", "explain", "board", "podium", "awards", "ended"]);
export type Phase = z.infer<typeof Phase>;

export const Settings = z.object({
  /** when phones get their personal result */
  phoneResult: z.enum(["atBoard", "never"]),
  /** hide the leaderboard for the last 3 questions */
  hideBoardBeforeFinal: z.boolean(),
  /** checkbox questions: partial points */
  partial: z.boolean(),
  /** type-answer: ignore Vietnamese marks for every question */
  ignoreDiacritics: z.boolean(),
  /** allow joining after start (enters at the next question with 0 points) */
  lateJoin: z.boolean(),
  /** intro → open automatically after this many ms (0 = host only) */
  introMs: z.number().int().min(0).max(30000),
  /** closed → reveal automatically after this many ms (0 = host only) */
  closedMs: z.number().int().min(0).max(30000),
});
export type Settings = z.infer<typeof Settings>;

export const DEFAULT_SETTINGS: Settings = {
  phoneResult: "atBoard",
  hideBoardBeforeFinal: false,
  partial: false,
  ignoreDiacritics: false,
  lateJoin: true,
  introMs: 3000,
  closedMs: 1500,
};

export const AnswerValueSchema = z.union([
  z.string().max(ANSWER_MAX),
  z.array(z.string().max(8)).min(1).max(6),
]);

/** Question as anyone may see it before reveal: never correctness. */
export const PublicQuestion = z.object({
  qid: z.string(),
  type: z.enum(["choice", "multi", "text", "info"]),
  prompt: z.string(),
  media: z.string().nullable(),
  choices: z.array(z.object({ id: z.string(), text: z.string(), image: z.string().nullable() })),
  timeMs: z.number(),
  points: z.enum(["standard", "double", "none"]),
  body: z.string().optional(),
});
export type PublicQuestion = z.infer<typeof PublicQuestion>;

export const You = z.object({
  qid: z.string().nullable(),
  correct: z.boolean().nullable(),
  points: z.number(),
  total: z.number(),
  rank: z.number().nullable(),
  streak: z.number(),
});
export type You = z.infer<typeof You>;

const BoardRow = z.object({ id: z.string(), name: z.string(), score: z.number(), rank: z.number(), delta: z.number() });

export const HostView = z.object({
  role: z.literal("host"),
  phase: Phase,
  code: z.string(),
  title: z.string(),
  pack: z.string().nullable().default(null),
  locked: z.boolean(),
  settings: Settings,
  players: z.array(z.object({ id: z.string(), name: z.string(), score: z.number(), connected: z.boolean() })),
  qi: z.number(),
  total: z.number(),
  question: PublicQuestion.nullable(),
  openAt: z.number(),
  closesAt: z.number(),
  answered: z.number(),
  connected: z.number(),
  reveal: z
    .object({
      correct: z.array(z.string()),
      accept: z.array(z.string()),
      distribution: z.record(z.string(), z.number()),
      correctCount: z.number(),
      answered: z.number(),
    })
    .nullable(),
  explain: z.object({ text: z.string(), image: z.string().nullable() }).nullable(),
  board: z
    .object({
      hidden: z.boolean(),
      top: z.array(BoardRow),
      climbers: z.array(z.object({ id: z.string(), name: z.string(), from: z.number(), to: z.number() })),
    })
    .nullable(),
  podium: z.array(BoardRow).nullable(),
  awards: z
    .array(z.object({ id: z.enum(["fastest", "streak", "comeback", "accurate"]), playerId: z.string(), name: z.string(), value: z.number() }))
    .nullable(),
});
export type HostView = z.infer<typeof HostView>;

export const PlayerView = z.object({
  role: z.literal("play"),
  phase: Phase,
  title: z.string(),
  pack: z.string().nullable().default(null),
  qi: z.number(),
  total: z.number(),
  question: PublicQuestion.nullable(),
  openAt: z.number(),
  closesAt: z.number(),
  /** this player already answered the current question (locked screen) */
  answered: z.boolean(),
  /** false for a late joiner until the next question */
  eligible: z.boolean(),
  me: z.object({ id: z.string(), name: z.string() }),
  you: You.nullable(),
});
export type PlayerView = z.infer<typeof PlayerView>;

// ---------- client → server ----------
export const HostCmd = z.discriminatedUnion("t", [
  z.object({ t: z.literal("start") }),
  z.object({ t: z.literal("next") }),
  z.object({ t: z.literal("endQuestion") }),
  z.object({ t: z.literal("skip") }),
  z.object({ t: z.literal("lockRoom"), on: z.boolean() }),
  z.object({ t: z.literal("kick"), playerId: z.string().max(40) }),
  z.object({ t: z.literal("settings"), settings: Settings.partial() }),
  z.object({ t: z.literal("end") }),
]);
export type HostCmd = z.infer<typeof HostCmd>;

export const ClientMsg = z.discriminatedUnion("t", [
  z.object({ t: z.literal("join"), name: z.string().max(200), token: z.string().max(64).optional() }),
  /** c = client clock; rtt = client's best measured rtt so far (lets the server clamp elapsed fairly) */
  z.object({ t: z.literal("sync"), c: z.number(), rtt: z.number().min(0).max(10000).optional() }),
  z.object({ t: z.literal("answer"), qid: z.string().max(16), value: AnswerValueSchema, elapsed: z.number() }),
  ...HostCmd.options,
]);
export type ClientMsg = z.infer<typeof ClientMsg>;

export const HOST_CMDS: ReadonlySet<string> = new Set(HostCmd.options.map((o) => o.shape.t.value));

// ---------- server → client ----------
export const ErrorCode = z.enum(["locked", "full", "kicked", "ended", "started", "name", "noRoom", "badKey", "overloaded"]);
export type ErrorCode = z.infer<typeof ErrorCode>;
export const RejectReason = z.enum(["closed", "stale", "late", "dup", "invalid", "lateJoin"]);
export type RejectReason = z.infer<typeof RejectReason>;

export const ServerMsg = z.discriminatedUnion("t", [
  z.object({ t: z.literal("welcome"), playerId: z.string(), token: z.string(), view: PlayerView }),
  z.object({ t: z.literal("view"), view: PlayerView }),
  z.object({ t: z.literal("host"), view: HostView }),
  z.object({ t: z.literal("sync"), c: z.number(), s: z.number() }),
  z.object({ t: z.literal("locked"), qid: z.string() }),
  z.object({ t: z.literal("rejected"), qid: z.string(), reason: RejectReason }),
  z.object({ t: z.literal("progress"), answered: z.number(), connected: z.number() }),
  z.object({ t: z.literal("you"), ...You.shape }),
  z.object({ t: z.literal("error"), code: ErrorCode }),
  z.object({ t: z.literal("kicked") }),
]);
export type ServerMsg = z.infer<typeof ServerMsg>;

/** Parse one incoming frame; null for anything invalid (ignored by the room). */
export function parseClientMsg(raw: string): ClientMsg | null {
  if (raw.length > 4096) return null;
  try {
    const r = ClientMsg.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}
