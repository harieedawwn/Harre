/**
 * The final film as a row of scenes: which edits (three/cine) this game gets, with whom, how long, which names stand there, which moment of
 * whom becomes a print. What happened in the game (host/film/story.ts) and what the room saw last pick the row (pick.ts).
 */
import type { Act as Rank, Person, Story } from "../../film/story";
import type { Figure } from "../../../three/cine/figure";
import { castEdit, type Piece } from "../../../three/cine/player";
import type { Take } from "../../../three/cine/take";
import type { Row } from "./pick";

/** a name on the picture: seconds of the film; `low` = under the person it belongs to, otherwise a title beside them */
export interface Title { act: number; side: "left" | "right" | "low"; from: number; to: number; /** from here on the place stands with the name */ place: number; /** with the reason why this story */ line: boolean; /** whose x a low name follows */ of: Figure | null }
export interface Segment { id: string; piece: Piece; from: number; /** second of the edit the scene begins with */ skip: number; secs: number }
/** a moment for the table: second of the film, and who has to be in the picture (none = the picture as it is) */
export interface Still { act: number; seg: number; t: number; who: Figure[] }
export interface Reel { segs: Segment[]; titles: Title[]; stills: Still[]; secs: number }

/** what the scenes of a story need from the server */
const FILES: Record<Row["win"], string[]> = { duo: ["duo"], walk: ["winner"], comeback: ["stories"], runaway: ["stories"], team: ["places", "winner"], none: [] };
export const filesOf = (r: Row): string[] => [...new Set([...(r.third || r.second ? ["places"] : []), ...FILES[r.win], "klass"])];
/** the winner's walk begins with a second of black; there has been enough of that by then */
const SKIP = 0.8, END = 0.15;

export function reelOf(story: Story, row: Row, takes: Map<string, Take>, fig: (p: Person) => Figure, klass: (from: number) => Piece): Reel {
  const segs: Segment[] = [], titles: Title[] = [], stills: Still[] = [], ranks = story.acts;
  let at = 0;
  const add = (id: string, piece: Piece, skip = 0) => {
    const s = { id, piece, from: at, skip, secs: piece.edit.secs - skip };
    segs.push(s);
    at += s.secs;
    return s;
  };
  const title = (s: Segment, act: number, side: Title["side"], from: number, o: { to?: number; place?: number; line?: boolean; of?: Figure } = {}) =>
    titles.push({ act, side, from: s.from + from - s.skip, to: s.from + (o.to ?? s.piece.edit.secs) - s.skip, place: s.from + (o.place ?? from) - s.skip, line: !!o.line, of: o.of ?? null });
  const still = (s: Segment, act: number, who: Figure[], t = s.piece.edit.marks.print!) => stills.push({ act, seg: segs.indexOf(s), t: s.from + t - s.skip, who });

  /** third and second: everybody of that place, side by side */
  const place = (act: number, name: "third" | "second") => {
    const r = ranks[act]!, figs = r.people.map(fig), take = takes.get("places")!, f = figs[0]!;
    const p = figs.length > 1 ? group(take, name === "third" ? "team3" : "team2", figs) : castEdit(take, `${name}.${row[name] ?? "proud"}`, () => f);
    const s = add(name, p);
    title(s, act, name === "third" && figs.length === 1 ? "right" : "left", p.edit.marks.name!);
    still(s, act, figs);
  };
  /** an edit for up to three, set round the middle whatever their number */
  const group = (take: Take, id: string, figs: Figure[]): Piece => {
    const p = castEdit(take, id, (role) => figs[role.charCodeAt(2) - 97]), n = p.parts.length;
    // the one in the middle of three is the second; two stand closer, one alone in the middle
    p.parts.forEach((x, i) => {
      x.x = n === 3 ? x.x : (i - (n - 1) / 2) * 0.72;
      const [file, act] = x.act.includes("/") ? (x.act.split("/") as [string, string]) : [null, x.act];
      if (file) (x.take = takes.get(file)!), (x.act = act);
    });
    return p;
  };
  const [a, b, c] = ranks, one = a && fig(a.people[0]!), two = b?.people[0] && fig(b.people[0]), three = c?.people[0] && fig(c.people[0]);

  if (story.id === "team") {
    if (c) place(2, "third");
    if (b) place(1, "second");
    if (a) {
      const figs = a.people.map(fig), s = add("team", group(takes.get("places")!, "team1", figs));
      title(s, 0, "left", s.piece.edit.marks.name!, { line: true });
    }
  } else if (row.win !== "none" && one) {
    if (row.third && !story.want?.only) place(2, "third");
    if (row.win === "duo") {
      const left = row.left ? two! : one, right = row.left ? one : two!, manner = (f: Figure) => (f === one ? row.by : row.with);
      const s = add("duo", castEdit(takes.get("duo")!, story.even ? "duo.even" : row.left ? "duo.r" : "duo.l", (r) => (story.even ? (r === "p1" ? left : right) : r === "p1" ? one : two), (act, f) => `${act}.${manner(f)}`)), m = s.piece.edit.marks;
      // every act has its partner on its left hand; one of the two is a little ahead of the other; wide hats stand farther apart
      const half = s.piece.parts.reduce((n, p) => n + p.fig.span(Math.abs(p.x)), 0) / 2;
      for (const p of s.piece.parts) (p.mirror = p.x > 0), (p.x = p.mirror ? half : -half), (p.at = (p.x > 0) === !!row.early ? -m.early! : 0);
      for (const [i, f] of [one, two!].entries()) title(s, i, "low", m.first!, { place: m.name! + i * 0.7, line: i === 0, of: f });
      if (story.want?.only) still(s, 0, [one]);
      still(s, 1, [two!]);
    } else if (row.win === "runaway") {
      const s = add("runaway", castEdit(takes.get("stories")!, "runaway", (r) => (r === "p1" ? one : r === "p2" ? two : three))), m = s.piece.edit.marks;
      title(s, 0, "left", m.name!, { to: s.piece.edit.shots[1]!.from, line: true });
      if (two) title(s, 1, "low", m.second!, { to: s.piece.edit.shots[2]!.from, of: two }), still(s, 1, [two], m.joy! - 0.5);
      if (three) title(s, 2, "low", m.third!, { to: s.piece.edit.shots[2]!.from, of: three }), still(s, 2, [three], m.joy! - 0.7);
      title(s, 0, "low", m.joy!, { of: one });
    } else {
      if (row.second) place(1, "second");
      if (row.win === "comeback") {
        const s = add("comeback", castEdit(takes.get("stories")!, "comeback", () => one));
        title(s, 0, "right", s.piece.edit.marks.name!, { line: true });
      } else {
        const s = add("winner", castEdit(takes.get("winner")!, row.by!, () => one), SKIP);
        title(s, 0, "left", s.piece.edit.marks.name!, { line: true });
      }
    }
  }
  if (!story.want?.only) {
    const s = add("klass", klass(at));
    // whoever had no scene of their own is taken out of the class photo
    if (story.id === "none") ranks.forEach((r, i) => still(s, i, r.people.map(fig)));
    else if (a) {
      still(s, 0, [], s.piece.edit.secs - 0.02);
      if (story.alone) ranks.slice(1).forEach((r, i) => still(s, i + 1, r.people.map(fig)));
    }
  }
  // a name goes a moment before its scene does
  for (const t of titles) t.to = Math.min(t.to, segs.find((x) => t.from >= x.from && t.from < x.from + x.secs)!.from + segs.find((x) => t.from >= x.from && t.from < x.from + x.secs)!.secs) - END;
  return { segs, titles, stills, secs: at };
}
/** everybody the film shows, the principals first */
export const castOf = (s: Story): { person: Person; fine: boolean }[] => [...s.acts.flatMap((a: Rank) => a.people.map((person) => ({ person, fine: true }))), ...s.rest.map((person) => ({ person, fine: false }))];
