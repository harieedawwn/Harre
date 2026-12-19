/**
 * Free-plan usage guard. UsageDO (singleton "usage") counts rooms created per UTC day; the host shows a soft
 * warning above 70 % of the estimated daily budget (docs/spec/architecture.md "Request budget per game").
 */
import { DurableObject } from "cloudflare:workers";
import type { Env } from "./env.js";

/** ~100k DO requests/day ÷ ~150 per 42-player game, rounded down for safety */
export const ROOMS_PER_DAY_BUDGET = 500;
export const WARN_RATIO = 0.7;

export interface Usage {
  day: string;
  rooms: number;
  warn: boolean;
}

const today = () => new Date().toISOString().slice(0, 10);

export class UsageDO extends DurableObject<Env> {
  async hit(): Promise<Usage> {
    const day = today();
    const prev = (await this.ctx.storage.get<{ day: string; rooms: number }>("u")) ?? { day, rooms: 0 };
    const cur = prev.day === day ? { day, rooms: prev.rooms + 1 } : { day, rooms: 1 };
    await this.ctx.storage.put("u", cur);
    return { ...cur, warn: cur.rooms >= ROOMS_PER_DAY_BUDGET * WARN_RATIO };
  }
  async read(): Promise<Usage> {
    const day = today();
    const cur = (await this.ctx.storage.get<{ day: string; rooms: number }>("u")) ?? { day, rooms: 0 };
    const rooms = cur.day === day ? cur.rooms : 0;
    return { day, rooms, warn: rooms >= ROOMS_PER_DAY_BUDGET * WARN_RATIO };
  }
}

export function usageStub(env: Env) {
  return env.USAGE.get(env.USAGE.idFromName("usage"));
}
