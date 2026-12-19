/** Scoring rules (docs/spec/protocol.md "Scoring defaults"). Pure functions, no state. */
import type { PointsMode, Question } from "./quiz/schema.js";
import { answerMatches } from "./text-normalize.js";

export const BASE_POINTS = 1000;
export const STREAK_START = 3;
export const STREAK_STEP = 100;
export const STREAK_CAP = 500;

const MULT: Record<PointsMode, number> = { standard: 1, double: 2, none: 0 };

/** round(1000 × (1 − (elapsed/timeMs)/2)) × multiplier; elapsed clamped to [0, timeMs]. */
export function timePoints(elapsed: number, timeMs: number, mode: PointsMode = "standard"): number {
  const e = Math.min(Math.max(elapsed, 0), timeMs);
  return Math.round(BASE_POINTS * (1 - e / timeMs / 2)) * MULT[mode];
}

/** Bonus for the n-th consecutive correct answer: +100 from the 3rd, +100 per extra step, cap +500. */
export function streakBonus(streak: number): number {
  return streak < STREAK_START ? 0 : Math.min(STREAK_CAP, (streak - STREAK_START + 1) * STREAK_STEP);
}

export type AnswerValue = string | string[];

export interface Judged {
  /** fully correct (counts for streak) */
  correct: boolean;
  /** points before streak bonus */
  points: number;
}

export interface JudgeOptions {
  partial?: boolean;
  ignoreDiacritics?: boolean;
}

/** Judge one answer. Returns null when the value's shape doesn't fit the question (rejected). */
export function judge(q: Question, value: AnswerValue, elapsed: number, opts: JudgeOptions = {}): Judged | null {
  switch (q.type) {
    case "info":
      return null;
    case "choice": {
      if (typeof value !== "string") return null;
      const c = q.choices.find((x) => x.id === value);
      if (!c) return null;
      return { correct: c.correct, points: c.correct ? timePoints(elapsed, q.timeMs, q.points) : 0 };
    }
    case "multi": {
      if (!Array.isArray(value) || value.length === 0) return null;
      const picked = new Set(value);
      if (picked.size !== value.length || value.some((v) => !q.choices.some((c) => c.id === v))) return null;
      const right = q.choices.filter((c) => c.correct);
      const cp = right.filter((c) => picked.has(c.id)).length;
      const wp = picked.size - cp;
      const correct = cp === right.length && wp === 0;
      const full = timePoints(elapsed, q.timeMs, q.points);
      if (correct) return { correct, points: full };
      if (!opts.partial) return { correct, points: 0 };
      return { correct, points: Math.round(full * Math.max(0, (cp - wp) / right.length)) };
    }
    case "text": {
      if (typeof value !== "string") return null;
      const ok = answerMatches(value, q.accept, q.ignoreDiacritics || !!opts.ignoreDiacritics);
      return { correct: ok, points: ok ? timePoints(elapsed, q.timeMs, q.points) : 0 };
    }
  }
}

/**
 * Accepted elapsed (anti-cheat + fairness): clamp(phoneElapsed, max(0, serverElapsed − rtt − 300), serverElapsed),
 * then into [0, timeMs].
 */
export function acceptedElapsed(phoneElapsed: number, recvAt: number, openAt: number, rtt: number, timeMs: number): number {
  const serverElapsed = Math.max(0, recvAt - openAt);
  const lo = Math.max(0, serverElapsed - rtt - 300);
  const e = Math.min(Math.max(Number.isFinite(phoneElapsed) ? phoneElapsed : serverElapsed, lo), serverElapsed);
  return Math.min(Math.max(e, 0), timeMs);
}

/** Grace after closesAt for a player with this rtt: min(1500, 500 + rtt/2). */
export function lateGrace(rtt: number): number {
  return Math.min(1500, 500 + rtt / 2);
}
