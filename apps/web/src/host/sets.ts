/** The game settings of the last time, per mode, in this browser: "play again" and a new room start with them. The duels keep their own (cup/Lobby.tsx). */
const KEY = "harre.sets";
type Sets = Record<string, unknown>;
const all = (): Record<string, Sets> => { try { return (JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {}) as Record<string, Sets>; } catch { return {}; } };

export function setsOf(mode: string): Sets | undefined {
  const x = all()[mode];
  return x && Object.keys(x).length ? x : undefined;
}
/** looks at what the host sends to the room */
export function keepSets(mode: string, c: { t?: string; settings?: Sets; minutes?: number; shuffle?: boolean }) {
  const x = c.t === "settings" || c.t === "teamSettings" || c.t === "raceSettings" || c.t === "teaSettings" ? c.settings : c.t === "tugSettings" ? { ...(c.minutes !== undefined && { minutes: c.minutes }), ...(c.shuffle !== undefined && { shuffle: c.shuffle }) } : null;
  if (!x) return;
  const now = all();
  try { localStorage.setItem(KEY, JSON.stringify({ ...now, [mode]: { ...now[mode], ...x } })); } catch { /* storage blocked */ }
}
