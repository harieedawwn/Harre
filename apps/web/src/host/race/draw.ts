/** Who runs next: drawn by the projector's browser. */
import type { RaceHostView } from "@harre/core";

/** `n` in the lanes: those in `keep`, then by chance among the people who are here and have run least */
export function draw(v: Pick<RaceHostView, "players" | "ran">, n: number, keep: readonly string[] = []): string[] {
  const pool = v.players.filter((p) => p.connected && !keep.includes(p.id)).map((p) => ({ id: p.id, k: (v.ran[p.id] ?? 0) + Math.random() })).sort((a, b) => a.k - b.k);
  return [...keep, ...pool.slice(0, Math.max(0, n - keep.length)).map((x) => x.id)];
}
