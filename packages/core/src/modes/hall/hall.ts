/**
 * The hall (docs/spec/modes.md "hall"): while a room of any mode is in its lobby, the class can be sat down, raise hands
 * and be called to the microphone. `inHall` adds that to a mode without the mode knowing. Walking and emotes are not
 * here: the shell forwards them to the projector and saves nothing (RoomDO `relay`).
 */
import { HALL_SPEAKERS, type AnyHostView, type AnyPlayerView, type HallHost, type HallMe, type HostCmd } from "../../protocol.js";
import type { Mode, Out, RoomEvent, Soft, Step } from "../types.js";

export interface HallState {
  seated: boolean;
  /** raised hands, first one first */
  hands: string[];
  /** at the microphone, in the order they were called */
  speakers: string[];
}
interface Room {
  phase: string;
  players: { id: string; connected: boolean; typed?: boolean }[];
  watchers?: { id: string; connected: boolean; typed?: boolean }[];
  hall?: HallState;
  lastActivity: number;
}
const FREE: HallState = { seated: false, hands: [], speakers: [] };
export const hallOf = (s: { hall?: HallState }): HallState => s.hall ?? FREE;
const phones = (s: Room) => [...s.players, ...(s.watchers ?? [])].filter((p) => !p.typed);

function command(h: HallState, cmd: HostCmd, s: Room): boolean {
  switch (cmd.t) {
    case "hallSit":
      if (h.seated === cmd.on) return false;
      Object.assign(h, { seated: cmd.on, hands: [], speakers: [] });
      return true;
    case "hallCall": {
      const p = phones(s).find((x) => x.id === cmd.playerId);
      if (!h.seated || !p?.connected || h.speakers.includes(p.id) || h.speakers.length >= HALL_SPEAKERS) return false;
      h.speakers.push(p.id);
      h.hands = h.hands.filter((id) => id !== p.id);
      return true;
    }
    case "hallBack":
      if (cmd.playerId !== undefined && !h.speakers.includes(cmd.playerId)) return false;
      h.speakers = cmd.playerId === undefined ? [] : h.speakers.filter((id) => id !== cmd.playerId);
      return true;
    default:
      return false;
  }
}

function raise(h: HallState, id: string, up: boolean, s: Room): boolean {
  if (!h.seated || h.speakers.includes(id) || h.hands.includes(id) === up || !phones(s).some((p) => p.id === id)) return false;
  h.hands = up ? [...h.hands, id] : h.hands.filter((x) => x !== id);
  return true;
}

/** Who is gone cannot keep a hand up. A speaker whose phone went dark in the pocket keeps the microphone; a kicked one does not. */
function prune(h: HallState, s: Room): HallState {
  const here = new Map(phones(s).map((p) => [p.id, p.connected]));
  const hands = h.hands.filter((id) => here.get(id));
  const speakers = h.speakers.filter((id) => here.has(id));
  return hands.length === h.hands.length && speakers.length === h.speakers.length ? h : { ...h, hands, speakers };
}

export function inHall<S extends Room>(mode: Mode<any>): Mode<S> { // eslint-disable-line @typescript-eslint/no-explicit-any
  const hostView = (s: S): AnyHostView => {
    const v: AnyHostView = mode.hostView(s);
    return s.phase === "lobby" ? { ...v, hall: { ...hallOf(s) } satisfies HallHost } : v;
  };
  const dress = (s: S, v: AnyPlayerView): AnyPlayerView => {
    const h = hallOf(s);
    if (s.phase !== "lobby" || !h.seated) return v;
    return { ...v, hall: { hand: h.hands.includes(v.me.id), mic: h.speakers.includes(v.me.id) } satisfies HallMe };
  };
  const playerView = (s: S, id: string) => {
    const v = mode.playerView(s, id);
    return v && dress(s, v);
  };
  /** views the mode built itself */
  const patch = (s: S, out: readonly Out[]): Out[] =>
    out.map((o) => {
      if (!("msg" in o)) return o;
      const m = o.msg;
      if (m.t === "welcome" || m.t === "view") return { ...o, msg: { ...m, view: dress(s, m.view) } };
      return m.t === "host" ? { ...o, msg: { ...m, view: hostView(s) } } : o;
    });

  function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
    const lobby = state.phase === "lobby";
    if (ev.e === "hand" || (ev.e === "host" && ev.cmd.t.startsWith("hall"))) {
      const h = structuredClone(hallOf(state));
      const did = lobby && (ev.e === "hand" ? raise(h, ev.playerId, ev.up, state) : command(h, ev.cmd, state));
      const s = { ...state, ...(did ? { hall: h } : {}), lastActivity: now };
      const out: Out[] = !did ? [] : ev.e === "hand" ? [{ to: "self", msg: { t: "view", view: playerView(s, ev.playerId)! } }, { to: "hostView" }] : [{ to: "views" }];
      return { state: s, out, alarmAt: mode.alarmAt(s), persist: !did ? false : ev.e === "hand" ? "soft" : true };
    }
    const step = mode.reduce(state, ev, now) as Step<S>;
    const s = step.state;
    let h: HallState | undefined = state.hall;
    if (h && ev.e === "wake") for (const x of ev.soft) if (h.seated && x.hand && !h.hands.includes(x.id) && !h.speakers.includes(x.id)) h = { ...h, hands: [...h.hands, x.id] };
    // a game starts: everybody stands up
    if (s.phase !== "lobby" || !h) delete s.hall;
    // after a restart nobody is online yet
    else s.hall = ev.e === "wake" && ev.restarted ? h : prune(h, s);
    return { ...step, out: patch(s, step.out) };
  }

  const soft = (s: S, id: string): Soft | null => {
    const kept = mode.soft?.(s, id) ?? null;
    return hallOf(s).hands.includes(id) ? { ...(kept ?? { id }), hand: true } : kept;
  };
  return { ...mode, reduce, hostView, playerView, soft };
}
