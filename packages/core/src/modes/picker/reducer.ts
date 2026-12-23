/**
 * Hide-and-seek picker ("trốn tìm"): lobby → hiding → seeking → caught → (next: new round) … → ended.
 * Phones only choose a spot or sit out; everything else plays on the projector.
 * Secrecy: who hid where never leaves the reducer, except the caught players in `caught`.
 */
import {
  DEFAULT_PICKER_SETTINGS,
  PickerSettings as PickerSettingsSchema,
  ROOM_CAP,
  type HostCmd,
  type PickerHostView,
  type PickerPhase,
  type PickerPlayerView,
  type PickerSettings,
  type SeekStep,
} from "../../protocol.js";
import { cleanAvatar } from "../../avatar.js";
import { cleanName, uniqueName } from "../../text-normalize.js";
import { setAvatar } from "../poll/common.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "../types.js";
import { hash32, planSeek, spotCount } from "./logic.js";

/** ms between the seeking broadcast and the seeker starting, so every screen has the path in time */
export const SEEK_LEAD_MS = 600;

export interface PickerPlayer {
  id: string;
  name: string;
  token: string;
  avatar: string;
  connected: boolean;
  /** spot index, "out" = sat out, null = not chosen (counts as out) */
  spot: number | "out" | null;
  /** joined after hiding closed: waits for the next round */
  inRound: boolean;
}

export interface PickerState {
  mode: "picker";
  code: string;
  settings: PickerSettings;
  phase: PickerPhase;
  phaseAt: number;
  round: number;
  locked: boolean;
  players: PickerPlayer[];
  banned: string[];
  spots: number;
  seed: number | null;
  seekAt: number;
  endsAt: number;
  path: SeekStep[] | null;
  caught: { id: string; name: string; spot: number }[] | null;
  lastActivity: number;
}
type S = PickerState;

const views: Out = { to: "views" };

function enterHiding(s: S, now: number, out: Out[]) {
  s.phase = "hiding";
  s.phaseAt = now;
  s.round++;
  s.spots = spotCount(s.settings.spots, s.players.length);
  for (const p of s.players) {
    p.spot = null;
    p.inRound = true;
  }
  s.seed = null;
  s.seekAt = 0;
  s.endsAt = 0;
  s.path = null;
  s.caught = null;
  out.push(views);
}

const hiddenPlayers = (s: S) =>
  s.players.filter((p): p is PickerPlayer & { spot: number } => p.inRound && typeof p.spot === "number");

function enterSeeking(s: S, cmd: Extract<HostCmd, { t: "seek" }>, now: number, out: Out[]) {
  const hidden = hiddenPlayers(s);
  if (!hidden.length) return; // nobody to find: the host screen says so
  s.seed = hash32(`${s.code}:${s.round}:${now}`);
  const plan = planSeek(
    hidden.map((p) => ({ id: p.id, name: p.name, spot: p.spot })),
    s.spots,
    s.settings,
    cmd.history,
    s.seed,
  );
  s.phase = "seeking";
  s.phaseAt = now;
  s.seekAt = now + SEEK_LEAD_MS;
  s.endsAt = s.seekAt + plan.totalMs;
  s.path = plan.path;
  s.caught = plan.caught;
  out.push(views);
}

function enterCaught(s: S, now: number, out: Out[]) {
  s.phase = "caught";
  s.phaseAt = now;
  out.push(views);
}

function hostCmd(s: S, cmd: HostCmd, now: number, out: Out[]) {
  switch (cmd.t) {
    case "start":
      if (s.phase === "lobby" && s.players.length) enterHiding(s, now, out);
      return;
    case "seek":
      if (s.phase === "hiding") enterSeeking(s, cmd, now, out);
      return;
    case "next":
      if (s.phase === "caught") enterHiding(s, now, out);
      else if (s.phase === "seeking" && now >= s.endsAt) enterCaught(s, now, out);
      return;
    case "lockRoom":
      s.locked = cmd.on;
      return void out.push(views);
    case "kick": {
      const p = s.players.find((x) => x.id === cmd.playerId);
      if (!p) return;
      s.players = s.players.filter((x) => x !== p);
      s.banned.push(p.token);
      return void out.push({ to: { player: p.id }, msg: { t: "kicked" }, close: true }, views);
    }
    case "pickerSettings": {
      const merged = PickerSettingsSchema.safeParse({ ...s.settings, ...cmd.settings });
      if (merged.success) s.settings = merged.data;
      if (s.phase === "lobby") s.spots = spotCount(s.settings.spots, s.players.length);
      return void out.push(views);
    }
    case "end":
      if (s.phase !== "ended") {
        // a running seek still finishes on screen: keep caught as planned
        s.phase = "ended";
        s.phaseAt = now;
        out.push(views);
      }
      return;
    default:
      return; // classic-only commands
  }
}

function join(s: S, ev: Extract<RoomEvent, { e: "join" }>, out: Out[]) {
  const err = (code: "locked" | "full" | "kicked" | "ended" | "name") =>
    out.push({ to: "self", msg: { t: "error", code }, close: code !== "name" });
  if (ev.token && s.banned.includes(ev.token)) return err("kicked");
  let p = ev.token ? s.players.find((x) => x.token === ev.token) : undefined;
  if (!p) {
    if (s.phase === "ended") return err("ended");
    if (s.locked) return err("locked");
    if (s.players.length >= ROOM_CAP) return err("full");
    const name = cleanName(ev.name);
    if (!name) return err("name");
    p = {
      id: ev.newId,
      name: uniqueName(name, s.players.map((x) => x.name)),
      token: ev.newToken,
      avatar: cleanAvatar(ev.avatar ?? ""),
      connected: true,
      spot: null,
      inRound: s.phase === "lobby" || s.phase === "hiding",
    };
    s.players.push(p);
    if (s.phase === "lobby") s.spots = spotCount(s.settings.spots, s.players.length);
  }
  p.connected = true;
  out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } }, views);
}

function hide(s: S, ev: Extract<RoomEvent, { e: "hide" }>, out: Out[]) {
  const p = s.players.find((x) => x.id === ev.playerId);
  if (!p || s.phase !== "hiding" || !p.inRound) return;
  if (ev.spot !== null && (ev.spot < 0 || ev.spot >= s.spots)) return;
  p.spot = ev.spot ?? "out";
  // no broadcast: only this phone and the host counter change
  out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } }, { to: "host", msg: { t: "host", view: hostView(s) } });
}

function tick(s: S, now: number, out: Out[]) {
  if (s.phase === "seeking" && now >= s.endsAt) enterCaught(s, now, out);
}

// ---------- views ----------
function hostView(s: S): PickerHostView {
  const inRound = s.players.filter((p) => p.inRound);
  const showPath = s.phase === "seeking" || s.phase === "caught" || (s.phase === "ended" && !!s.path);
  return {
    role: "host",
    mode: "picker",
    phase: s.phase,
    code: s.code,
    locked: s.locked,
    settings: s.settings,
    round: s.round,
    players: s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected })),
    spots: s.spots,
    hidden: inRound.filter((p) => typeof p.spot === "number").length,
    sitOut: inRound.filter((p) => p.spot === "out").length,
    connected: s.players.filter((p) => p.connected).length,
    seed: showPath ? s.seed : null,
    seekAt: s.seekAt,
    endsAt: s.endsAt,
    path: showPath ? s.path : null,
    caught: s.phase === "caught" || (s.phase === "ended" && s.caught) ? s.caught : null,
  };
}

function playerView(s: S, playerId: string): PickerPlayerView | null {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return null;
  const done = s.phase === "caught" || (s.phase === "ended" && !!s.caught);
  let result: PickerPlayerView["result"] = null;
  if (done && p.inRound) result = s.caught?.some((c) => c.id === p.id) ? "caught" : typeof p.spot === "number" ? "safe" : "out";
  return {
    role: "play",
    mode: "picker",
    phase: s.phase,
    round: s.round,
    me: { id: p.id, name: p.name, avatar: p.avatar },
    spots: s.spots,
    mine: p.spot,
    inRound: p.inRound,
    endsAt: s.phase === "seeking" ? s.endsAt : 0,
    result,
  };
}

function alarmAt(s: S): number | null {
  return s.phase === "seeking" ? s.endsAt : null;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = structuredClone(state);
  const out: Out[] = [];
  let persist = true;
  switch (ev.e) {
    case "join":
      join(s, ev, out);
      break;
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
    case "hide":
      hide(s, ev, out);
      break;
    case "host":
      hostCmd(s, ev.cmd, now, out);
      break;
    case "tick":
      tick(s, now, out);
      break;
    default:
      persist = false; // rtt, answer: not used here
  }
  if (ev.e !== "tick" && ev.e !== "rtt") s.lastActivity = now;
  return { state: s, out, alarmAt: alarmAt(s), persist };
}

function init(p: InitParams): S {
  const st = PickerSettingsSchema.safeParse({ ...DEFAULT_PICKER_SETTINGS, ...p.settings });
  const settings = st.success ? st.data : DEFAULT_PICKER_SETTINGS;
  return {
    mode: "picker",
    code: p.code,
    settings,
    phase: "lobby",
    phaseAt: p.now,
    round: 0,
    locked: false,
    players: [],
    banned: [],
    spots: spotCount(settings.spots, 0),
    seed: null,
    seekAt: 0,
    endsAt: 0,
    path: null,
    caught: null,
    lastActivity: p.now,
  };
}

export const picker: Mode<PickerState, PickerHostView, PickerPlayerView> = { id: "picker", init, reduce, hostView, playerView, alarmAt };
