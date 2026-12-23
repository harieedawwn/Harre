import { useLayoutEffect } from "react";
import type { BoostX, Theme } from "@harre/core";

/** The room's or the chosen quiz's colour and ground for the whole window; null = the app's charcoal. */
export function useTheme(theme: Theme | null | undefined) {
  const color = theme?.color, ground = theme?.ground;
  useLayoutEffect(() => {
    const d = document.documentElement.dataset;
    if (color) d.color = color; else delete d.color;
    if (ground) d.ground = ground; else delete d.ground;
  }, [color, ground]);
}

/** worth more than usual: the small card that stays in the header while answering */
const TIMES: Partial<Record<string, BoostX>> = { double: 2, triple: 3, quadruple: 4 };
export const timesOf = (q: { type: string; points: string }) => (q.type === "info" ? undefined : TIMES[q.points]);
