/** What the screen knows about the sound of "Đoán nhạc". The player (music/song.ts) writes, bar and buttons read. */
import { useSyncExternalStore } from "react";
import type { TextKey } from "../../text/t";

/** bars in the picture of a cut */
export const BARS = 120;
const peaks = new Map<string, Float32Array>(), subs = new Set<() => void>();
const tell = () => subs.forEach((f) => f());
export const onHeard = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
export const setPeaks = (path: string, p: () => Float32Array) => { if (peaks.has(path)) return; peaks.set(path, p()); tell(); };
export const usePeaks = (path: string | null | undefined) => useSyncExternalStore(onHeard, () => (path ? (peaks.get(path) ?? null) : null));

/** why a song cannot be heard, null = it can */
let why: TextKey | null = null;
export const setWhy = (x: TextKey | null) => { if (x !== why) { why = x; tell(); } };
export const useWhy = () => useSyncExternalStore(onHeard, () => why);

/** "Nghe lại" at the answer: wanted, and since when it sounds (performance.now()) */
export interface Replay { on: boolean; at: number | null }
let replay: Replay = { on: false, at: null };
export const replaying = () => replay;
export const setReplay = (on: boolean, at: number | null = null) => { if (on !== replay.on || at !== replay.at) { replay = { on, at }; tell(); } };
export const useReplay = () => useSyncExternalStore(onHeard, replaying);
