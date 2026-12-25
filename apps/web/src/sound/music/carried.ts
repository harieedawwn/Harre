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
