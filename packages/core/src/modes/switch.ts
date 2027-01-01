/** Same room, next game: a fresh state of another mode with the same people (docs/spec/modes.md "Same room, next game"). */
import type { Quiz } from "../quiz/schema.js";
import { uniqueName } from "../text-normalize.js";
import type { HallState } from "./hall/hall.js";
import type { Mode, Typed } from "./types.js";

/** Phases between games. Tools also rest after a result: closed (poll, wall), done (split), caught (picker). */
const RESTING: ReadonlySet<string> = new Set(["lobby", "podium", "awards", "ended", "done", "caught"]);

interface AnyState {
  mode: string;
  code: string;
  phase: string;
  locked: boolean;
  banned: string[];
  players: Person[];
  watchers?: Person[];
  typed?: Typed[];
  bag?: string[];
  hall?: HallState;
  away?: { at: number; endAt: number };
}
interface Person {
  id: string;
  name: string;
  token: string;
  avatar?: string;
  connected: boolean;
  typed?: boolean;
}

/** phones a mode needs to make sense; the host's start buttons say how many are missing */
const NEED: Record<string, number> = { classic: 1, race: 1, team: 2, tug: 2, cup: 2, tea: 2 };
export const missingPlayers = (mode: string, phones: number): number => Math.max(0, (NEED[mode] ?? 0) - phones);

const TEAMS_NEEDED = 2;
/**
 * Teams that still need somebody who can answer (a phone that is connected) before a game of teams may start.
 * The same rule for the start button and the reducers; `teams` are the rows of the host view.
 */
export const missingTeams = (teams: readonly { members: readonly { connected: boolean; typed?: boolean }[] }[]): number =>
  Math.max(0, TEAMS_NEEDED - teams.filter((x) => x.members.some((m) => m.connected && !m.typed)).length);

/** Who plays the next game: ids, and their teams in the same order. */
export interface RosterPick {
  roster?: readonly string[];
  teams?: readonly number[];
}

export function canSwitch(s: Pick<AnyState, "mode" | "phase"> & { shut?: boolean }): boolean {
  if (s.shut) return false;
  return RESTING.has(s.phase) || (s.phase === "closed" && (s.mode === "poll" || s.mode === "wall"));
}

/**
 * Keeps code, people (id, name, token, avatar, connection), typed names, the caught list, bans and lock; scores start fresh.
 * With a roster the quiz modes let only those play, the others watch. Tools always have everybody.
 */
export function switchRoom(old: AnyState, to: Mode<any>, quiz: Quiz, settings: Record<string, unknown> | undefined, now: number, pick: RosterPick = {}): any { // eslint-disable-line @typescript-eslint/no-explicit-any
  let s = to.init({ code: old.code, quiz, settings, now });
  s.banned = [...old.banned];
  const phones = [...old.players.filter((p) => !p.typed), ...(old.watchers ?? [])];
  const typed: Typed[] = [...old.players.filter((p) => p.typed).map((p) => ({ id: p.id, name: p.name, avatar: p.avatar ?? "", on: true })), ...(old.typed ?? [])];
  const quizMode = "qi" in s;
  const chosen = new Set(quizMode ? pick.roster : []);
  const some = [...phones, ...typed].some((p) => chosen.has(p.id)); // a list of people who all left picks nobody
  const plays = (id: string) => !some || chosen.has(id);
  // whoever joins once the roster stands becomes a watcher
  for (const p of [...phones.filter((x) => plays(x.id)), ...phones.filter((x) => !plays(x.id))]) {
    if (some && !plays(p.id)) s.roster = true;
    s = to.reduce(s, { e: "join", name: p.name, newId: p.id, newToken: p.token, avatar: p.avatar }, now).state;
    if (!p.connected) s = to.reduce(s, { e: "leave", playerId: p.id }, now).state;
  }
  if (some) s.roster = true;
  s.bag = [...(old.bag ?? [])];
  const names = phones.map((p) => p.name);
  for (const p of typed) names.push((p.name = uniqueName(p.name, names)));
  if (to.id === "picker") {
    for (const p of typed) s.players.push({ id: p.id, name: p.name, token: "", avatar: p.avatar, connected: true, spot: null, inRound: true, typed: true });
    s = to.reduce(s, { e: "host", cmd: { t: "pickerSettings", settings: {} } }, now).state; // as many places as people
  } else s.typed = typed.map((p) => ({ ...p, on: plays(p.id) }));
  to.seat?.(s, some && pick.teams?.length ? Object.fromEntries(pick.roster!.flatMap((id, i) => (pick.teams![i] === undefined ? [] : [[id, pick.teams![i]!]]))) : null);
  s.locked = old.locked;
  if (old.away) s.away = { ...old.away }; // the projector went while the quiz was loading
  if (old.hall) s.hall = structuredClone(old.hall); // whoever sits stays seated
  return s;
}
