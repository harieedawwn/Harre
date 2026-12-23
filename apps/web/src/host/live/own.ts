/** Sounds a 3D scene plays itself, on the frame of the contact. While it runs, the cue list of the view leaves them out. */
import type { CueId } from "../../sound";

const owned = new Map<object, readonly string[]>();
/** called when a scene takes over: the screen can change a moment after the view (view transitions), with cues already waiting */
export const takeover = new Set<() => void>();
export function own(prefixes: readonly string[]): () => void {
  const key = {};
  owned.set(key, prefixes);
  takeover.forEach((f) => f());
  return () => void owned.delete(key);
}
export const isOwned = (id: CueId) => [...owned.values()].some((p) => p.some((x) => id.startsWith(x)));
