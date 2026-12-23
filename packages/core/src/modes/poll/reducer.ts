/**
 * Anonymous live poll: lobby → open → closed → (new poll: open) … → ended.
 * Phones only send which letter(s) they tapped; the host sees counts, never who voted what.
 * Host updates are throttled to 4/s with the single alarm (no timers in the DO).
 */
import type { PollHostView, PollPhase, PollPlayerView } from "../../protocol.js";
import { POLL_MAX_OPTIONS, POLL_MIN_OPTIONS } from "../../protocol.js";
import { cleanText } from "../../text-normalize.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "../types.js";
import { isActivity, joinPlayer, kickPlayer, presence, roster, setAvatar, views, type BasePlayer } from "./common.js";

export const HOST_PUSH_MS = 250;

export interface PollPlayer extends BasePlayer {
  /** option indexes, null = has not voted this round */
  vote: number[] | null;
}
export interface PollState {
  mode: "poll";
  code: string;
  phase: PollPhase;
  round: number;
  locked: boolean;
  players: PollPlayer[];
  banned: string[];
  prompt: string;
  options: string[];
  multi: boolean;
  hostPushAt: number;
  dirty: boolean;
  lastActivity: number;
}
type S = PollState;

export function tally(s: Pick<S, "options" | "players">): number[] {
  const c = s.options.map(() => 0);
  for (const p of s.players) for (const i of p.vote ?? []) if (c[i] !== undefined) c[i]!++;
  return c;
}

const hostMsg = (s: S): Out => ({ to: "host", msg: { t: "host", view: hostView(s) } });

function hostCmd(s: S, cmd: RoomEvent & { e: "host" } extends { cmd: infer C } ? C : never, now: number, out: Out[]) {
  switch (cmd.t) {
    case "pollOpen": {
      if (s.phase === "ended") return;
      const options = cmd.options.map(cleanText).filter(Boolean);
      if (options.length < POLL_MIN_OPTIONS || options.length > POLL_MAX_OPTIONS) return;
      s.phase = "open";
      s.round++;
      s.prompt = cleanText(cmd.prompt);
      s.options = options;
      s.multi = cmd.multi;
      for (const p of s.players) p.vote = null;
      s.dirty = false;
      s.hostPushAt = now;
      return void out.push(views);
    }
    case "pollClose":
      if (s.phase !== "open") return;
      s.phase = "closed";
      s.dirty = false;
      return void out.push(views);
    case "lockRoom":
      s.locked = cmd.on;
      return void out.push(views);
    case "kick":
      return kickPlayer(s, cmd.playerId, out);
    case "end":
      if (s.phase !== "ended") {
        s.phase = "ended";
        out.push(views);
      }
      return;
    default:
      return;
  }
}

function vote(s: S, ev: Extract<RoomEvent, { e: "vote" }>, now: number, out: Out[]) {
  const p = s.players.find((x) => x.id === ev.playerId);
  if (!p || s.phase !== "open" || p.vote) return; // one ballot per round, final
  const picks = [...new Set(ev.options)].filter((i) => Number.isInteger(i) && i >= 0 && i < s.options.length);
  if (!picks.length || (!s.multi && picks.length > 1)) return;
  p.vote = picks.sort((a, b) => a - b);
  out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } });
  if (now - s.hostPushAt >= HOST_PUSH_MS) {
    s.hostPushAt = now;
    s.dirty = false;
    out.push(hostMsg(s));
  } else s.dirty = true;
}

function hostView(s: S): PollHostView {
  return {
    role: "host",
    mode: "poll",
    phase: s.phase,
    code: s.code,
    locked: s.locked,
    round: s.round,
    players: roster(s),
    connected: s.players.filter((p) => p.connected).length,
    prompt: s.prompt,
    options: s.options,
    multi: s.multi,
    counts: tally(s),
    voted: s.players.filter((p) => p.vote).length,
  };
}

function playerView(s: S, playerId: string): PollPlayerView | null {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return null;
  return { role: "play", mode: "poll", phase: s.phase, round: s.round, me: { id: p.id, name: p.name, avatar: p.avatar }, options: s.options.length, multi: s.multi, mine: p.vote };
}

const alarmAt = (s: S): number | null => (s.phase === "open" && s.dirty ? s.hostPushAt + HOST_PUSH_MS : null);

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = structuredClone(state);
  const out: Out[] = [];
  let persist = true;
  switch (ev.e) {
    case "join": {
      const p = joinPlayer(s, ev, out, (b) => ({ ...b, vote: null }));
      if (p) out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } }, views);
      break;
    }
    case "avatar":
      setAvatar(s, ev, out);
      break;
    case "leave": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) {
        p.connected = false;
        out.push(views);
      }
      break;
    }
    case "presence":
      presence(s, ev, out);
      break;
    case "vote":
      vote(s, ev, now, out);
      break;
    case "host":
      hostCmd(s, ev.cmd, now, out);
      break;
    case "tick":
      if (s.dirty && now >= s.hostPushAt + HOST_PUSH_MS) {
        s.dirty = false;
        s.hostPushAt = now;
        out.push(hostMsg(s));
      }
      persist = false; // only a host update
      break;
    default:
      persist = false;
  }
  if (isActivity(ev)) s.lastActivity = now;
  return { state: s, out, alarmAt: alarmAt(s), hardAlarmAt: null, persist };
}

function init(p: InitParams): S {
  return { mode: "poll", code: p.code, phase: "lobby", round: 0, locked: false, players: [], banned: [], prompt: "", options: [], multi: false, hostPushAt: 0, dirty: false, lastActivity: p.now };
}

export const poll: Mode<PollState, PollHostView, PollPlayerView> = { id: "poll", init, reduce, hostView, playerView, alarmAt };
