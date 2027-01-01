/**
 * Which question comes next in the duels (docs/spec/modes.md "cup"): the one that was shown least often, among those the one that was longest
 * ago, ties by chance; a question kept for a late round not before it. Pure: the room stores what it needs, the lobby plays it through (`plan.ts`).
 */
import type { CupConfig } from "../../protocol.js";
import type { Keep } from "../../quiz/keep.js";
import { movable } from "../../quiz/movable.js";
import { CHOICE_IDS, type ChoiceQuestion } from "../../quiz/schema.js";
import { shuffled } from "../tug/deck.js";
import type { CupPlace } from "./tree.js";

export type Level = Keep | null;
/** how often a question was shown, and when last (the running number of the question) */
export interface Shown { n: number; at: number }

/** 0 = an early round, 1 = quarter-final, 2 = semi-final and the duel for third place, 3 = final */
export type Stage = 0 | 1 | 2 | 3;
const STAGE: Record<Exclude<Keep, "tie">, Stage> = { quarter: 1, semi: 2, final: 3 };
/** @param rounds how many the tree has */
export const stageOf = (p: CupPlace, rounds: number): Stage => (p.r === rounds ? 2 : (Math.max(0, 3 - (rounds - 1 - p.r)) as Stage));
export const stageOfLevel = (l: Level): Stage | null => (l === null ? 0 : l === "tie" ? null : STAGE[l]);
/** Marks count only while the switch is on and there is a final to keep something for. */
export const keeps = (cfg: Pick<CupConfig, "keep" | "champion">): boolean => cfg.keep && cfg.champion;
export const levelsIn = (levels: readonly Level[], cfg: Pick<CupConfig, "keep" | "champion">): readonly Level[] => (keeps(cfg) ? levels : levels.map(() => null));

/** what one duel may draw from */
export interface Share {
  stage: Stage;
  /** its part of the questions of this stage that nobody has seen */
  own: number[];
  /** parts of the duels of this stage that are still to come: only when nothing else is left */
  held: number[];
  /** seen in an earlier duel of this stage: the class still has it in its ears, so it does not decide this one either while others are left */
  told: number[];
  /** shown in this duel */
  used: number[];
}

/** the best of these by the rule; undefined = there is none */
export function best(from: readonly number[], shown: readonly Shown[], rnd: () => number): number | undefined {
  let top: number[] = [], k: [number, number] = [Infinity, Infinity];
  for (const i of from) {
    const o: [number, number] = [shown[i]!.n, shown[i]!.at], d = o[0] - k[0] || o[1] - k[1];
    if (d > 0) continue;
    if (d < 0) (top = []), (k = o);
    top.push(i);
  }
  return top[Math.floor(rnd() * top.length)];
}

/**
 * When a duel begins: the unseen questions of its stage are divided by the duels of this stage that are left, this one included.
 * @param since number of the last question before this stage began
 */
export function shareOut(levels: readonly Level[], shown: readonly Shown[], stage: Stage, left: number, since: number, kept: boolean, rnd: () => number): Share {
  const fresh = kept ? levels.flatMap((l, i) => (stageOfLevel(l) === stage && !shown[i]!.n ? [i] : [])) : [];
  const mix = shuffled(fresh, rnd), n = Math.ceil(mix.length / Math.max(1, left));
  return { stage, own: mix.slice(0, n), held: mix.slice(n), told: kept ? shown.flatMap((x, i) => (x.n && x.at > since ? [i] : [])) : [], used: [] };
}
/** how many duels of the same stage are still to come, `cur` included */
export const duelsLeft = (order: readonly CupPlace[], cur: number, rounds: number): number => order.slice(cur).filter((p) => stageOf(p, rounds) === stageOf(order[cur]!, rounds)).length;

/** @param tie a deciding question: the ones kept for it first */
export function pick(levels: readonly Level[], shown: readonly Shown[], d: Share, tie: boolean, rnd: () => number): number {
  const used = new Set(d.used), held = new Set(d.held), told = new Set(d.told), left = (l: readonly number[]) => l.filter((i) => !used.has(i));
  const ties = tie ? levels.flatMap((l, i) => (l === "tie" ? [i] : [])) : [];
  const open = levels.flatMap((l, i) => { const s = stageOfLevel(l); return s !== null && s <= d.stage ? [i] : []; });
  const all = [...ties, ...open];
  const from = [
    left(ties).filter((i) => !shown[i]!.n),
    left(d.own),
    left(all).filter((i) => !held.has(i) && !told.has(i)),
    left(all).filter((i) => !held.has(i)),
    left(all), // rather from the next duel's part than twice in this one
    all,
    levels.map((_, i) => i),
  ].find((l) => l.length)!;
  return best(from, shown, rnd)!;
}

/** Place on the pads → the question's own letter; drawn anew each time it is shown, so that "it was B" is worth nothing. */
export function deal(q: ChoiceQuestion, rnd: () => number): string[] {
  const ids = q.choices.map((c) => c.id);
  return movable(q) ? shuffled(ids.map((_, i) => i), rnd).map((i) => ids[i]!) : ids;
}
/** the question as it is shown: A, B, C … from the top, whatever stands there */
export const dealt = (q: ChoiceQuestion, letters: readonly string[] | null): ChoiceQuestion =>
  !letters || letters.length !== q.choices.length ? q : { ...q, choices: letters.map((own, i) => ({ ...q.choices.find((c) => c.id === own)!, id: CHOICE_IDS[i]! })) };
