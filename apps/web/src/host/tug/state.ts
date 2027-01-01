/** What a drawing of the tug needs, without saying how it looks: Rope.tsx draws it flat, live/tug.ts in 3D. */
import { useEffect, useRef, useState } from "react";
import type { TugHostView } from "@harre/core";
import { t } from "../../text/t";
import { ropeBus, type RopeMsg } from "./bus";

export interface RopeSide { index: 0 | 1; name: string; members: { id: string; name: string; avatar?: string; connected?: boolean; typed?: boolean }[] }
export interface RopeState {
  /** −100 (left has won) … 100 (right has won) */
  pos: number;
  /** how hard each team pulls now, 0 … 1: its right answers of the last seconds, per head */
  force: [number, number];
  sides: [RopeSide, RopeSide];
  /** null while the match runs */
  winner: 0 | 1 | "draw" | null;
}
/** holds the rope: has a phone that is there, or needs none */
export const isHere = (m: RopeSide["members"][number]) => m.connected !== false || !!m.typed;
/** the most of a team on the rope; the picture with one fixed camera is for so many, above that a director takes over */
export const ON_ROPE = 25, CALM = 6;
export const isLong = (sides: readonly RopeSide[]) => sides.some((x) => x.members.filter(isHere).length > CALM);
export const sideName = (i: number) => t(i === 0 ? "tug.left" : "tug.right");

const WINDOW_MS = 5000;
/** right answers per head in that time that count as pulling with all one's strength: one every four seconds */
const FULL = 1.25;
type Seen = RopeMsg & { at: number };

/** right answers of both teams within the last 5 s, from the running totals the room sends */
export function forceOf(seen: readonly Seen[], heads: readonly [number, number], now: number): [number, number] {
  const last = seen[seen.length - 1];
  const before = seen.reduce<Seen | undefined>((a, x) => (x.at <= now - WINDOW_MS ? x : a), undefined) ?? seen[0];
  if (!last || !before) return [0, 0];
  return [0, 1].map((i) => Math.min(1, Math.max(0, last.right[i]! - before.right[i]!) / (Math.max(1, heads[i]!) * FULL))) as [number, number];
}

/** The rope as it is now. Fades by itself when nobody answers any more. */
export function useRope(v: TugHostView): RopeState {
  const seen = useRef<Seen[]>([{ pos: v.pos, right: v.right, at: Date.now() }]);
  const [, redraw] = useState(0);
  const running = v.phase === "open" && v.pausedAt === null;
  useEffect(() => {
    const put = (m: RopeMsg) => {
      const now = Date.now(), list = seen.current;
      list.push({ ...m, at: now });
      // one from before the window stays as its beginning
      while (list.length > 2 && list[1]!.at < now - WINDOW_MS) list.shift();
      redraw((n) => n + 1);
    };
    put({ pos: v.pos, right: v.right });
    return ropeBus.on(put);
  }, [v]);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => redraw((n) => n + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  const side = (index: 0 | 1): RopeSide => ({ index, name: sideName(index), members: v.teams[index]?.members ?? [] });
  const heads = [0, 1].map((i) => v.teams[i]?.members.filter((m) => m.connected && !m.typed).length ?? 0) as [number, number];
  const over = v.phase !== "open" && v.phase !== "intro";
  return { pos: over ? v.pos : seen.current[seen.current.length - 1]!.pos, force: running ? forceOf(seen.current, heads, Date.now()) : [0, 0], sides: [side(0), side(1)], winner: over ? v.winner : null };
}
