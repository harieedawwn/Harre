/** Đường đua on the projector: twelve lanes and the pack after every question. */
import type { CSSProperties } from "react";
import type { RaceHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import hs from "../host.module.css";
import { useSettle } from "../settle";
import { trackState, type TrackState } from "./state";
import s from "./race.module.css";

function Track({ r }: { r: TrackState }) {
  const moved = useSettle(false, true, r.key);
  const at = (from: number, pos: number) => ({ "--x": (moved ? pos : from) / 100 }) as CSSProperties;
  const lanes = r.runners.length + (r.crowd.n ? 1 : 0);
  return (
    <ol className={s.track} data-testid="track" data-many={lanes > 9 || undefined} data-no-clip>
      {r.runners.map((x, i) => (
        <li key={x.id} className={s.lane} data-done={x.done || undefined} data-pos={x.pos} style={{ ...at(x.from, x.pos), "--rc": `var(--c${(i % 6) + 1})` } as CSSProperties}>
          {/* the name is on the side with more room; it is decided by where the runner ends up, so it never jumps */}
          <span className={s.runner} data-flip={x.pos > 55 || undefined}>
            <b className={s.dot} data-i={i % 6}>{x.place}</b><span className={s.name}>{x.name}</span>
          </span>
          {x.done && <span className={s.done}>{t("race.finish")}</span>}
        </li>
      ))}
      {r.crowd.n > 0 && (
        <li className={s.lane} data-pack style={at(r.crowd.from, r.crowd.pos)}>
          <span className={s.runner} data-flip={r.crowd.pos > 55 || undefined}>
            <span className={s.crowd} aria-hidden>{Array.from({ length: Math.min(5, r.crowd.n) }, (_, i) => <i key={i} />)}</span>
            <span className={s.name}>{t("race.pack", { n: r.crowd.n })}</span>
          </span>
        </li>
      )}
    </ol>
  );
}

export function RaceBoard({ v }: { v: RaceHostView }) {
  return (
    <Stage fluid>
      <div className={hs.top}><span className={hs.title}>{v.title}</span></div>
      <h1 className={s.title}>{t("race.board")}</h1>
      <Track r={trackState(v)} />
    </Stage>
  );
}
