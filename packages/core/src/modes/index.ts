/** Mode registry: one line per mode. */
import { classic } from "./classic/reducer.js";
import type { Mode } from "./types.js";

export const modes: Record<string, Mode<any>> = {
  classic,
};
export type { Mode, Out, RoomEvent, Step, Target, InitParams } from "./types.js";
export { classic, type ClassicState } from "./classic/reducer.js";
