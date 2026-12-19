import { useEffect, useState } from "react";

export interface HostPrefs {
  textScale: number;
  motion: "high" | "medium" | "low" | "off";
  theme: "light" | "dark";
  sound: boolean;
}
const KEY = "harre.host.prefs";
const DEFAULTS: HostPrefs = { textScale: 1, motion: "high", theme: "light", sound: false };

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
    r.dataset.theme = p.theme;
    r.dataset.motion = matchMedia("(prefers-reduced-motion: reduce)").matches && p.motion === "high" ? "low" : p.motion;
    r.style.setProperty("--scale", String(p.textScale));
  }, [p]);
  return [p, (n) => setP((o) => ({ ...o, ...n }))];
}
