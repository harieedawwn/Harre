/** Shared by poll and wall: anonymous lobby-less rooms with a simple player list. */
import { cleanAvatar } from "../../avatar.js";
import { ROOM_CAP } from "../../protocol.js";
import { cleanName, uniqueName } from "../../text-normalize.js";
import type { Out, RoomEvent } from "../types.js";

export interface BasePlayer {
  id: string;
  name: string;
  token: string;
  avatar: string;
  connected: boolean;
}
export interface BaseState<P extends BasePlayer> {
  players: P[];
  banned: string[];
  locked: boolean;
  phase: string;
}

export const views: Out = { to: "views" };

/** Returns the new/returning player, or null after pushing an error. */
export function joinPlayer<P extends BasePlayer>(
  s: BaseState<P>,
  ev: Extract<RoomEvent, { e: "join" }>,
  out: Out[],
  make: (b: BasePlayer) => P,
): P | null {
  const err = (code: "locked" | "full" | "kicked" | "ended" | "name") => {
    out.push({ to: "self", msg: { t: "error", code }, close: code !== "name" });
    return null;
  };
  if (ev.token && s.banned.includes(ev.token)) return err("kicked");
  let p = ev.token ? s.players.find((x) => x.token === ev.token) : undefined;
  if (!p) {
    if (s.phase === "ended") return err("ended");
    if (s.locked) return err("locked");
    if (s.players.length >= ROOM_CAP) return err("full");
    const name = cleanName(ev.name);
    if (!name) return err("name");
    p = make({ id: ev.newId, name: uniqueName(name, s.players.map((x) => x.name)), token: ev.newToken, avatar: cleanAvatar(ev.avatar ?? ""), connected: true });
    s.players.push(p);
  }
  p.connected = true;
  return p;
}

export function kickPlayer<P extends BasePlayer>(s: BaseState<P>, playerId: string, out: Out[]) {
  const p = s.players.find((x) => x.id === playerId);
  if (!p) return;
  s.players = s.players.filter((x) => x !== p);
  s.banned.push(p.token);
  out.push({ to: { player: p.id }, msg: { t: "kicked" }, close: true }, views);
}

/** The object waking up or its own alarm is not somebody using the room: a room nobody touches must expire. */
export const isActivity = (ev: RoomEvent) => !["tick", "rtt", "wake", "presence"].includes(ev.e);

/** After a server restart: whoever has not come back is offline. Names typed by the host have no phone to lose. */
export function presence(s: { players: { id: string; connected: boolean; typed?: boolean }[] }, ev: Extract<RoomEvent, { e: "presence" }>, out: Out[]) {
  for (const p of s.players) if (!p.typed) p.connected = ev.online.includes(p.id);
  out.push(views);
}

/** Lobby only: cosmetic, nothing else changes. */
export function setAvatar(s: { players: { id: string; avatar: string }[]; phase: string }, ev: Extract<RoomEvent, { e: "avatar" }>, out: Out[]) {
  const p = s.players.find((x) => x.id === ev.playerId);
  if (!p || s.phase !== "lobby") return;
  p.avatar = cleanAvatar(ev.avatar);
  out.push(views);
}

export const roster = (s: BaseState<BasePlayer>) => s.players.map((p) => ({ id: p.id, name: p.name, avatar: p.avatar, connected: p.connected }));
