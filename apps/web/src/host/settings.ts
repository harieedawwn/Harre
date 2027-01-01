import { useEffect, useState } from "react";
import type { SlowMode } from "./motion";

export interface HostPrefs {
  textScale: number;
  motion: "high" | "medium" | "low" | "off";
  /** "light" puts questions and boards on a near-white sheet, for weak projectors */
  look: "light" | "dark";
  /** a weak machine: found out by itself, or said here */
  slow: SlowMode;
  /** "Vẫn bật hiệu ứng": the films play although the computer has animation effects switched off */
  force: boolean;
}
const KEY = "harre.host.prefs";
const DEFAULTS: HostPrefs = { textScale: 1, motion: "high", look: "dark", slow: "auto", force: false };
/** Windows: animation effects switched off */
export const reducedMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export function usePrefs(): [HostPrefs, (p: Partial<HostPrefs>) => void] {
  const [p, setP] = useState<HostPrefs>(() => {
    try {
      return { ...DEFAULTS, ...(JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<HostPrefs>) };
    } catch {
      return DEFAULTS;
    }
  });
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(p));
    } catch {
      /* ignore */
    }
    const r = document.documentElement;
    r.dataset.theme = p.look;
    r.dataset.motion = reducedMotion() && !p.force && p.motion === "high" ? "low" : p.motion;
    r.toggleAttribute("data-force", p.force);
    r.dataset.slow = p.slow;
    r.style.setProperty("--scale", String(p.textScale));
  }, [p]);
  return [p, (n) => setP((o) => ({ ...o, ...n }))];
}
