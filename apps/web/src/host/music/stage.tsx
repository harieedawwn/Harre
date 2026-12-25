/** What the screen is doing, for the music: a film hides its button and both hush it. Tiny, part of the first load. */
import { useEffect } from "react";

export type Hush = "film" | "rare";
let now: Hush | null = null;
const subs = new Set<() => void>();
const set = (x: Hush | null) => { now = x; subs.forEach((f) => f()); };
export const hushed = () => now;
export const onHush = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };
export function Hushed({ by }: { by: Hush }) {
  useEffect(() => { set(by); return () => set(null); }, [by]);
  return null;
}
