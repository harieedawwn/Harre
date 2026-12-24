/**
 * Kéo co: the team battle with two teams and a rope (docs/spec/modes.md "tug").
 * pos −100 … 100: team 0 pulls left (negative), team 1 right. It moves when the question is left behind, never earlier.
 */
import type { TugHostView, TugPlayerView } from "../../protocol.js";
import { leftQuestion, patchOut, stopIfFinished } from "../classic/extend.js";
import type { ClassicState } from "../classic/reducer.js";
import { team, type TeamState } from "../team/reducer.js";
import type { InitParams, Mode, RoomEvent, Step } from "../types.js";

export const TUG_PULL = 40;
export const TUG_END = 100;

export interface TugState extends Omit<TeamState, "mode"> {
  mode: "tug";
  pos: number;
  /** last move of the rope */
  move: number;
  winner: 0 | 1 | "draw" | null;
}
type S = TugState;
const asTeam = (s: S) => s as unknown as TeamState;
const asClassic = (s: S) => s as unknown as ClassicState;

/** averages of the left and the right team for one question → move of the rope */
export function pull(left: number, right: number): number {
  return Math.max(-TUG_PULL, Math.min(TUG_PULL, (TUG_PULL * (right - left)) / 1000));
}
const leaning = (pos: number): 0 | 1 | "draw" => (pos < 0 ? 0 : pos > 0 ? 1 : "draw");

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  // always two teams, whatever the host sends
  const e: RoomEvent = ev.e === "host" && ev.cmd.t === "teamSettings" ? { e: "host", cmd: { t: "teamSettings", settings: { ...ev.cmd.settings, count: 2 } } } : ev;
  let step = team.reduce(asTeam(state), e, now) as unknown as Step<S>;
  const n = step.state;
  if (leftQuestion(asClassic(state), asClassic(n)) && n.winner === null) {
    n.move = pull(n.teamDelta[0] ?? 0, n.teamDelta[1] ?? 0);
    n.pos = Math.max(-TUG_END, Math.min(TUG_END, n.pos + n.move));
    if (Math.abs(n.pos) >= TUG_END) {
      n.winner = leaning(n.pos);
      n.finish = true;
    }
  }
  step = stopIfFinished(asClassic(n), step as unknown as Step<ClassicState>, now) as unknown as Step<S>;
  if (n.winner === null && n.qi >= 0 && ["podium", "awards", "ended"].includes(n.phase)) n.winner = leaning(n.pos);
  return { ...step, out: patchOut(step.out, (id) => playerView(n, id)) };
}

const rope = (s: S) => ({ pos: s.pos, move: s.move, winner: s.winner });

function hostView(s: S): TugHostView {
  return { ...team.hostView(asTeam(s)), mode: "tug", ...rope(s) };
}
function playerView(s: S, id: string): TugPlayerView | null {
  const v = team.playerView(asTeam(s), id);
  // two teams on one rope have no "rank"
  return v && { ...v, you: v.you && { ...v.you, rank: null }, mode: "tug", ...rope(s), ...(v.held ? { winner: null } : {}) };
}
function init(p: InitParams): S {
  return { ...team.init({ ...p, settings: { ...p.settings, count: 2 } }), mode: "tug", pos: 0, move: 0, winner: null } as unknown as S;
}

export const tug: Mode<TugState, TugHostView, TugPlayerView> = {
  id: "tug",
  init,
  reduce,
  hostView,
  playerView,
  alarmAt: (s) => team.alarmAt(asTeam(s)),
  soft: (s, id) => team.soft!(asTeam(s), id),
  seat: (s, teams) => team.seat!(asTeam(s), teams),
};
