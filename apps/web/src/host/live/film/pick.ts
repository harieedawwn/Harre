/**
 * Which scenes make up the film of this game. What happened (host/film/story.ts) comes first, then who they are (their nature picks how they act
 * it), then what this room saw last: never the same row of scenes twice running. The table in docs/spec/art-kit.md says it in words;
 * `tools/3d/cine/often.mjs` counts it.
 */
import { CAST, type Nature } from "../../../three/cine/figure";
import type { Person, Story } from "../../film/story";

export type Manner = "proud" | "shy" | "bouncy";
/** the two ways third and second place come on */
export type Way = "proud" | "shy";
export interface Row {
  win: "duo" | "walk" | "comeback" | "runaway" | "team" | "none";
  third?: Way;
  second?: Way;
  /** how the winner acts, and in `duo` the one beside them */
  by?: Manner;
  with?: Manner;
  /** duo: which of the two (index of the place) stands left in the picture, and which side (0 = left) stops first: by chance, so neither tells anything */
  left?: 0 | 1;
  early?: 0 | 1;
}
const MANNERS: readonly Manner[] = ["proud", "shy", "bouncy"];
/** the same scenes, acted the same way? Who stands where makes no other film */
const same = (a: Row, b: Row) => (["win", "third", "second", "by", "with"] as const).every((k) => a[k] === b[k]);

export function pick(s: Story, nature: (p: Person) => Nature, last: Row | null): Row {
  if (s.id === "team" || s.id === "none") return { win: s.id };
  const [a, b, c] = s.acts.map((x) => x.people[0]!), how = (p: Person) => CAST[nature(p)].act, way = (p: Person): Way => (how(p) === "shy" ? "shy" : "proud"), other = (w: Way): Way => (w === "shy" ? "proud" : "shy");
  const win = s.want?.win ?? (s.alone || !b ? "walk" : s.id === "close" ? "duo" : s.id === "comeback" ? "comeback" : s.id === "runaway" && last?.win !== "runaway" ? "runaway" : last?.win === "duo" ? "walk" : "duo");
  const row: Row = { win };
  if (c && win !== "runaway" && !s.alone) row.third = way(c);
  if (b && (win === "walk" || win === "comeback") && !s.alone) row.second = way(b);
  if (win === "walk" || win === "duo") row.by = how(a!);
  if (win === "duo") {
    row.with = how(b!);
    const two = [a!.id, b!.id].sort(), h = hash(`${two.join()}:${s.acts.slice(0, 2).map((x) => x.score).sort().join()}`);
    row.left = s.want?.left ?? (two[h & 1] === a!.id ? 0 : 1);
    row.early = ((h >> 1) & 1) as 0 | 1;
  }
  // seen just now: somebody comes on in the other way
  const again: Row[] = [row];
  if (row.third) again.push({ ...row, third: other(row.third) });
  if (row.second) again.push({ ...row, second: other(row.second) });
  if (row.by) for (const m of MANNERS) again.push({ ...row, by: m });
  return again.find((r) => !last || !same(r, last)) ?? row;
}
function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h ^ (h >>> 13)) >>> 0;
}

interface Seen { game: string; row: Row; before: Row | null }
const kept = new Map<string, Seen>();
/** the row for this game; the room remembers it, and a page opened again at the end of the same game gets the same one */
export function rowOf(s: Story, nature: (p: Person) => Nature): Row {
  if (!s.room || s.want) return pick(s, nature, null);
  const key = `film:${s.room}`, game = JSON.stringify([s.id, s.acts.map((x) => [x.score, ...x.people.map((p) => p.id)])]);
  let seen = kept.get(key) ?? null;
  try { seen ??= JSON.parse(sessionStorage.getItem(key) ?? "null") as Seen | null; } catch { /* a browser that keeps nothing */ }
  const before = seen?.game === game ? seen.before : (seen?.row ?? null), now: Seen = { game, row: pick(s, nature, before), before };
  kept.set(key, now);
  try { sessionStorage.setItem(key, JSON.stringify(now)); } catch { /* likewise */ }
  return now.row;
}
