/**
 * Coming and going, the same for every mode (docs/spec/protocol.md "Leaving"): the projector goes away and comes back,
 * the host closes the room, a player leaves for good. `withHost` adds it to a mode without the mode knowing.
 *
 * While the projector is away a mode with `shift` stands still: nobody can read the question, so no clock runs, answers
 * already read are still taken, and on return every clock goes on where it stopped.
 */
import type { AnyHostView, AnyPlayerView } from "../protocol.js";
import type { Quiz } from "../quiz/schema.js";
import { withoutSongs, type LeftSongs } from "../quiz/song.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "./types.js";

/** the page was closed or left: the room ends after this long */
export const HOST_LEFT_MS = 60_000;
/** the connection was lost: more patience */
export const HOST_LOST_MS = 10 * 60_000;

interface Room {
  phase: string;
  banned: string[];
  players: { id: string; token: string }[];
  watchers?: { id: string; token: string }[];
  lastActivity: number;
  /** no projector since `at`; the room ends at `endAt` */
  away?: { at: number; endAt: number };
  /** closed for good, unlike `ended`, after which the same room can play again */
  shut?: boolean;
  /** questions this mode cannot play, kept for the next game in the room (`withSongs`) */
  songs?: LeftSongs;
  quiz?: Quiz;
}

export function withHost<S extends Room>(mode: Mode<any>): Mode<S> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const extra = (s: S) => ({ ...(s.away && !s.shut ? { away: true } : {}), ...(s.shut ? { shut: true } : {}) });
  const dress = <V extends AnyPlayerView | AnyHostView>(s: S, v: V): V => (s.away || s.shut ? { ...v, ...extra(s) } : v);
  const hostView = (s: S): AnyHostView => (s.shut || s.songs ? { ...mode.hostView(s), ...(s.shut ? { shut: true } : {}), ...(s.songs ? { songs: s.songs.length } : {}) } : mode.hostView(s));
  /** only classic plays songs; a tool has no questions and hands the quiz on as it is */
  const init = (p: InitParams): S => {
    const s = mode.init(p) as S, left = mode.id !== "classic" && "qi" in s ? withoutSongs(p.quiz) : null;
    return left?.songs.length ? { ...(mode.init({ ...p, quiz: left.quiz }) as S), songs: left.songs } : s;
  };
  const playerView = (s: S, id: string) => {
    const v = mode.playerView(s, id);
    return v && dress(s, v);
  };
  const patch = (s: S, out: readonly Out[]): Out[] =>
    !s.away && !s.shut ? [...out] : out.map((o) => ("msg" in o && (o.msg.t === "welcome" || o.msg.t === "view") ? { ...o, msg: { ...o.msg, view: dress(s, o.msg.view) } } : o));
  const frozen = (s: S) => !!s.away && !!mode.shift;

  /** the mode's deadlines, or none while it stands still, and the end of a room without a projector */
  const due = (s: S, at: number | null): number | null => {
    if (s.shut || !s.away) return s.shut ? null : at;
    return Math.min(s.away.endAt, (frozen(s) ? null : at) ?? Infinity);
  };
  const wrap = (s: S, step: Step<S>): Step<S> => ({
    ...step,
    state: s,
    out: patch(s, step.out),
    alarmAt: due(s, step.alarmAt),
    ...(step.hardAlarmAt !== undefined ? { hardAlarmAt: due(s, step.hardAlarmAt) } : {}),
  });
  const own = (s: S, out: Out[], persist = true): Step<S> => ({ state: s, out: patch(s, out), alarmAt: due(s, mode.alarmAt(s)), persist });

  function shut(state: S, now: number): Step<S> {
    const step = mode.reduce(state, { e: "host", cmd: { t: "end" } }, now) as Step<S>;
    const s: S = { ...step.state, shut: true };
    delete s.away;
    return wrap(s, { ...step, out: [{ to: "views" }], persist: true });
  }

  /** tests only: a pause that ends before it began, so every clock moves as after a real one, only backwards. Nothing to move in a step without a clock. */
  function warp(state: S, ms: number, now: number): Step<S> {
    const pause = (s: S, on: boolean, at: number) => mode.reduce(s, { e: "host", cmd: { t: "pause", on } }, at) as Step<S & { pausedAt?: number | null }>;
    const stopped = (s: S & { pausedAt?: number | null }) => (s.pausedAt ?? null) !== null;
    // an event that changes nothing tells the real deadline, without the cosmetic ones
    const idle = mode.reduce(state, { e: "rtt", playerId: "", rtt: 0 }, now), end = idle.hardAlarmAt !== undefined ? idle.hardAlarmAt : idle.alarmAt;
    if (state.away || state.shut || stopped(state) || end === null || end <= now) return own(state, [], false);
    const held = pause(state, true, now);
    if (!stopped(held.state)) return own(state, [], false);
    const step = pause(held.state, false, now - Math.min(ms, end - now));
    step.state.lastActivity = now;
    return wrap(step.state, step);
  }

  function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
    if (ev.e === "hostGone") {
      if (state.shut) return own(state, [], false);
      const endAt = now + (ev.clean ? HOST_LEFT_MS : HOST_LOST_MS);
      // gone for good after a lost line: the clock of the first loss counts, a clean goodbye may only shorten it
      const s: S = { ...state, away: state.away ? { at: state.away.at, endAt: Math.min(state.away.endAt, endAt) } : { at: now, endAt } };
      return own(s, state.away ? [] : [{ to: "views" }]);
    }
    if (ev.e === "hostBack") {
      if (!state.away) return own(state, [], false);
      const { away, ...rest } = state;
      const s = rest as unknown as S;
      return own((mode.shift ? mode.shift(structuredCloneState(s), Math.max(0, now - away.at)) : s) as S, [{ to: "views" }]);
    }
    if (ev.e === "quit") {
      // gone, not offline: like a removal, only that nobody is banned and the phone needs no message
      const who = [...state.players, ...(state.watchers ?? [])].find((p) => p.id === ev.playerId);
      if (!who) return own(state, [], false);
      const step = mode.reduce(state, { e: "host", cmd: { t: "kick", playerId: ev.playerId } }, frozen(state) ? state.away!.at : now) as Step<S>;
      const s = { ...step.state, banned: step.state.banned.filter((x: string) => x !== who.token || state.banned.includes(x)), lastActivity: now };
      return wrap(s, { ...step, out: step.out.filter((o) => !("msg" in o && o.msg.t === "kicked")) });
    }
    if (ev.e === "host" && ev.cmd.t === "end") return state.shut ? own(state, [], false) : shut(state, now);
    if (state.shut && ev.e === "host") return own(state, [], false);
    if (ev.e === "host" && ev.cmd.t === "start" && state.songs && !state.quiz?.questions.length) return own(state, [], false);
    if (ev.e === "host" && ev.cmd.t === "warp") return ev.cmd.phase && ev.cmd.phase !== state.phase ? own(state, [], false) : warp(state, ev.cmd.ms, now);
    if (ev.e === "tick" && state.away && now >= state.away.endAt) return shut(state, now);
    if (ev.e === "tick" && frozen(state)) return own(state, [], false);
    const step = mode.reduce(state, ev, frozen(state) ? state.away!.at : now) as Step<S>;
    const s = step.state;
    if (state.away) s.away = state.away;
    if (state.shut) s.shut = true;
    if (frozen(state) && s.lastActivity !== state.lastActivity) s.lastActivity = now;
    return wrap(s, step);
  }

  return { ...mode, reduce, hostView, playerView, alarmAt: (s: S) => due(s, mode.alarmAt(s)), init };
}

/** `shift` may change its argument; the quiz is shared, everything else is a copy */
function structuredCloneState<S extends object>(s: S): S {
  const { quiz, ...rest } = s as S & { quiz?: unknown };
  return { ...structuredClone(rest), ...(quiz !== undefined ? { quiz } : {}) } as S;
}
