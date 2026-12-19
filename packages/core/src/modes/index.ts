/** Mode registry: one line per mode. */
import { classic } from "./classic/reducer.js";
import { picker } from "./picker/reducer.js";
import type { Mode } from "./types.js";

export const modes: Record<string, Mode<any>> = {
  classic,
  picker,
};
export type { Mode, Out, RoomEvent, Step, Target, InitParams } from "./types.js";
export { classic, type ClassicState } from "./classic/reducer.js";
export { picker, type PickerState } from "./picker/reducer.js";
export { spotLayout, SEEKER_START, PACE_MS, planSeek, buildPath, pickWeight, weightedSample, rng } from "./picker/logic.js";
