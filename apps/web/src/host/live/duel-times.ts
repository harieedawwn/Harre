/** What the picture and the words of a duel share. No three.js here. */
import type { CupPhase } from "@harre/core";

/** ms after the entrance began: the second one has the stage, then both do */
export const SHOW_B = 1150, SHOW_BOTH = 2300;
export interface DuelState {
  figs: readonly { id: string; name: string; code: string }[];
  phase: CupPhase;
  /** the entrance: the first alone, the second alone, both at their desks */
  beat: "a" | "b" | "both";
  at: number;
  closesAt: number;
  /** the server's clock, standing still in a pause */
  clock: () => number;
  turn: 0 | 1 | null;
  sent: readonly [boolean, boolean];
  right: readonly [boolean | null, boolean | null] | null;
  picked: readonly [boolean, boolean];
  winner: 0 | 1 | null;
  /** the champion has the stage */
  solo: boolean;
}
