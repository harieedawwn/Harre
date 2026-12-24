/**
 * Which room this page runs, and which one this browser left open (docs/spec/protocol.md "Leaving").
 * - the page itself: `live`, so a trip to the editor and back finds it
 * - the tab: sessionStorage, read only after a reload. Opening the site anew shows home
 * - the browser: localStorage, for the line on home ("Phòng … đang mở")
 */
export interface Room { code: string; hostKey: string; /** what it is playing, for "play again" and "another mode" */ quizId?: string }
const LAST = "harre.host.room", HERE = "harre.host.here", ENDS = "harre.host.ends";

const get = <T,>(st: "localStorage" | "sessionStorage", k: string): T | null => { try { return JSON.parse(window[st].getItem(k) ?? "null") as T | null; } catch { return null; } };
const put = (st: "localStorage" | "sessionStorage", k: string, v: unknown) => { try { if (v) window[st].setItem(k, JSON.stringify(v)); else window[st].removeItem(k); } catch { /* storage blocked */ } };

let live: Room | null = null;
const reloaded = (performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined)?.type === "reload";
if (reloaded) live = get<Room>("sessionStorage", HERE);

export const current = () => live;
/** this page runs `r` from now on (also right before going to /host) */
export function enter(r: Room) {
  live = r;
  put("sessionStorage", HERE, r);
  put("localStorage", LAST, r);
}
/** the room is over or was never there */
export function forget(code: string) {
  if (live?.code === code) { live = null; put("sessionStorage", HERE, null); }
  if (get<Room>("localStorage", LAST)?.code === code) put("localStorage", LAST, null);
}

/** The room this browser left open, if it is still alive. A dead one is forgotten without a word. */
export async function leftOpen(): Promise<Room | null> {
  const r = get<Room>("localStorage", LAST);
  if (!r?.code || !r.hostKey) return null;
  const res = await fetch(`/api/rooms/${r.code}`).catch(() => null);
  if (res?.status === 404) forget(r.code);
  return res?.ok ? r : null;
}

/** Closes the room for the whole class. By HTTP, so it works without a socket; without a network it is sent when there is one. */
export function end(r: Room) {
  forget(r.code);
  put("localStorage", ENDS, [...ends().filter((x) => x.code !== r.code), { code: r.code, hostKey: r.hostKey }]);
  void sendEnds();
}
const ends = () => get<Room[]>("localStorage", ENDS) ?? [];
async function sendEnds() {
  for (const r of ends()) {
    const res = await fetch(`/api/rooms/${r.code}/end`, { method: "POST", keepalive: true, headers: { "content-type": "application/json" }, body: JSON.stringify({ hostKey: r.hostKey }) }).catch(() => null);
    if (!res?.ok && res?.status !== 404) continue;
    const left = ends().filter((x) => x.code !== r.code);
    put("localStorage", ENDS, left.length ? left : null);
  }
}
addEventListener("online", () => void sendEnds());
void sendEnds();
