/** The hall as a class tool: a room that is only a lobby. What happens in it is `hall.ts`; the host switches on to any mode. */
import type { HallHostView, HallPlayerView, HostCmd } from "../../protocol.js";
import type { InitParams, Mode, Out, RoomEvent, Step } from "../types.js";
import { isActivity, joinPlayer, kickPlayer, presence, roster, setAvatar, views, type BasePlayer } from "../poll/common.js";

export interface HallRoom {
  mode: "hall";
  code: string;
  phase: "lobby" | "ended";
  locked: boolean;
  players: BasePlayer[];
  banned: string[];
  lastActivity: number;
}
type S = HallRoom;

function hostCmd(s: S, cmd: HostCmd, out: Out[]) {
  if (cmd.t === "kick") return kickPlayer(s, cmd.playerId, out);
  if (cmd.t === "lockRoom") s.locked = cmd.on;
  else if (cmd.t === "end") s.phase = "ended";
  else return;
  out.push(views);
}

function reduce(state: S, ev: RoomEvent, now: number): Step<S> {
  const s: S = structuredClone(state);
  const out: Out[] = [];
  let persist = true;
  switch (ev.e) {
    case "join": {
      const p = joinPlayer(s, ev, out, (b) => b);
      if (p) out.push({ to: "self", msg: { t: "welcome", playerId: p.id, token: p.token, view: playerView(s, p.id)! } }, { to: "hostView" });
      else persist = false;
      break;
    }
    case "avatar":
      setAvatar(s, ev, out);
      break;
    case "leave": {
      const p = s.players.find((x) => x.id === ev.playerId);
      if (p) {
        p.connected = false;
        out.push({ to: "hostView" });
      }
      persist = false; // who is online is read from the sockets after a wake
      break;
    }
    case "wake":
      if (!ev.restarted) for (const p of s.players) p.connected = ev.online.includes(p.id);
      persist = false;
      break;
    case "presence":
      presence(s, ev, out);
      persist = false;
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

function hostView(s: S): HallHostView {
  return { role: "host", mode: "hall", phase: s.phase, code: s.code, locked: s.locked, players: roster(s) };
}
function playerView(s: S, id: string): HallPlayerView | null {
  const p = s.players.find((x) => x.id === id);
  return p ? { role: "play", mode: "hall", phase: s.phase, me: { id: p.id, name: p.name, avatar: p.avatar } } : null;
}
const init = (p: InitParams): S => ({ mode: "hall", code: p.code, phase: "lobby", locked: false, players: [], banned: [], lastActivity: p.now });

export const hall: Mode<HallRoom, HallHostView, HallPlayerView> = { id: "hall", init, reduce, hostView, playerView, alarmAt: () => null };
