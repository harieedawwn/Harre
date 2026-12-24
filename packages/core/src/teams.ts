/** Team helpers shared by the team battle and the group splitter. Pure, seeded. */
import { TEAM_MAX, TEAM_MIN } from "./protocol.js";

/** Colour slot per team index: the 4 answer colours (--c1..--c4) then --c5, --c6. */
export const teamColorVar = (index: number): string => `var(--c${(index % TEAM_MAX) + 1})`;

export function seededRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const clampTeams = (n: number): number => Math.min(TEAM_MAX, Math.max(TEAM_MIN, Math.round(n)));

/** Team count from a wanted team size (ceil(n / size), at least 2 when n >= 2). */
export function countForSize(n: number, size: number): number {
  return Math.max(1, Math.ceil(n / Math.max(1, size)));
}

/** Balanced random assignment: shuffle, deal round-robin from a random start team. Sizes differ by at most 1. */
export function assignTeams(ids: readonly string[], count: number, seed: number): Record<string, number> {
  const rnd = seededRng(seed);
  const order = [...ids];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j]!, order[i]!];
  }
  const start = Math.floor(rnd() * count);
  const out: Record<string, number> = {};
  order.forEach((id, i) => (out[id] = (start + i) % count));
  return out;
}

export function teamSizes(teamOf: Record<string, number>, ids: readonly string[], count: number): number[] {
  const sizes = Array<number>(count).fill(0);
  for (const id of ids) {
    const t = teamOf[id];
    if (t !== undefined && t < count) sizes[t]!++;
  }
  return sizes;
}

/** A smallest team, random among ties. */
export function smallestTeam(sizes: readonly number[], rnd: () => number): number {
  const min = Math.min(...sizes);
  const ties = sizes.flatMap((n, i) => (n === min ? [i] : []));
  return ties[Math.floor(rnd() * ties.length)]!;
}

/** Sizes for n people that differ by at most 1; the bigger ones start at a random team. */
export function evenSizes(n: number, count: number, rnd: () => number): number[] {
  const start = Math.floor(rnd() * count);
  return Array.from({ length: count }, (_, i) => Math.floor(n / count) + ((i - start + count) % count < n % count ? 1 : 0));
}

/** Random people into teams of exactly these sizes. `first` (phones) are spread over the teams before `rest` (typed names). */
export function dealInto(first: readonly string[], rest: readonly string[], sizes: readonly number[], seed: number): Record<string, number> {
  const rnd = seededRng(seed);
  const shuffled = (list: readonly string[]) => list.map((id) => ({ id, k: rnd() })).sort((a, b) => a.k - b.k).map((x) => x.id);
  const left = [...sizes];
  const out: Record<string, number> = {};
  for (const id of [...shuffled(first), ...shuffled(rest)]) {
    const share = left.map((n, i) => (sizes[i] ? n / sizes[i]! : 0));
    const best = Math.max(...share);
    const ties = share.flatMap((x, i) => (x === best ? [i] : []));
    const t = ties[Math.floor(rnd() * ties.length)]!;
    out[id] = t;
    left[t]!--;
  }
  return out;
}

/**
 * One person more or less in a team; the others give or take one, the biggest gives and the smallest takes, so the total stays.
 * Nobody's team drops below 1. People for whom `keep` is true (they chose their team) move last. Changes `teamOf`; false = not possible.
 */
export function resizeTeam(teamOf: Record<string, number>, ids: readonly string[], count: number, team: number, by: 1 | -1, keep: (id: string) => boolean = () => false): boolean {
  const sizes = teamSizes(teamOf, ids, count);
  if (count < 2 || team >= count) return false;
  const others = sizes.flatMap((n, i) => (i === team ? [] : [{ n, i }]));
  const from = by > 0 ? others.reduce((a, b) => (b.n > a.n ? b : a)).i : team;
  const to = by > 0 ? team : others.reduce((a, b) => (b.n < a.n ? b : a)).i;
  if (sizes[from]! <= 1) return false;
  teamOf[lastOf(teamOf, ids, from, keep)!] = to;
  return true;
}
const lastOf = (teamOf: Record<string, number>, ids: readonly string[], team: number, keep: (id: string) => boolean) => {
  const all = [...ids].reverse().filter((id) => teamOf[id] === team);
  return all.find((id) => !keep(id)) ?? all[0];
};

/** Move the latest-listed members of the biggest team to the smallest until sizes differ by at most 1; `keep` as in resizeTeam. */
export function rebalance(teamOf: Record<string, number>, ids: readonly string[], count: number, keep: (id: string) => boolean = () => false): void {
  for (let guard = 0; guard < ids.length * 2; guard++) {
    const sizes = teamSizes(teamOf, ids, count);
    const hi = sizes.indexOf(Math.max(...sizes));
    const lo = sizes.indexOf(Math.min(...sizes));
    if (sizes[hi]! - sizes[lo]! <= 1) return;
    const mover = lastOf(teamOf, ids, hi, keep);
    if (!mover) return;
    teamOf[mover] = lo;
  }
}

/** Team points for one question: average of the points of the members present when it opened (a miss counts 0). */
export function teamAverage(points: readonly number[]): number {
  return points.length ? Math.round(points.reduce((a, b) => a + b, 0) / points.length) : 0;
}

/** Competition ranking (1,1,3) for a score list; returns the rank per index. */
export function rankScores(scores: readonly number[]): number[] {
  const order = scores.map((v, i) => ({ v, i })).sort((a, b) => b.v - a.v || a.i - b.i);
  const ranks = Array<number>(scores.length).fill(0);
  order.forEach((x, k) => (ranks[x.i] = k > 0 && order[k - 1]!.v === x.v ? ranks[order[k - 1]!.i]! : k + 1));
  return ranks;
}
