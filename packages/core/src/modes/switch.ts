/** Same room, next game: a fresh state of another mode with the same people (docs/spec/modes.md "Same room, next game"). */
import type { Quiz } from "../quiz/schema.js";
import type { Mode } from "./types.js";

/** Phases between games. Tools also rest after a result: closed (poll, wall), done (split), caught (picker). */
const RESTING: ReadonlySet<string> = new Set(["lobby", "podium", "awards", "ended", "done", "caught"]);

interface AnyState {
  mode: string;
  code: string;
  phase: string;
  locked: boolean;
  banned: string[];
  players: { id: string; name: string; token: string; avatar?: string; connected: boolean; typed?: boolean }[];
}

export function canSwitch(s: Pick<AnyState, "mode" | "phase">): boolean {
  return RESTING.has(s.phase) || (s.phase === "closed" && (s.mode === "poll" || s.mode === "wall"));
}

/** Keeps code, players (id, name, token, avatar, connection), bans and lock; scores start fresh. */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function switchRoom(old: AnyState, to: Mode<any>, quiz: Quiz, settings: Record<string, unknown> | undefined, now: number): any {
  let s = to.init({ code: old.code, quiz, settings, now });
  s.banned = [...old.banned];
  // names the host typed for the picker have no phone: a quiz would wait for their answers at every question
  const typed = old.players.filter((p) => p.typed).map((p) => p.name);
  for (const p of old.players) {
    if (p.typed) continue;
    s = to.reduce(s, { e: "join", name: p.name, newId: p.id, newToken: p.token, avatar: p.avatar }, now).state;
    if (!p.connected) s = to.reduce(s, { e: "leave", playerId: p.id }, now).state;
  }
  if (to.id === "picker" && typed.length) s = to.reduce(s, { e: "host", cmd: { t: "pickerNames", names: typed } }, now).state;
  s.locked = old.locked;
  return s;
}
