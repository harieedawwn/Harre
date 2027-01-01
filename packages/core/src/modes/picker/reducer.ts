/**
 * Hide-and-seek picker ("trốn tìm"): lobby → hiding → seeking → caught → (next: new round) … → ended.
 * Phones only choose a spot or sit out; everything else plays on the projector.
 * Bot seeker: targets and path are drawn when seeking starts. Manual seeker: `seeking` waits for the host to pick an
 * anonymous shadow, runs there, reveals it in `caught`, and the host may pick the next one from there.
 * Secrecy: with a manual seeker who hid where never leaves the reducer, except the caught players in `caught`. The computer
 * seeker draws by itself, so there the host sees the choices while people hide (`hides`) and every character runs to its own place.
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
import { cleanAvatar, randomAvatar } from "../../avatar.js";
import { cleanName, uniqueName } from "../../text-normalize.js";
import { isActivity, presence, setAvatar } from "../poll/common.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "../types.js";
import { crowdSlots, hash32, MANUAL_GRAB_MS, manualLeg, planSeek, rng, spotCount } from "./logic.js";
import { PICKER_MAPS } from "./maps.js";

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
  /** added by the host, no phone: hides at random */
  typed?: boolean;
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
  /** manual seeker: player id behind each shadow; never sent */
  slots: string[] | null;
  gone: number[];
  cur: number | null;
  from: number | null;
  /** the host stopped the clock at this moment (`hiding`, `seeking`) */
  pausedAt: number | null;
  /** ids of everybody caught since the room opened or the list was cleared; goes along through every switch */
  bag: string[];
  lastActivity: number;
}
type S = PickerState;

const views: Out = { to: "views" };

function enterHiding(s: S, now: number, out: Out[]) {
  s.phase = "hiding";
  s.phaseAt = now;
  s.round++;
  s.spots = spotCount(s.settings.spots, s.players.length);
  const rnd = rng(hash32(`${s.code}:${s.round}:${now}:typed`));
  for (const p of s.players) {
    p.spot = p.typed ? Math.floor(rnd() * s.spots) : null;
    p.inRound = true;
  }
  s.slots = null;
  s.gone = [];
  s.cur = null;
  s.from = null;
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
  if (s.settings.seeker === "manual") {
    // one identical shadow per hidden player on shuffled places: where it stands says nothing about the spot chosen
    const rnd = rng(s.seed);
    const ids = hidden.map((p) => p.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [ids[i], ids[j]] = [ids[j]!, ids[i]!];
    }
    s.slots = ids.slice(0, crowdSlots(PICKER_MAPS[s.settings.map]).length);
    s.phase = "seeking";
    s.phaseAt = now;
    s.caught = [];
    out.push(views);
    return;
  }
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

/** Manual seeker: run to a shadow. Works while waiting for the first pick and again after each reveal. */
function seekPick(s: S, slot: number, now: number, out: Out[]) {
  if (!s.slots || slot >= s.slots.length || s.gone.includes(slot)) return;
  if (!(s.phase === "caught" || (s.phase === "seeking" && s.cur === null))) return;
  if (!s.players.some((p) => p.id === s.slots![slot])) return;
  s.from = s.cur;
  s.cur = slot;
  s.phase = "seeking";
  s.phaseAt = now;
  s.seekAt = now + SEEK_LEAD_MS / 2;
  s.endsAt = s.seekAt + Math.round(manualLeg(PICKER_MAPS[s.settings.map], s.from, slot).dur * 1000) + MANUAL_GRAB_MS;
  out.push(views);
}

function bagUp(s: S) {
  s.bag = [...new Set([...(s.bag ?? []), ...(s.caught ?? []).map((c) => c.id)])];
}

function enterCaught(s: S, now: number, out: Out[]) {
  if (s.slots && s.cur !== null) {
    const p = s.players.find((x) => x.id === s.slots![s.cur!]);
    if (p) s.caught = [...(s.caught ?? []), { id: p.id, name: p.name, spot: typeof p.spot === "number" ? p.spot : 0 }];
    s.gone.push(s.cur);
  }
  bagUp(s);
  s.phase = "caught";
  s.phaseAt = now;
  out.push(views);
}

/** a round that runs; a manual seeker who stands and waits for a pick has no clock */
const clocked = (s: S) => s.phase === "hiding" || (s.phase === "seeking" && !!s.endsAt);
function pause(s: S, on: boolean, now: number): boolean {
  if (on === (s.pausedAt !== null) || (on && !clocked(s))) return false;
  if (on) s.pausedAt = now;
  else {
    const ms = now - s.pausedAt!;
    s.pausedAt = null;
    s.phaseAt += ms;
    if (s.endsAt) (s.seekAt += ms), (s.endsAt += ms);
  }
  return true;
}

function hostCmd(s: S, cmd: HostCmd, now: number, out: Out[]) {
  switch (cmd.t) {
    case "start":
      if (s.phase === "lobby" && s.players.length) enterHiding(s, now, out);
      return;
    case "pause":
      if (pause(s, cmd.on, now)) out.push(views);
      return;
    case "seek":
      if (s.phase === "hiding" && s.pausedAt === null) enterSeeking(s, cmd, now, out);
      return;
    case "next":
      if (s.phase === "caught") enterHiding(s, now, out);
      else if (s.phase === "seeking" && s.pausedAt === null && s.endsAt && now >= s.endsAt) enterCaught(s, now, out);
      return;
    case "seekPick":
      return seekPick(s, cmd.slot, now, out);
    case "pickerNames":
      return typedNames(s, cmd.names, now, out);
    case "lockRoom":
      s.locked = cmd.on;
      return void out.push(views);
    case "kick": {
      const p = s.players.find((x) => x.id === cmd.playerId);
      if (!p) return;
      s.players = s.players.filter((x) => x !== p);
      if (p.typed) return void out.push(views);
      s.banned.push(p.token);
      return void out.push({ to: { player: p.id }, msg: { t: "kicked" }, close: true }, views);
    }
    case "pickerSettings": {
      const merged = PickerSettingsSchema.safeParse({ ...s.settings, ...cmd.settings });
      if (merged.success) s.settings = merged.data;
      if (s.phase === "lobby") s.spots = spotCount(s.settings.spots, s.players.length);
      return void out.push(views);
    }
    case "bagClear":
      s.bag = [];
      return void out.push(views);
    case "end":
      if (s.phase !== "ended") {
        // a running seek still finishes on screen: keep caught as planned
        bagUp(s);
        s.pausedAt = null;
        s.phase = "ended";
        s.phaseAt = now;
        out.push(views);
      }
      return;
    default:
      return; // classic-only commands
  }
}

/** Replace the typed list; names that stay keep their player (and their spot). */
function typedNames(s: S, names: readonly string[], now: number, out: Out[]) {
  if (s.phase === "ended") return;
  const old = s.players.filter((p) => p.typed);
  s.players = s.players.filter((p) => !p.typed);
  const rnd = rng(hash32(`${s.code}:${now}:names`));
  const open = s.phase === "lobby" || s.phase === "hiding";
  names.forEach((raw, i) => {
    const clean = cleanName(raw);
    if (!clean || s.players.length >= ROOM_CAP) return;
    const name = uniqueName(clean, s.players.map((x) => x.name));
    const keep = old.find((p) => p.name === name);
    s.players.push(
      keep ?? {
        id: `t${hash32(`${s.code}:${now}:${i}`).toString(36)}`,
        name,
        token: "",
        avatar: randomAvatar(rng(hash32(`${s.code}:${now}:${i}:look`))),
        connected: true,
        spot: s.phase === "hiding" ? Math.floor(rnd() * s.spots) : null,
        inRound: open,
        typed: true,
      },
    );
  });
  if (s.phase === "lobby") s.spots = spotCount(s.settings.spots, s.players.length);
  out.push(views);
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
  if (!p || s.phase !== "hiding" || s.pausedAt !== null || !p.inRound) return;
  if (ev.spot !== null && (ev.spot < 0 || ev.spot >= s.spots)) return;
  p.spot = ev.spot ?? "out";
  // no broadcast: only this phone and the host counter change
  out.push({ to: "self", msg: { t: "view", view: playerView(s, p.id)! } }, { to: "host", msg: { t: "host", view: hostView(s) } });
}

function tick(s: S, now: number, out: Out[]) {
  if (s.pausedAt === null && s.phase === "seeking" && s.endsAt && now >= s.endsAt) enterCaught(s, now, out);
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
    players: s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected, ...(p.typed ? { typed: true } : {}) })),
    spots: s.spots,
    hidden: inRound.filter((p) => typeof p.spot === "number").length,
    sitOut: inRound.filter((p) => p.spot === "out").length,
    connected: s.players.filter((p) => p.connected).length,
    seed: showPath ? s.seed : null,
    seekAt: s.seekAt,
    endsAt: s.endsAt,
    pausedAt: s.pausedAt,
    path: showPath ? s.path : null,
    caught: s.phase === "caught" || (s.phase === "ended" && s.caught) ? s.caught : null,
    manual: showPath && s.slots ? { count: s.slots.length, gone: s.gone, cur: s.cur, from: s.from } : null,
    hides: s.phase === "hiding" && s.settings.seeker === "bot" ? Object.fromEntries(hiddenPlayers(s).map((p) => [p.id, p.spot])) : null,
    bag: (s.bag ?? []).filter((id) => s.players.some((p) => p.id === id)),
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
    map: s.settings.map,
    round: s.round,
    me: { id: p.id, name: p.name, avatar: p.avatar },
    spots: s.spots,
    mine: p.spot,
    inRound: p.inRound,
    endsAt: s.phase === "seeking" ? s.endsAt : 0,
    ...(s.pausedAt !== null ? { pausedAt: s.pausedAt } : {}),
    result,
  };
}

function alarmAt(s: S): number | null {
  return s.pausedAt == null && s.phase === "seeking" && s.endsAt ? s.endsAt : null;
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = structuredClone(state);
  s.pausedAt ??= null; // rooms saved by an older version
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
    case "presence":
      presence(s, ev, out);
      break;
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
  if (isActivity(ev)) s.lastActivity = now;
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
    slots: null,
    gone: [],
    cur: null,
    from: null,
    pausedAt: null,
    bag: [],
    lastActivity: p.now,
  };
}

export const picker: Mode<PickerState, PickerHostView, PickerPlayerView> = { id: "picker", init, reduce, hostView, playerView, alarmAt };
