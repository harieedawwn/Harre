/** Contract between a mode reducer (pure, in core) and the RoomDO shell (I/O only). */
import type { AnyHostView, AnyPlayerView, HostCmd, PickerSettings, ServerMsg, Settings, TeaDo, TeamConfig } from "../protocol.js";
import type { Quiz } from "../quiz/schema.js";
import type { AnswerValue } from "../scoring.js";
import type { Drink, TeaStation } from "./tea/rules.js";

/** Events the shell feeds into the reducer. Random values (ids, tokens) come from the shell so reducers stay pure. */
export type RoomEvent =
  | { e: "join"; name: string; token?: string; newId: string; newToken: string; avatar?: string; last?: RestoredAnswer }
  | { e: "leave"; playerId: string }
  /** a player left on purpose: out of the room, not offline (modes/host.ts) */
  | { e: "quit"; playerId: string }
  /** the last projector socket went away; clean = the page was closed, not the line lost */
  | { e: "hostGone"; clean: boolean }
  | { e: "hostBack" }
  | { e: "rtt"; playerId: string; rtt: number }
  | { e: "answer"; playerId: string; qid: string; value: AnswerValue; elapsed: number }
  | { e: "hide"; playerId: string; spot: number | null }
  | { e: "vote"; playerId: string; options: number[] }
  | { e: "post"; playerId: string; text: string }
  | { e: "team"; playerId: string; team: number }
  | { e: "back"; playerId: string; side: 0 | 1 }
  | { e: "tea"; playerId: string; n: number; do: TeaDo }
  | { e: "teaOrder"; playerId: string; shop: 0 | 1; drink: Drink }
  | { e: "teaSeat"; playerId: string; station: TeaStation }
  | { e: "teaName"; playerId: string; name: string }
  | { e: "hand"; playerId: string; up: boolean }
  | { e: "host"; cmd: HostCmd }
  | { e: "avatar"; playerId: string; avatar: string }
  | { e: "guess"; playerId: string; qid: string; band: number }
  /** the object was rebuilt from storage: merge what sockets kept. restarted = no socket survived */
  | { e: "wake"; online: string[]; soft: Soft[]; restarted: boolean }
  /** who is really connected, some seconds after a restart */
  | { e: "presence"; online: string[] }
  | { e: "tick" };

/** An answer the server already acked, proven by its receipt. */
export interface RestoredAnswer {
  qid: string;
  value: AnswerValue;
  elapsed: number;
}
/** Small per-player data that lives in the socket attachment until the next save (Mode.soft). Plain JSON. */
export type Soft = { id: string } & Record<string, unknown>;

export type Target = "self" | "host" | "players" | { player: string };

export type Out =
  /** send msg; close = close that socket afterwards */
  | { to: Target; msg: ServerMsg; close?: boolean }
  /** views changed: shell sends host view to the host and each player its own view */
  | { to: "views" }
  /** only the host view changed; the shell may throttle it */
  | { to: "hostView" };

export interface Step<S> {
  state: S;
  out: Out[];
  /** next deadline (epoch ms) or null; the shell keeps exactly one storage alarm */
  alarmAt: number | null;
  /** like alarmAt without cosmetic flushes; when set, the shell uses it and lets the host ask for the flush */
  hardAlarmAt?: number | null;
  /** false = nothing worth persisting (e.g. rtt sample); "soft" = kept in the player's socket until the next save; default true */
  persist?: boolean | "soft";
}

export interface InitParams {
  code: string;
  quiz: Quiz;
  settings?: Partial<Settings> | Partial<PickerSettings> | Partial<TeamConfig> | Record<string, unknown>;
  now: number;
}

/** structuredClone without copying the quiz (large, never changes during a game). */
export function cloneState<S extends { quiz: Quiz }>(state: S): S {
  const { quiz, ...rest } = state;
  return { ...structuredClone(rest), quiz } as S;
}

/** Someone the host typed: no phone, never waited for. `on` = shown in the teams of this game. */
export interface Typed {
  id: string;
  name: string;
  avatar: string;
  on: boolean;
}

export interface Mode<S, H extends AnyHostView = AnyHostView, P extends AnyPlayerView = AnyPlayerView> {
  id: string;
  init(p: InitParams): S;
  reduce(state: S, ev: RoomEvent, now: number): Step<S>;
  hostView(state: S): H;
  /** null when the player doesn't exist (kicked) */
  playerView(state: S, playerId: string): P | null;
  alarmAt(state: S): number | null;
  /** what a soft step must keep for this player */
  soft?(state: S, playerId: string): Soft | null;
  /**
   * Moves every clock of the state by `ms`. A mode that has it stands still while the projector is away: events get the
   * time at which it left, and the clocks go on when it is back. Leave it out when a mode can go on without a projector.
   */
  shift?(state: S, ms: number): S;
  /** soft steps outside the lobby are saved at most this often; without it once per question */
  saveMs?: number;
  /** after a switch: the host's teams (person id → team), or null to deal */
  seat?(state: S, teams: Record<string, number> | null): void;
}
