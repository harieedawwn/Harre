/** What a drawing of the tug needs, without saying how it looks: Rope.tsx draws it flat, P16 in 3D. */
import type { TugHostView } from "@harre/core";
import { t } from "../../text/t";

export interface RopeSide { index: 0 | 1; name: string; /** mean points of the last question */ delta: number; members: { id: string; name: string; avatar?: string }[] }
export interface RopeState {
  /** −100 (left has won) … 100 (right has won): before and after the last question */
  from: number;
  to: number;
  sides: [RopeSide, RopeSide];
  winner: 0 | 1 | "draw" | null;
  /** changes when there is a new pull to show */
  key: string;
}
export const sideName = (i: number) => t(i === 0 ? "tug.left" : "tug.right");
export function ropeState(v: TugHostView): RopeState {
  const side = (index: 0 | 1): RopeSide => ({ index, name: sideName(index), delta: v.teams[index]?.delta ?? 0, members: v.teams[index]?.members ?? [] });
  const over = v.phase !== "board";
  return { from: over ? v.pos : v.pos - v.move, to: v.pos, sides: [side(0), side(1)], winner: over ? v.winner : null, key: `${v.qi}${over ? "end" : ""}` };
}
