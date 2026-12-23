/** Đường đua on the projector: twelve lanes and the pack after every question. */
import { useMemo, type CSSProperties } from "react";
import type { RaceHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { Live, useWide3D } from "../live/Live";
import { useSettle } from "../settle";
import { trackState, type TrackState } from "./state";
import s from "./race.module.css";

function Track({ r, pack }: { r: TrackState; pack: string[] }) {
  const moved = useSettle(false, true, r.key);
  const at = (from: number, pos: number) => ({ "--x": (moved ? pos : from) / 100 }) as CSSProperties;
  const lanes = r.runners.length + (r.crowd.n ? 1 : 0);
  return (
    <ol className={s.track} data-testid="track" data-many={lanes > 9 || undefined} data-no-clip>
      {r.runners.map((x, i) => (
        <li key={x.id} className={s.lane} data-done={x.done || undefined} data-pos={x.pos} style={{ ...at(x.from, x.pos), "--rc": `var(--c${(i % 6) + 1})` } as CSSProperties}>
          {/* the name is on the side with more room; it is decided by where the runner ends up, so it never jumps */}
          <span className={s.runner} data-flip={x.pos > 55 || undefined}>
            <Avatar id={x.id} bust className={s.dot} /><span className={s.name}><b>{x.place}</b>{x.name}</span>
          </span>
        </li>
      ))}
      {r.crowd.n > 0 && (
        <li className={s.lane} data-pack style={at(r.crowd.from, r.crowd.pos)}>
          <span className={s.runner} data-flip={r.crowd.pos > 55 || undefined}>
            <span className={s.crowd} aria-hidden>{pack.slice(0, 5).map((id) => <Avatar key={id} id={id} bust />)}</span>
            <span className={s.name}>{t("race.pack", { n: r.crowd.n })}</span>
          </span>
        </li>
      )}
    </ol>
  );
}

export function RaceBoard({ v }: { v: RaceHostView }) {
  const [three, onReady] = useWide3D();
  const r = trackState(v);
  const scene = useMemo(() => {
    const on = new Set(r.runners.map((x) => x.id));
    return { ...r, code: (id: string) => v.players.find((p) => p.id === id)?.avatar ?? "", pack: t("race.packShort", { n: r.crowd.n }), others: v.players.filter((p) => !on.has(p.id)) };
  }, [r.key]); // eslint-disable-line react-hooks/exhaustive-deps
  if (three)
    return (
      <>
        <Live kind="race" state={scene} area="[data-pitch]" flat={null} onReady={onReady} />
        <Stage fluid bg={false}>
          <h1 className={s.plate}>{t("race.board")}</h1>
          <div data-pitch className={s.pitch} />
          <ol className={s.read} data-testid="track">
            {r.runners.map((x) => <li key={x.id} data-pos={x.pos}>{x.place}. {x.name}</li>)}
            {r.crowd.n > 0 && <li data-pack>{t("race.pack", { n: r.crowd.n })}</li>}
          </ol>
        </Stage>
      </>
    );
  return (
    <Stage fluid>
      <h1 className={s.title}>{t("race.board")}</h1>
      <Track r={r} pack={scene.others.map((p) => p.id)} />
    </Stage>
  );
}
