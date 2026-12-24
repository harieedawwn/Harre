/**
 * Free-plan usage guard. UsageDO (singleton "usage") counts rooms created per UTC day; the host shows a soft
 * warning above 70 % of the estimated daily budget (docs/spec/architecture.md "Request budget per game").
 */
import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env.js";

/**
 * A 42 × 20 classic game writes ≤ 250 rows (worker/test/load.test.ts) of the 100,000 a day. At the limit every write
 * fails, for running games too, so new rooms are refused first.
 */
export const ROOMS_PER_DAY_BUDGET = 400;
export const WARN_RATIO = 0.7;
/** One address an hour: a whole school shares one. A quiz costs more rows than a room but is made once, a selection for every game. */
export const PER_HOUR = { room: 40, quiz: 120, pick: 120 } as const;
export type Made = keyof typeof PER_HOUR;
/** quizzes and selections are counted in memory; every so many of them the count is saved, so that a sleep forgives little */
const SAVE_EVERY = 10;
const HOUR = 3_600_000;

export interface Usage {
  day: string;
  rooms: number;
  warn: boolean;
  /** the day's budget is spent: no new rooms */
  full: boolean;
  /** this address made too many in the last hour */
  slow: boolean;
}
/** `by`: what an address made in the current hour, `[hour, rooms, quizzes, picks]` */
type By = Record<string, [number, number, number, number]>;
interface Saved { day: string; rooms: number; by?: By }
const SLOT: Record<Made, 1 | 2 | 3> = { room: 1, quiz: 2, pick: 3 };
const usage = (day: string, rooms: number): Usage => ({ day, rooms, warn: rooms >= ROOMS_PER_DAY_BUDGET * WARN_RATIO, full: rooms >= ROOMS_PER_DAY_BUDGET, slow: false });

const today = () => new Date().toISOString().slice(0, 10);

export class UsageDO extends DurableObject<Env> {
  private u: Saved | null = null;
  private by: By = {};
  private async today() {
    if (!this.u) {
      this.u = (await this.ctx.storage.get<Saved>("u")) ?? null;
      this.by = { ...this.u?.by, ...this.by };
    }
    const day = today();
    return this.u?.day === day ? this.u : { day, rooms: 0 };
  }
  /** false = `who` made as many as one address may in an hour. Counts it otherwise. */
  private allow(who: string | null, what: Made): boolean {
    if (!who) return true;
    const hour = Math.floor(Date.now() / HOUR);
    for (const k of Object.keys(this.by)) if (this.by[k]![0] !== hour) delete this.by[k];
    const mine = (this.by[who] ??= [hour, 0, 0, 0]);
    if (mine[SLOT[what]] >= PER_HOUR[what]) return false;
    mine[SLOT[what]]++;
    return true;
  }
  /** Quizzes and selections: is this address still allowed to make one? */
  async make(who: string | null, what: "quiz" | "pick"): Promise<boolean> {
    const cur = await this.today();
    if (!this.allow(who, what)) return false;
    if (who && this.by[who]![SLOT[what]] % SAVE_EVERY === 0) await this.ctx.storage.put("u", (this.u = { ...cur, by: this.by }));
    return true;
  }
  /** Counts one room; when the budget is spent or the address made too many, nothing is counted and `full` or `slow` is true. */
  async hit(who: string | null = null): Promise<Usage> {
    const cur = await this.today();
    const now = usage(cur.day, cur.rooms);
    if (now.full) return now;
    if (!this.allow(who, "room")) return { ...now, slow: true };
    this.u = { day: cur.day, rooms: cur.rooms + 1, by: this.by };
    await this.ctx.storage.put("u", this.u);
    return { ...usage(this.u.day, this.u.rooms), full: false };
  }
  async read(): Promise<Usage> {
    const cur = await this.today();
    return usage(cur.day, cur.rooms);
  }
}

export function usageStub(env: Env) {
  return env.USAGE.get(env.USAGE.idFromName("usage"));
}
