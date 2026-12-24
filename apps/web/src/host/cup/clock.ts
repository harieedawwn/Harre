/** The duel's clock on the projector: every step is a server time; a pause stops them all (`pausedAt`). */
import { useEffect, useRef, useState } from "react";
import type { CupHostView, CupMatch } from "@harre/core";
import { sfx, type CueId } from "../../sound";
import { t } from "../../text/t";

export type Now = () => number;
export const clockOf = (v: CupHostView, now: Now) => v.pausedAt ?? now();

/** Draws again at each of these moments, and returns the clock as of this drawing. */
export function useSteps(v: CupHostView, now: Now, times: readonly number[]): number {
  const [, again] = useState(0);
  const c = clockOf(v, now);
  const next = Math.min(...times.filter((x) => x > c));
  useEffect(() => {
    if (v.pausedAt !== null || next === Infinity) return;
    const id = setTimeout(() => again((n) => n + 1), Math.max(0, next - now()) + 1);
    return () => clearTimeout(id);
  });
  return c;
}
/** whole seconds left until `to`, drawn again when they change */
export function useSeconds(v: CupHostView, now: Now, to: number | null): number {
  const c = clockOf(v, now), left = to === null ? 0 : Math.max(0, Math.ceil((to - c) / 1000));
  useSteps(v, now, to === null || !left ? [] : [to - (left - 1) * 1000]);
  return left;
}

export interface Beat { at: number; id: CueId; gain?: number; rate?: number; pan?: number }
/** Sounds on their moment: one that is long over (a reload) stays silent, one still to come is taken back when the plan changes. */
export function useBeats(v: CupHostView, now: Now, beats: readonly Beat[]) {
  const done = useRef(new Set<string>());
  const key = JSON.stringify([v.pausedAt, beats]);
  useEffect(() => {
    if (v.pausedAt !== null) return;
    const timers: number[] = [], stops: ReturnType<typeof sfx.play>[] = [];
    for (const { at, id, ...o } of beats) {
      const k = `${id}@${at}`, wait = at - now();
      if (done.current.has(k) || wait < -250) continue;
      timers.push(window.setTimeout(() => {
        done.current.add(k);
        const stop = sfx.play(id, o);
        if (id === "duel.last") stops.push(stop); // ends with the question
      }, Math.max(0, wait)));
    }
    return () => { timers.forEach(clearTimeout); stops.forEach((f) => f(0.05)); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
}

export const sides = (m: CupMatch) => [m.a, m.b] as const;
export const points = (n: number) => String(n).replace("-", "−");
/** the name of a round by how many still meet in it */
export function roundName(v: CupHostView, r = v.rounds.length - 1): string {
  const n = v.rounds[r]!.matches.length;
  if (!v.cfg.champion) return t("cup.only");
  return n === 1 ? t("cup.final") : n === 2 ? t("cup.semi") : n === 4 ? t("cup.quarter") : t("cup.round", { n: r + 1 });
}
