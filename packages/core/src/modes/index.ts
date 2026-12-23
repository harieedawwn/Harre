/** Mode registry: one line per mode. */
import { classic } from "./classic/reducer.js";
import { picker } from "./picker/reducer.js";
import { poll } from "./poll/reducer.js";
import { wall } from "./wall/reducer.js";
import { split } from "./split/reducer.js";
import { tug } from "./tug/reducer.js";
import { race } from "./race/reducer.js";
import { cup } from "./cup/reducer.js";
import { team } from "./team/reducer.js";
import type { Mode } from "./types.js";

export const modes: Record<string, Mode<any>> = {
  classic,
  picker,
  poll,
  wall,
  team,
  tug,
  race,
  cup,
  split,
};
export { canSwitch, switchRoom } from "./switch.js";
export type { Mode, Out, RoomEvent, Step, Target, InitParams, Soft, RestoredAnswer } from "./types.js";
export { classic, type ClassicState } from "./classic/reducer.js";
export { picker, type PickerState } from "./picker/reducer.js";
export { spotLayout, SEEKER_START, PACE_MS, planSeek, buildPath, pickWeight, weightedSample, rng } from "./picker/logic.js";
export { poll, tally, HOST_PUSH_MS, type PollState } from "./poll/reducer.js";
export { wall, cleanPost, type WallState } from "./wall/reducer.js";
export { wordCounts, normalizeWord } from "./wall/logic.js";
export { team, type TeamState } from "./team/reducer.js";
export { tug, pull, type TugState } from "./tug/reducer.js";
export { race, raceStep, stride, places, type RaceState } from "./race/reducer.js";
export { cup, bracketSize, bracketOrder, type CupState } from "./cup/reducer.js";
export { split, splitPeople, type SplitState } from "./split/reducer.js";
