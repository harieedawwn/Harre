/** Everything of the ×2 ×3 ×4 moment that lies over the screen, for the projector and for players. One layer for the whole question, so the light never blinks. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { BoostX } from "@harre/core";
import { Aura, startAt } from "./BoostParts";
import { timesOf } from "./theme";

interface V { phase: string; qi: number; boost: { x: BoostX; at: number } | null; question: { type: string; points: string } | null }
const LIVE = new Set(["boost", "intro", "open", "closed", "reveal", "explain"]);
const FADE_MS = 500;

/** `card` draws the moment itself; `at` = seconds since it began */
export function BoostLayer({ view, now, card }: { view: V; now: () => number; card: (x: BoostX, at: number) => ReactNode }) {
  const [lit, setLit] = useState<{ x: BoostX; qi: number; at: number | null; off: boolean } | null>(null);
  const { boost, qi } = view;
  // a player's view has no question while the answer is explained: the light of the same question simply stays
  const x = !LIVE.has(view.phase) ? undefined : (boost?.x ?? (view.question ? timesOf(view.question) : lit?.qi === qi ? lit.x : undefined));
  useEffect(() => {
    if (x) return setLit((o) => (o && o.qi === qi && !o.off ? o : { x, qi, at: boost ? secs(boost.at) : null, off: false }));
    setLit((o) => o && { ...o, off: true });
    const id = setTimeout(() => setLit(null), FADE_MS);
    return () => clearTimeout(id);
  }, [x, qi]); // eslint-disable-line react-hooks/exhaustive-deps
  const secs = (at: number) => Math.max(0, (now() - at) / 1000);
  const start = useRef({ key: 0, at: 0 }); // fixed when the step begins: the card runs on its own clock from there
  if (boost && start.current.key !== boost.at) start.current = { key: boost.at, at: secs(boost.at) };
  return (
    <div style={{ position: "absolute", inset: 0, zIndex: 3, containerType: "size", pointerEvents: "none", overflow: "hidden" }}>
      {boost && <div key={boost.at} data-testid="boost" data-x={boost.x} style={{ position: "absolute", inset: 0, containerType: "size" }}>{card(boost.x, start.current.at)}</div>}
      {lit && <div key={`a${lit.qi}`} data-testid="aura" style={lit.at === null ? undefined : startAt(lit.at)}><Aura x={lit.x} off={lit.off} /></div>}
    </div>
  );
}
