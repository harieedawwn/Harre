/** The stations borrow the phone's five sounds (docs/spec/sound.md): hands tap, a handle locks, things that fly rustle. */
import { soundPrefs } from "../../sound/prefs";
import type { Desk, Fx } from "./desk";

type Id = "ph.tap" | "ph.lock" | "ph.wear" | "ph.good" | "ph.ok";
const OF: Partial<Record<Fx, readonly [Id, number]>> = { touch: ["ph.tap", 0.5], plug: ["ph.lock", 0.8], drop: ["ph.tap", 1], lid: ["ph.lock", 0.7], ask: ["ph.lock", 1], pack: ["ph.wear", 0.8], slide: ["ph.wear", 1], ready: ["ph.ok", 0.6], right: ["ph.good", 1], wrong: ["ph.ok", 1], bin: ["ph.wear", 0.6], no: ["ph.ok", 0.8], sold: ["ph.good", 0.8] };
export function sounds(desk: Desk): () => void {
  if (!soundPrefs().on) return () => undefined;
  let off: (() => void) | null = null, dead = false;
  void import("../../sound/engine").then(async ({ sfx }) => { await sfx.load("phone"); if (!dead) off = desk.onFx((f) => { const x = OF[f]; if (x) sfx.play(x[0], { gain: x[1] }); }); }).catch(() => undefined);
  return () => { dead = true; off?.(); };
}
