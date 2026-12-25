/** Music settings of this computer. */
import type { AnyHostView } from "@harre/core";
import { modeOf, viewMode } from "../modes";

export const WHEN = ["lobby", "tug", "board", "tools"] as const;
export type When = (typeof WHEN)[number];
export interface MusicPrefs {
  /** the host's own songs */
  volume: number;
  loop: boolean;
  /** stopped by hand, or the list came to its end */
  paused: boolean;
  when: Record<When, boolean>;
  /** song it is at */
  song: string;
  /** music of the questions */
  q: boolean;
  qVolume: number;
}
const KEY = "harre.music";
const DEFAULTS: MusicPrefs = { volume: 0.6, loop: true, paused: false, when: { lobby: true, tug: false, board: false, tools: false }, song: "", q: true, qVolume: 0.6 };
function read(): MusicPrefs {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<MusicPrefs>;
    return { ...DEFAULTS, ...v, when: { ...DEFAULTS.when, ...v.when } };
  } catch {
    return DEFAULTS;
  }
}
let cur = read();
const subs = new Set<() => void>();
export const musicPrefs = () => cur;
export function setMusic(p: Partial<MusicPrefs>): void {
  cur = { ...cur, ...p };
  try { localStorage.setItem(KEY, JSON.stringify(cur)); } catch { /* storage blocked: lasts until reload */ }
  subs.forEach((f) => f());
}
export const onMusic = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };

/** Which of the host's four moments is it? null = no song of theirs now. */
export function whenOf(v: AnyHostView): When | null {
  const mode = viewMode(v), phase = v.phase as string;
  if (phase === "lobby") return "lobby";
  if (modeOf(mode)?.group === "tool") return "tools";
  if (phase === "podium" || phase === "awards" || phase === "ended" || (phase === "board" && mode !== "cup")) return "board";
  return mode === "tug" && (phase === "intro" || phase === "open") ? "tug" : null;
}
