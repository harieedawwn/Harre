import { useSyncExternalStore } from "react";

/** Sound setting of this device, one per screen kind: projector on at a modest level, phone muted. Remembered. */
export interface SoundPrefs { on: boolean; volume: number }
type Kind = "host" | "play";
export const kind: Kind = /^\/host/.test(location.pathname) ? "host" : "play";
const KEY = `harre.sound.${kind}`;
const DEFAULTS: SoundPrefs = kind === "host" ? { on: true, volume: 0.6 } : { on: false, volume: 0.8 };

function read(): SoundPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<SoundPrefs>;
    return { on: typeof v.on === "boolean" ? v.on : DEFAULTS.on, volume: typeof v.volume === "number" ? Math.min(1, Math.max(0, v.volume)) : DEFAULTS.volume };
  } catch {
    return DEFAULTS;
  }
}
let cur = read();
const subs = new Set<() => void>();
export const soundPrefs = () => cur;
export function setSound(p: Partial<SoundPrefs>): void {
  cur = { ...cur, ...p };
  try {
    localStorage.setItem(KEY, JSON.stringify(cur));
  } catch {
    /* private mode: lasts until reload */
  }
  subs.forEach((f) => f());
}
export const onSound = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};
export const useSound = (): [SoundPrefs, typeof setSound] => [useSyncExternalStore(onSound, soundPrefs), setSound];
