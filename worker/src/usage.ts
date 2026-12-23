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

export interface Usage {
  day: string;
  rooms: number;
  warn: boolean;
  /** the day's budget is spent: no new rooms */
  full: boolean;
}
const usage = (day: string, rooms: number): Usage => ({ day, rooms, warn: rooms >= ROOMS_PER_DAY_BUDGET * WARN_RATIO, full: rooms >= ROOMS_PER_DAY_BUDGET });

const today = () => new Date().toISOString().slice(0, 10);

export class UsageDO extends DurableObject<Env> {
  private u: { day: string; rooms: number } | null = null;
  private async today() {
    this.u ??= (await this.ctx.storage.get<{ day: string; rooms: number }>("u")) ?? null;
    const day = today();
    return this.u?.day === day ? this.u : { day, rooms: 0 };
  }
  /** Counts one room; when the budget is spent nothing is counted and `full` is true. */
  async hit(): Promise<Usage> {
    const cur = await this.today();
    const now = usage(cur.day, cur.rooms);
    if (now.full) return now;
    this.u = { day: cur.day, rooms: cur.rooms + 1 };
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
