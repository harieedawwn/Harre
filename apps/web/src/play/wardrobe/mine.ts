/** the avatar dressed on this phone, worn again in the next room */
const KEY = "harre.avatar";
export function myAvatar(): string | undefined {
  try { const c = localStorage.getItem(KEY); return c && /^[0-9a-z]{8}$/.test(c) ? c : undefined; } catch { return undefined; }
}
export function keepAvatar(code: string): void {
  try { localStorage.setItem(KEY, code); } catch { /* blocked */ }
}
