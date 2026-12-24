import { useEffect, useState } from "react";
import type { SlowMode } from "./motion";

export interface HostPrefs {
  textScale: number;
  motion: "high" | "medium" | "low" | "off";
  /** "light" puts questions and boards on a near-white sheet, for weak projectors */
  look: "light" | "dark";
  /** a weak machine: found out by itself, or said here */
  slow: SlowMode;
}
const KEY = "harre.host.prefs";
const DEFAULTS: HostPrefs = { textScale: 1, motion: "high", look: "dark", slow: "auto" };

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
    r.dataset.motion = matchMedia("(prefers-reduced-motion: reduce)").matches && p.motion === "high" ? "low" : p.motion;
    r.dataset.slow = p.slow;
    r.style.setProperty("--scale", String(p.textScale));
  }, [p]);
  return [p, (n) => setP((o) => ({ ...o, ...n }))];
}
