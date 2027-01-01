/** Mode registry: one line per mode. */
import { classic } from "./classic/reducer.js";
import { picker } from "./picker/reducer.js";
import { poll } from "./poll/reducer.js";
import { wall } from "./wall/reducer.js";
import { split } from "./split/reducer.js";
import { tug } from "./tug/reducer.js";
import { race } from "./race/reducer.js";
import { cup } from "./cup/reducer.js";
import { tea } from "./tea/reducer.js";
import { team } from "./team/reducer.js";
import { hall } from "./hall/reducer.js";
import { inHall } from "./hall/hall.js";
import { withHost } from "./host.js";
import type { Mode } from "./types.js";

const all: Record<string, Mode<any>> = {
  classic,
  picker,
  poll,
  wall,
  team,
  tug,
  race,
  cup,
  tea,
  split,
  hall,
};
/** every lobby is the hall (sitting down, hands, speakers); every room can lose its projector, be closed and be left */
export const modes: Record<string, Mode<any>> = Object.fromEntries(Object.entries(all).map(([id, m]) => [id, withHost(inHall(m))]));
export { HOST_LEFT_MS, HOST_LOST_MS } from "./host.js";
export { canSwitch, missingPlayers, missingTeams, switchRoom, type RosterPick } from "./switch.js";
export type { Mode, Out, RoomEvent, Step, Target, InitParams, Soft, RestoredAnswer, Typed } from "./types.js";
export { classic, type ClassicState } from "./classic/reducer.js";
export { picker, type PickerState } from "./picker/reducer.js";
export { PACE_MS, planSeek, buildPath, pickWeight, weightedSample, rng, hash32, crowdSlots, slotStand, manualLeg, seekPlan, MANUAL_GRAB_MS, type SeekPlan, type SeekerPose } from "./picker/logic.js";
export { gridOf } from "./picker/nav.js";
export { PICKER_MAPS, MAP_IDS, heightAt, clearance, type MapId, type PickerMap, type Spot, type P2, type Obstacle, type Floor } from "./picker/maps.js";
export { route, planLeg, sampleLeg, routeLength, headingTo, wrapPi, type Leg, type Pose } from "./picker/nav.js";
export { poll, tally, HOST_PUSH_MS, type PollState } from "./poll/reducer.js";
export { wall, cleanPost, type WallState } from "./wall/reducer.js";
export { wordCounts, normalizeWord } from "./wall/logic.js";
export { team, type TeamState } from "./team/reducer.js";
export { tug, tugPull, TUG_STEP, READY_MS, TOO_FAST_MS, type TugState } from "./tug/reducer.js";
export { race, RACE_READY_MS, type RaceState } from "./race/reducer.js";
export { LENGTHS, type RaceLength } from "./race/pace.js";
export { cup, CUP_MAX, type CupState } from "./cup/reducer.js";
export { tea, type TeaState } from "./tea/reducer.js";
export { split, splitPeople, type SplitState } from "./split/reducer.js";
export { hallOf, type HallState } from "./hall/hall.js";
export { assignSeats, Flock, type Walker } from "./hall/flock.js";
export { HALL, HALL_MIC, PICTURE, toPicture, fromPicture, STAGE, TIERS, BLOCK, LAMP, SPEAK_H, hallPoint, hallSeats, micPlaces, inside } from "./hall/map.js";
