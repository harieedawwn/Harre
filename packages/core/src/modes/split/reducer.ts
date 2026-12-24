/**
 * Group splitter (class tool): phones join a lobby, the host picks who takes part (all / ticked / random N),
 * team count or team size, optional pasted names; one press deals balanced teams. Phones see only their own team.
 */
import {
  ROOM_CAP,
  SplitParams as SplitParamsSchema,
  type HostCmd,
  type SplitHostView,
  type SplitParams,
  type SplitPhase,
  type SplitPlayerView,
} from "../../protocol.js";
import { assignTeams, clampTeams, countForSize, seededRng } from "../../teams.js";
import { cleanAvatar, randomAvatar } from "../../avatar.js";
import { cleanName, uniqueName } from "../../text-normalize.js";
import { isActivity, presence, setAvatar } from "../poll/common.js";
import { hash32 } from "../picker/logic.js";
import type { InitParams, Mode, Out, RoomEvent, Step, Typed } from "../types.js";

interface SplitPlayer {
  id: string;
  name: string;
  token: string;
  avatar: string;
  connected: boolean;
  /** team index after a split; null = not part of it */
  team: number | null;
}

export interface SplitState {
  mode: "split";
  code: string;
  phase: SplitPhase;
  round: number;
  locked: boolean;
  players: SplitPlayer[];
  banned: string[];
  teams: { index: number; members: string[]; ids: string[] }[] | null;
  /** the names of the last split without a phone, so that teams can go along into a game */
  typed: Typed[];
  lastActivity: number;
}
type S = SplitState;
const views: Out = { to: "views" };

/** Pick the participants, deal them (plus typed names) into balanced teams. */
export function splitPeople(
  players: readonly { id: string; name: string }[],
  p: SplitParams,
  known: readonly Typed[] = [],
): { teamOfPlayer: Record<string, number>; teams: { index: number; members: string[]; ids: string[] }[]; typed: Typed[] } {
  const rnd = seededRng(p.seed ^ 0x5bd1e995);
  let chosen = [...players];
  if (p.who === "some") chosen = chosen.filter((x) => p.ids.includes(x.id));
  else if (p.who === "random") {
    for (let i = chosen.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [chosen[i], chosen[j]] = [chosen[j]!, chosen[i]!];
    }
    chosen = chosen.slice(0, p.n);
  }
  const manual = p.manual.map((m) => cleanName(m)).filter(Boolean);
  // a name typed before keeps its person (id and look)
  const free = [...known];
  const typed = manual.map((name, i): Typed => {
    const k = free.findIndex((x) => x.name === name);
    if (k >= 0) return free.splice(k, 1)[0]!;
    const seed = hash32(`${p.seed}:${i}:${name}`);
    return { id: `t${seed.toString(36)}${i}`, name, avatar: randomAvatar(seededRng(seed)), on: true };
  });
  const keys = [...chosen.map((x) => x.id), ...typed.map((x) => x.id)];
  const label = new Map<string, string>([...chosen, ...typed].map((x) => [x.id, x.name]));
  const count = Math.min(clampTeams(p.by === "count" ? p.value : countForSize(keys.length, p.value)), Math.max(1, keys.length));
  const dealt = assignTeams(keys, count, p.seed);
  const teams = Array.from({ length: count }, (_, index) => {
    const ids = keys.filter((k) => dealt[k] === index);
    return { index, members: ids.map((k) => label.get(k)!), ids };
  });
  return { teamOfPlayer: dealt, teams, typed };
}

function hostCmd(s: S, cmd: HostCmd, out: Out[]) {
  switch (cmd.t) {
    case "split": {
      const parsed = SplitParamsSchema.safeParse(cmd.params);
      if (!parsed.success || s.phase === "ended") return;
      const r = splitPeople(s.players, parsed.data, s.typed ?? []);
      if (r.teams.reduce((n, x) => n + x.ids.length, 0) < 2) return; // nobody to divide
      if (r.typed.length) s.typed = r.typed;
      s.round++;
      s.phase = "done";
      s.teams = r.teams;
      for (const p of s.players) p.team = r.teamOfPlayer[p.id] ?? null;
      return void out.push(views);
    }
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
    case "end":
      s.phase = "ended";
      return void out.push(views);
    case "start":
    case "next":
      // back to the lobby for another split
      if (s.phase === "done") {
        s.phase = "lobby";
        s.teams = null;
        for (const p of s.players) p.team = null;
        out.push(views);
      }
  }
}

function join(s: S, ev: Extract<RoomEvent, { e: "join" }>, out: Out[]) {
  const err = (code: "locked" | "full" | "kicked" | "ended" | "name") => out.push({ to: "self", msg: { t: "error", code }, close: code !== "name" });
  if (ev.token && s.banned.includes(ev.token)) return err("kicked");
  let p = ev.token ? s.players.find((x) => x.token === ev.token) : undefined;
  if (!p) {
    if (s.phase === "ended") return err("ended");
    if (s.locked) return err("locked");
    if (s.players.length >= ROOM_CAP) return err("full");
    const name = cleanName(ev.name);
    if (!name) return err("name");
    p = { id: ev.newId, name: uniqueName(name, s.players.map((x) => x.name)), token: ev.newToken, avatar: cleanAvatar(ev.avatar ?? ""), connected: true, team: null };
    s.players.push(p);
  }
  p.connected = true;
  out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } }, views);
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
    case "presence":
      presence(s, ev, out);
      break;
    case "host":
      hostCmd(s, ev.cmd, out);
      break;
    default:
      persist = false;
  }
  if (isActivity(ev)) s.lastActivity = now;
  return { state: s, out, alarmAt: null, persist };
}

function hostView(s: S): SplitHostView {
  return {
    role: "host",
    mode: "split",
    phase: s.phase,
    code: s.code,
    locked: s.locked,
    players: s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected })),
    round: s.round,
    teams: s.teams,
  };
}

function playerView(s: S, id: string): SplitPlayerView | null {
  const p = s.players.find((x) => x.id === id);
  if (!p) return null;
  return { role: "play", mode: "split", phase: s.phase, me: { id: p.id, name: p.name, avatar: p.avatar }, round: s.round, team: s.phase === "done" || s.phase === "ended" ? p.team : null };
}

function init(p: InitParams): SplitState {
  return { mode: "split", code: p.code, phase: "lobby", round: 0, locked: false, players: [], banned: [], teams: null, typed: [], lastActivity: p.now };
}

export const split: Mode<SplitState, SplitHostView, SplitPlayerView> = { id: "split", init, reduce, hostView, playerView, alarmAt: () => null };
