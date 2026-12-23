/**
 * Anonymous wall + word cloud: lobby → open → closed → (new prompt: open) … → ended.
 * Authors are kept only for caps and rate limits and never leave the reducer (no playerId in any view).
 * Posts live in room state only, so they vanish with the room.
 */
import type { WallDisplay, WallHostView, WallPhase, WallPlayerView } from "../../protocol.js";
import { WALL_MAX, WALL_MAX_POSTS, WALL_POST_GAP_MS } from "../../protocol.js";
import { cleanText } from "../../text-normalize.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "../types.js";
import { isActivity, joinPlayer, kickPlayer, presence, roster, setAvatar, views, type BasePlayer } from "../poll/common.js";

export interface WallPlayer extends BasePlayer {
  sent: number;
  lastPostAt: number;
}
export interface WallPost {
  id: string;
  by: string;
  text: string;
  hidden: boolean;
  approved: boolean;
}
export interface WallState {
  mode: "wall";
  code: string;
  phase: WallPhase;
  round: number;
  locked: boolean;
  players: WallPlayer[];
  banned: string[];
  prompt: string;
  display: WallDisplay;
  perPlayer: number;
  approve: boolean;
  posts: WallPost[];
  nextPostId: number;
  lastActivity: number;
}
type S = WallState;

/** control / bidi characters out, spaces collapsed, ≤ 140 code points. Text only: never rendered as HTML. */
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;
export const cleanPost = (raw: string): string => [...cleanText(raw.replace(CONTROL, " "))].slice(0, WALL_MAX).join("").trim();

function hostCmd(s: S, cmd: RoomEvent & { e: "host" } extends { cmd: infer C } ? C : never, out: Out[]) {
  switch (cmd.t) {
    case "wallOpen":
      if (s.phase === "ended") return;
      s.phase = "open";
      s.round++;
      s.prompt = cleanText(cmd.prompt);
      s.display = cmd.display;
      s.perPlayer = cmd.perPlayer;
      s.approve = cmd.approve;
      s.posts = [];
      for (const p of s.players) {
        p.sent = 0;
        p.lastPostAt = 0;
      }
      return void out.push(views);
    case "wallClose":
      if (s.phase !== "open") return;
      s.phase = "closed";
      return void out.push(views);
    case "wallDisplay":
      s.display = cmd.display;
      return void out.push(views);
    case "wallHide": {
      const p = s.posts.find((x) => x.id === cmd.postId);
      if (p) p.hidden = cmd.hidden;
      return void out.push(views);
    }
    case "wallApprove": {
      const p = s.posts.find((x) => x.id === cmd.postId);
      if (p) p.approved = true;
      return void out.push(views);
    }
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

function post(s: S, ev: Extract<RoomEvent, { e: "post" }>, now: number, out: Out[]) {
  const p = s.players.find((x) => x.id === ev.playerId);
  if (!p) return;
  const reject = (reason: "closed" | "invalid" | "rate" | "cap") => out.push({ to: "self", msg: { t: "rejected", qid: "", reason } });
  if (s.phase !== "open") return reject("closed");
  const text = cleanPost(ev.text);
  if (!text) return reject("invalid");
  if (p.sent >= s.perPlayer || s.posts.length >= WALL_MAX_POSTS) return reject("cap");
  if (p.lastPostAt && now - p.lastPostAt < WALL_POST_GAP_MS) return reject("rate");
  p.sent++;
  p.lastPostAt = now;
  s.posts.push({ id: `w${s.nextPostId++}`, by: p.id, text, hidden: false, approved: !s.approve });
  out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } }, { to: "host", msg: { t: "host", view: hostView(s) } });
}

function hostView(s: S): WallHostView {
  return {
    role: "host",
    mode: "wall",
    phase: s.phase,
    code: s.code,
    locked: s.locked,
    round: s.round,
    players: roster(s),
    connected: s.players.filter((p) => p.connected).length,
    prompt: s.prompt,
    display: s.display,
    perPlayer: s.perPlayer,
    approve: s.approve,
    posts: s.posts.map(({ id, text, hidden, approved }) => ({ id, text, hidden, approved })),
  };
}

function playerView(s: S, playerId: string): WallPlayerView | null {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return null;
  return {
    role: "play",
    mode: "wall",
    phase: s.phase,
    round: s.round,
    me: { id: p.id, name: p.name, avatar: p.avatar },
    left: Math.max(0, s.perPlayer - p.sent),
    nextAt: p.lastPostAt ? p.lastPostAt + WALL_POST_GAP_MS : 0,
    approve: s.approve,
  };
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = structuredClone(state);
  const out: Out[] = [];
  let persist = true;
  switch (ev.e) {
    case "join": {
      const p = joinPlayer(s, ev, out, (b) => ({ ...b, sent: 0, lastPostAt: 0 }));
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
    case "post":
      post(s, ev, now, out);
      break;
    case "host":
      hostCmd(s, ev.cmd, out);
      break;
    case "tick":
      break;
    default:
      persist = false;
  }
  if (isActivity(ev)) s.lastActivity = now;
  return { state: s, out, alarmAt: null, persist };
}

function init(p: InitParams): S {
  return { mode: "wall", code: p.code, phase: "lobby", round: 0, locked: false, players: [], banned: [], prompt: "", display: "cards", perPlayer: 3, approve: false, posts: [], nextPostId: 1, lastActivity: p.now };
}

export const wall: Mode<WallState, WallHostView, WallPlayerView> = { id: "wall", init, reduce, hostView, playerView, alarmAt: () => null };
