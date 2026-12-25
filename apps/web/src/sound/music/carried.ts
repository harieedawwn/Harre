/** Is music counting down the open question right now? Then `q.last` stays silent. Tiny on purpose: the first load needs only this. */
let on = false;
const subs = new Set<() => void>();
export const carried = () => on;
export function setCarried(x: boolean): void {
  if (x === on) return;
  on = x;
  subs.forEach((f) => f());
}
export const onCarried = (f: () => void) => { subs.add(f); return () => void subs.delete(f); };

/** performance.now() at which the gong of the track is heard; null = no music. The gong is the sound of "time is up" */
let gong: number | null = null;
export const setGong = (at: number | null) => { gong = at; };
export const gongRang = () => gong !== null && performance.now() > gong - 100;
