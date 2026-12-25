/** Which film the class gets: what happened decides. Pure; the host remembers the boards it has shown (`Past`). */
import type { HostView, RaceHostView, TeamHostView, TugHostView } from "@harre/core";
import { t } from "../../text/t";
import { sideName } from "../tug/state";

type Quiz = HostView | TeamHostView | TugHostView | RaceHostView;
export interface Person { id: string; name: string; code: string }
/** one place: a person or a team */
export interface Act { place: number; name: string; people: Person[]; score: string }
/** `none` = nobody scored */
export type StoryId = "classic" | "close" | "comeback" | "runaway" | "team" | "none";
export interface Story { id: StoryId; /** the first two have the same score */ even?: boolean; acts: Act[]; rest: Person[]; /** the reason in a few words */ line: string; /** nobody won */ draw: boolean }
/** places of everybody after each board, oldest first */
export type Past = Map<string, number>[];

const rankBy = (l: readonly { id: string; score: number }[]) => new Map(l.map((p) => [p.id, 1 + l.filter((q) => q.score > p.score).length]));
export function remember(past: Past, v: Quiz) {
  past.push("runners" in v ? new Map(v.runners.map((r) => [r.id, r.place])) : rankBy(v.players));
}

/** people of a team in the film */
const TEAM = 3;
export function storyOf(v: Quiz, past: Past): Story {
  const code = new Map(v.players.map((p) => [p.id, p.avatar]));
  const person = (p: { id: string; name: string; avatar?: string }): Person => ({ id: p.id, name: p.name, code: p.avatar ?? code.get(p.id) ?? "" });
  const mode = "mode" in v ? v.mode : "classic";
  const done = (id: StoryId, acts: Act[], line = "", draw = false): Story => {
    const seen = new Set(acts.flatMap((a) => a.people.map((p) => p.id)));
    return { id, acts, line, draw, rest: v.players.filter((p) => p.connected && !seen.has(p.id)).slice(0, 60 - seen.size).map(person) };
  };
  if ("teams" in v) {
    const win = "winner" in v ? v.winner : undefined, draw = win === "draw" || win === null;
    const teams = v.teams.filter((x) => x.members.length).map((x) => ({ x, place: win === undefined ? x.rank : draw || win === x.index ? 1 : 2 })).sort((a, b) => a.place - b.place || a.x.index - b.x.index);
    if (win !== undefined && draw) return done("team", teams.map(({ x }) => ({ place: 1, name: sideName(x.index), score: "", people: x.members.slice(0, 6).map(person) })), "", true);
    return done("team", teams.filter((x) => x.place <= 3).slice(0, 3).map(({ x, place }) => ({ place, name: win === undefined ? t("team.name", { n: x.index + 1 }) : sideName(x.index), score: win === undefined ? String(x.score) : t("tug.count", { n: (v as TugHostView).right[x.index] ?? 0 }), people: x.members.slice(0, win === undefined ? TEAM : 6).map(person) })));
  }
  const top = v.podium ?? [];
  const acts: Act[] = top.slice(0, 3).map((r) => ({ place: r.rank, name: r.name, people: [person(r)], score: mode === "race" ? `${r.score}%` : String(r.score) }));
  const [a, b] = [top[0]?.score ?? 0, top[1]?.score ?? 0];
  if (!a) return done("none", acts);
  const gap = a - b, n = v.players.length, unit = (x: number) => (mode === "race" ? `${x}%` : t("film.points", { n: x }));
  if (top[1] && b > 0 && gap >= 0 && gap <= (mode === "race" ? 3 : Math.max(50, a * 0.03))) return { ...done("close", acts, gap ? t("film.close", { n: unit(gap) }) : t("film.even")), even: !gap };
  // the first board says little: everybody is still close together
  const worst = Math.max(0, ...past.slice(1).map((m) => m.get(top[0]?.id ?? "") ?? 0));
  if (worst >= Math.max(4, Math.ceil(n * 0.3))) return done("comeback", acts, t("film.comeback", { n: worst }));
  if (top[1] && gap > 0 && gap >= a * 0.2) return done("runaway", acts, t("film.runaway", { n: unit(gap) }));
  return done("classic", acts);
}
