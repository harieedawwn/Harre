/** Contract between a mode reducer (pure, in core) and the RoomDO shell (I/O only). */
import type { AnyHostView, AnyPlayerView, HostCmd, PickerSettings, ServerMsg, Settings, TeamConfig } from "../protocol.js";
import type { Quiz } from "../quiz/schema.js";
import type { AnswerValue } from "../scoring.js";

/** Events the shell feeds into the reducer. Random values (ids, tokens) come from the shell so reducers stay pure. */
export type RoomEvent =
  | { e: "join"; name: string; token?: string; newId: string; newToken: string }
  | { e: "leave"; playerId: string }
  | { e: "rtt"; playerId: string; rtt: number }
  | { e: "answer"; playerId: string; qid: string; value: AnswerValue; elapsed: number }
  | { e: "hide"; playerId: string; spot: number | null }
  | { e: "vote"; playerId: string; options: number[] }
  | { e: "post"; playerId: string; text: string }
  | { e: "team"; playerId: string; team: number }
  | { e: "host"; cmd: HostCmd }
  | { e: "tick" };

export type Target = "self" | "host" | "players" | { player: string };

export type Out =
  /** send msg; close = close that socket afterwards */
  | { to: Target; msg: ServerMsg; close?: boolean }
  /** views changed: shell sends host view to the host and each player its own view */
  | { to: "views" };

export interface Step<S> {
  state: S;
  out: Out[];
  /** next deadline (epoch ms) or null; the shell keeps exactly one storage alarm */
  alarmAt: number | null;
  /** false = nothing worth persisting (e.g. rtt sample); default true */
  persist?: boolean;
}

export interface InitParams {
  code: string;
  quiz: Quiz;
  settings?: Partial<Settings> | Partial<PickerSettings> | Partial<TeamConfig>;
  now: number;
}

export interface Mode<S, H extends AnyHostView = AnyHostView, P extends AnyPlayerView = AnyPlayerView> {
  id: string;
  init(p: InitParams): S;
  reduce(state: S, ev: RoomEvent, now: number): Step<S>;
  hostView(state: S): H;
  /** null when the player doesn't exist (kicked) */
  playerView(state: S, playerId: string): P | null;
  alarmAt(state: S): number | null;
}
