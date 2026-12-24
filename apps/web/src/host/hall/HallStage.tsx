/** The hall behind a lobby: the 3D scene or its flat picture, the teacher's two buttons, raised hands and who is at the microphone. */
import { useMemo, useRef, type ReactNode } from "react";
import type { HallHost } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { Icon } from "../../ui/Icon";
import { Live, use3D } from "../live/Live";
import { shortNames } from "../names";
import { useZoom, zoomBy } from "./zoom";
import { hallBus } from "./bus";
import { FlatHall } from "./Flat";
import hs from "../host.module.css";
import s from "./hall.module.css";

export interface Pupil { id: string; name: string; avatar: string; connected: boolean }
const FREE: HallHost = { seated: false, hands: [], speakers: [] };
/** more people than this stay on flat portraits */
const MAX_3D = 60;

export function HallStage({ players, watchers, hall = FREE, cmd, card, count, onPick, empty }: { players: readonly Pupil[]; watchers?: readonly Pupil[]; hall?: HallHost; cmd: (c: object) => void; card: ReactNode; count?: string | null; /** a press on somebody while nobody sits */ onPick?: (id: string) => void; /** said when nobody is in the hall */ empty?: string }) {
  const [three, onReady] = use3D();
  // whoever watches the game waits in the same hall
  const all = useMemo(() => (watchers?.length ? [...players, ...watchers] : players), [players, watchers]);
  const deep = three && all.length <= MAX_3D;
  const state = useMemo(() => ({ players: all, hall }), [all, JSON.stringify(hall)]); // eslint-disable-line react-hooks/exhaustive-deps
  const names = useMemo(() => shortNames(all), [all]);
  const call = (id: string | null) => {
    if (id && !hall.seated) onPick?.(id);
    if (!id || !hall.seated) return;
    cmd(hall.speakers.includes(id) ? { t: "hallBack", playerId: id } : { t: "hallCall", playerId: id });
  };
  const area = useRef<HTMLDivElement>(null);
  useZoom(area, (x, y) => { if (deep) call(hallBus.pick?.(x, y) ?? null); }, all.length > 0);
  const who = (id: string) => all.find((p) => p.id === id)?.name ?? "";
  const talk = hall.speakers.length > 0;
  return (
    <>
      {deep && <Live kind="hall" state={state} area="[data-crowd]" flat={null} onReady={onReady} />}
      {deep && <div className={s.shade} data-talk={talk || undefined} />}
      <Stage fluid bg={false}>
        <div className={hs.lobby}>
          {card}
          <div className={s.floor} data-flat={!deep || undefined} data-talk={talk || undefined} data-seated={hall.seated || !!onPick || undefined}>
            <div ref={area} data-crowd className={s.area}>
              {!deep && <FlatHall state={state} names={names} onPick={call} />}
            </div>
            {all.length === 0 && <p className={s.empty}>{empty ?? t("lobby.hostEmpty")}</p>}
            {all.length > 0 && <div className={s.zoom}>
              <button type="button" aria-label={t("hall.closer")} onClick={() => zoomBy(area.current, 1.5)}>+</button>
              <button type="button" aria-label={t("hall.farther")} onClick={() => zoomBy(area.current, 1 / 1.5)}>−</button>
              <button type="button" aria-label={t("hall.whole")} onClick={() => hallBus.view?.reset()}><Icon n="people" size={24} /></button>
            </div>}
            {talk && <h2 className={s.big} data-n={hall.speakers.length} data-testid="speaker">{hall.speakers.map((id) => <span key={id}>{who(id)}</span>)}</h2>}
          </div>
          <div className={s.row}>
            {count && <p className={hs.count}>{count}</p>}
            <div className={s.hands} data-testid="hands" aria-live="polite">
              {hall.speakers.map((id) => <button key={id} type="button" data-mic onClick={() => call(id)} aria-label={t("hall.backOne", { name: who(id) })}>{names.get(id)}<b>{t("hall.back")}</b></button>)}
              {hall.hands.length > 0 && <span>{t("hall.hands", { n: hall.hands.length })}</span>}
              {hall.hands.map((id) => <button key={id} type="button" onClick={() => call(id)} disabled={hall.speakers.length >= 4} aria-label={t("hall.call", { name: who(id) })}>{names.get(id)}</button>)}
            </div>
            {all.length > 0 && <button type="button" className={s.sit} data-testid="hall-sit" aria-pressed={hall.seated} onClick={() => cmd({ t: "hallSit", on: !hall.seated })}>{t(hall.seated ? "hall.free" : "hall.sit")}</button>}
          </div>
        </div>
      </Stage>
    </>
  );
}
