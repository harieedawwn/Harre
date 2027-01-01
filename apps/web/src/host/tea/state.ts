/** What the stage of the tea shops needs to know, worked out from the view. */
import { useEffect, useMemo, useRef } from "react";
import { duelAt, duelOrder, type CupMatch, type TeaHostView, type TeaShop } from "@harre/core";
import { signOf } from "../../play/tea/shop";
import { t } from "../../text/t";
import { sfx, type CueId } from "../../sound";
import type { TeaState } from "../live/tea";

export type Now = () => number;
export const TREE_CFG = { champion: true, third: false };
export const clockOf = (v: TeaHostView, now: Now) => v.pausedAt ?? now();
export const nameOf = (v: TeaHostView, id: string | null) => v.players.find((p) => p.id === id)?.name ?? "";
export const placeOf = (v: TeaHostView, cur = v.cur) => duelOrder({ rounds: v.rounds, third: null }, TREE_CFG)[cur];
export const matchOf = (v: TeaHostView, cur = v.cur): CupMatch | null => duelAt({ rounds: v.rounds, third: null }, placeOf(v, cur));
/** the two teams of the running or next match, as places in `teams` */
export function pairOf(v: TeaHostView): [number, number] | null {
  if (v.pair) return [v.pair[0], v.pair[1]];
  const m = matchOf(v);
  return m?.a && m.b ? [Number(m.a.id), Number(m.b.id)] : null;
}
export function useStage(v: TeaHostView, shops: [TeaShop, TeaShop] | null, now: Now): TeaState {
  const time = useRef({ v, now });
  time.current = { v, now };
  return useMemo((): TeaState => {
    const pair = pairOf(v), code = new Map(v.players.map((p) => [p.id, p.avatar]));
    return {
      key: `${v.cur}:${pair?.join("-") ?? ""}:${pair?.map((i) => v.teams[i]!.seats.join()).join() ?? ""}:${pair?.map((i) => v.teams[i]!.name).join() ?? ""}`,
      phase: v.phase, at: v.at, openAt: v.openAt, closesAt: v.closesAt, clock: () => clockOf(time.current.v, time.current.now), paused: v.pausedAt !== null,
      shops, winner: v.winner, clear: v.cfg.clear, decider: v.decider, closed: t("tea.closed"),
      // where nobody is, the helper wears the clothes of somebody of the team
      teams: (pair ?? []).map((i, side) => { const x = v.teams[i]!; return { name: signOf(x.name), seats: [0, 1, 2].map((k) => { const id = x.seats[k] ?? x.ids[k % Math.max(1, x.ids.length)] ?? ""; return { id, code: code.get(id) ?? "00000000", name: nameOf(v, id), on: !!x.seats[k] && !shops?.[side]?.help[k] && !!v.players.find((p) => p.id === id)?.connected }; }) }; }),
      pov: v.cfg.pov !== false ? (name) => t("tea.pov", { name }) : null,
      codes: v.players.map((p) => p.avatar),
    };
  }, [v, shops]);
}
/** sounds of the page on their moment of the room's clock; one that is over stays silent */
export function useCues(v: TeaHostView, now: Now, cues: readonly { at: number; id: CueId; gain?: number; pan?: number; rate?: number }[]) {
  const done = useRef(new Set<string>()), key = JSON.stringify([v.pausedAt, cues]);
  useEffect(() => {
    if (v.pausedAt !== null) return;
    const ids = cues.flatMap(({ at, id, ...o }) => {
      const k = `${id}@${at}`, wait = at - now();
      return done.current.has(k) || wait < -250 ? [] : [window.setTimeout(() => { done.current.add(k); void sfx.play(id, o); }, Math.max(0, wait))];
    });
    return () => ids.forEach(clearTimeout);
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}
