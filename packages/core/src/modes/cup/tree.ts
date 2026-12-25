/**
 * The tree of the duels (docs/spec/modes.md "cup"). `rounds[r]` holds every duel of round r from top to bottom, the first half of it on the
 * left side of the picture, the rest on the right; the winner of duel i goes to duel i >> 1 of the next round. Nothing ever changes its place.
 */
import type { CupConfig, CupMatch, CupSide } from "../../protocol.js";

/** a duel in the tree; `r` = the number of rounds is the one for the third place */
export interface CupPlace { r: number; i: number }
type Tree = { rounds: readonly { matches: readonly CupMatch[] }[]; third: CupMatch | null };
type Rules = Pick<CupConfig, "champion" | "third">;

/** how many duels the first round has for a line of n: whoever is behind them in the line has a bye */
export const firstDuels = (n: number): number => (n < 2 ? 0 : n - 2 ** Math.ceil(Math.log2(n)) / 2);

/** 0 … n-1 in the order in which duels are shown: left and right half in turn, from top to bottom */
export const inTurn = (n: number): number[] => Array.from({ length: n }, (_, k) => (n === 1 ? 0 : (k >> 1) + (k % 2) * (n / 2)));
/** 0 … n-1 (n a power of two) spread as evenly as possible: every prefix is even over halves, quarters … */
const spread = (n: number): number[] => {
  const bits = Math.log2(n);
  return Array.from({ length: n }, (_, k) => { let x = 0; for (let b = 0; b < bits; b++) if (k & (1 << b)) x |= 1 << (bits - 1 - b); return x; });
};

const none = (): CupMatch => ({ a: null, b: null, winner: null, by: null });
/** 1st meets 2nd, 3rd meets 4th … in the order the duels are shown; the rest of the line stands in the second round */
export function plant(line: readonly CupSide[]): CupMatch[][] {
  const half = Math.max(1, 2 ** Math.ceil(Math.log2(line.length)) / 2), duels = firstDuels(line.length);
  const fights = new Set(spread(half).slice(0, duels));
  const rounds: CupMatch[][] = [];
  for (let n = half; n >= 1; n /= 2) rounds.push(Array.from({ length: n }, none));
  let duel = 0, bye = duels * 2;
  for (const i of inTurn(half)) {
    if (fights.has(i)) { rounds[0]![i] = { ...none(), a: line[duel * 2]!, b: line[duel * 2 + 1]! }; duel++; continue; }
    const x = line[bye++]!;
    rounds[0]![i] = { a: x, b: null, winner: 0, by: "bye" };
    rounds[1]![i >> 1]![i % 2 ? "b" : "a"] = { ...x };
  }
  return rounds;
}

/** the losers of the semi-finals meet: only when both of these were fought */
const hasThird = (t: Tree, rules: Rules) => rules.champion && rules.third && t.rounds.length > 1 && t.rounds.at(-2)!.matches.every((m) => m.by !== "bye");
/** every duel of the tournament in the order it is shown */
export function duelOrder(t: Tree, rules: Rules): CupPlace[] {
  const out: CupPlace[] = [];
  t.rounds.forEach(({ matches }, r) => {
    if (r && !rules.champion) return;
    if (r === t.rounds.length - 1 && hasThird(t, rules)) out.push({ r: r + 1, i: 0 });
    for (const i of inTurn(matches.length)) if (matches[i]!.by !== "bye") out.push({ r, i });
  });
  return out;
}
export const duelAt = (t: Tree, p: CupPlace | undefined): CupMatch | null => (!p ? null : p.r === t.rounds.length ? t.third : (t.rounds[p.r]?.matches[p.i] ?? null));
