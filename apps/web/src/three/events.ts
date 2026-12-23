/** Things that make a noise in the 3D world, with a place. P16 turns them into sound; nothing here plays audio. */
export type WorldEventName =
  | "step" | "run" | "land" | "drop" | "count" | "scatter" | "rustle" | "peek" | "listen" | "fake" | "hen" | "bush" | "door" | "catch" | "startled" | "reveal" | "sack" | "cheer" | "whoosh";
export interface WorldEvent {
  name: WorldEventName;
  x: number;
  y: number;
  z: number;
  /** -1 left … 1 right on screen */
  pan: number;
  /** metres to the camera */
  far: number;
  /** what it happened to, e.g. the spot id, so material and size can be chosen */
  what?: string;
  /** 0…1 */
  power: number;
}
type Fn = (e: WorldEvent) => void;
const subs = new Set<Fn>();
export const onWorld = (f: Fn): (() => void) => {
  subs.add(f);
  return () => subs.delete(f);
};
export const emitWorld = (e: WorldEvent) => subs.forEach((f) => f(e));
