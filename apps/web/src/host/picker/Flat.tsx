/** Hide-and-seek without 3D: the same places as pictures in a grid, the seeker's stop outlined. Plain on purpose. */
import { useEffect, useState, type CSSProperties } from "react";
import type { PickerHostView } from "@harre/core";
import { t } from "../../text/t";
import s from "./picker.module.css";

export function Flat({ v, now, pick }: { v: PickerHostView; now: () => number; pick: ((slot: number) => void) | null }) {
  const [, beat] = useState(0);
  useEffect(() => {
    if (v.phase !== "seeking") return;
    const id = setInterval(() => beat((n) => n + 1), 120);
    return () => clearInterval(id);
  }, [v.phase]);
  const pics = `/3d/map/${v.settings.map}-spots.webp`;
  useEffect(() => { new Image().src = pics; }, [pics]); // there before the round begins
  if (v.phase === "lobby")
    return (
      <div className={s.flat} tabIndex={0} data-lobby data-pile={v.bag.length > 0 || undefined}>
        <ul className={s.chips}>{v.players.map((p) => <li key={p.id} data-offline={!p.connected}>{p.name}</li>)}</ul>
      </div>
    );
  if (v.manual)
    return (
      <div className={s.flat}>
        <div className={s.flatEyes}>
          {Array.from({ length: v.manual.count }, (_, i) => (
            <button key={i} disabled={!pick || v.manual!.gone.includes(i)} data-cur={v.phase === "seeking" && v.manual!.cur === i ? "" : undefined} data-gone={v.manual!.gone.includes(i) ? "" : undefined} aria-label={t("picker.eyes", { n: i + 1 })} style={{ "--n": i } as CSSProperties} onClick={() => pick?.(i)}>
              <i /><i />
            </button>
          ))}
        </div>
      </div>
    );
  const ms = now() - v.seekAt;
  const at = v.path ? v.path.filter((p) => p.at <= ms || v.phase !== "seeking").at(-1) : undefined;
  const here = at && (v.phase !== "seeking" || ms < at.at + at.hold) && at.kind !== "listen" ? at.spot : -1;
  const seen = new Set(v.path?.filter((p) => p.at + p.hold <= ms && p.kind !== "listen" && p.kind !== "catch").map((p) => p.spot));
  return (
    <div className={s.flat}>
      <div className={s.flatGrid} data-n={v.spots}>
        {Array.from({ length: v.spots }, (_, i) => (
          <div key={i} className={s.flatSpot} data-here={here === i || undefined} data-seen={(v.phase === "seeking" && seen.has(i)) || undefined}
            style={{ ["--cc" as string]: `var(--c${(i % 4) + 1})`, backgroundImage: `url(${pics})`, backgroundPosition: `${((i % 4) / 3) * 100}% ${(Math.floor(i / 4) / 2) * 100}%` }}>
            <b className={s.num} data-on={(i % 4) + 1}>{i + 1}</b>
          </div>
        ))}
      </div>
    </div>
  );
}
