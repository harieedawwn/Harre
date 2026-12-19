import type { QuizDO } from "./quiz/QuizDO.js";
import type { RoomDO } from "./room/RoomDO.js";
import type { UsageDO } from "./usage.js";

export interface Env {
  ROOM: DurableObjectNamespace<RoomDO>;
  QUIZ: DurableObjectNamespace<QuizDO>;
  USAGE: DurableObjectNamespace<UsageDO>;
}
