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

/** Move the latest-listed members of the biggest team to the smallest until sizes differ by at most 1. */
export function rebalance(teamOf: Record<string, number>, ids: readonly string[], count: number): void {
  for (let guard = 0; guard < ids.length * 2; guard++) {
    const sizes = teamSizes(teamOf, ids, count);
    const hi = sizes.indexOf(Math.max(...sizes));
    const lo = sizes.indexOf(Math.min(...sizes));
    if (sizes[hi]! - sizes[lo]! <= 1) return;
    const mover = [...ids].reverse().find((id) => teamOf[id] === hi);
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
