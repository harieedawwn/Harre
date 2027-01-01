import type { QuizDO } from "./quiz/QuizDO.js";
import type { RoomDO } from "./room/RoomDO.js";
import type { UsageDO } from "./usage.js";

export interface Env {
  ROOM: DurableObjectNamespace<RoomDO>;
  QUIZ: DurableObjectNamespace<QuizDO>;
  USAGE: DurableObjectNamespace<UsageDO>;
  /** "1" only under Playwright (apps/web/playwright.config.ts); never in wrangler.jsonc */
  E2E?: string;
}
