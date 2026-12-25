/** The lobby of the race: the class waits in the hall, the drawn fly over into the lanes (the line of the duels); the length stands below. */
import { useEffect, useRef, useState } from "react";
import { LENGTHS, RACE_LANES, type RaceConfig, type RaceHostView, type RaceLength } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { useFlight } from "../cup/Lobby";
import cs from "../cup/cup.module.css";
import { HallStage } from "../hall/HallStage";
import { headCount, JoinCard, Scene } from "../Screens";
import { Switch } from "../shell/Menu";
import { draw } from "./draw";
import s from "./race.module.css";

export function RaceLobby({ v, cmd }: { v: RaceHostView; cmd: (c: object) => void }) {
  useEffect(() => { void import("../../net/math"); }, []);
  const inside = new Set(v.line), waiting = v.players.filter((p) => !inside.has(p.id));
  const most = Math.max(1, Math.min(RACE_LANES, v.players.length)), [want, setWant] = useState(RACE_LANES), n = Math.min(want, most);
  // quick presses: each one must know of those the room has not answered yet
  const asked = useRef<{ ids: string[]; at: number } | null>(null);
  if (asked.current?.ids.join() === v.line.join()) asked.current = null;
  const line = (ids: string[]) => { asked.current = { ids, at: performance.now() }; cmd({ t: "raceLine", ids }); };
  const toggle = (id: string) => { const q = asked.current, l = q && performance.now() - q.at < 2000 ? q.ids : v.line; line(l.includes(id) ? l.filter((x) => x !== id) : l.length < RACE_LANES ? [...l, id] : l); };
  const box = useRef<HTMLDivElement>(null), before = useFlight(box, v.line);
  const name = (id: string) => v.players.find((p) => p.id === id)?.name ?? "";
  const set = (settings: Partial<RaceConfig>) => cmd({ t: "raceSettings", settings });
  return (
    <div className={cs.lobby}>
      <div className={cs.hall}>
        <Scene />
        <HallStage players={waiting} hall={v.hall} cmd={cmd} card={<JoinCard code={v.code} count={v.players.length} />} count={headCount(v.players.length, 0)}
          onPick={(id) => { before(); toggle(id); }} empty={v.players.length ? t("cup.allDrawn") : undefined} />
      </div>
      <aside ref={box} className={cs.side} data-testid="race-side">
        <header><h2>{t("race.runners")}</h2><b data-testid="race-count">{v.line.length}</b>{v.line.length > 0 && <button type="button" onClick={() => line([])}>{t("cup.clear")}</button>}</header>
        <ol className={`${cs.line} ${s.lanes}`} data-testid="race-line">
          {v.line.length ? v.line.map((id, i) => (
            <li key={id}><button type="button" data-line={id} onClick={() => { before(); toggle(id); }} aria-label={t("cup.remove", { name: name(id) })}><Avatar id={id} bust className={cs.lineFace} /><b>{i + 1}</b><span>{name(id)}</span></button></li>
          )) : <li className={cs.none}>{t("cup.lineEmpty")}</li>}
        </ol>
        <div className={cs.draw}>
          <button type="button" aria-label="−" disabled={n <= 1} onClick={() => setWant(n - 1)}>−</button>
          <output aria-label={t("cup.drawN")}>{n}</output>
          <button type="button" aria-label="+" disabled={n >= most} onClick={() => setWant(n + 1)}>+</button>
          {/* fills up to the number; once it is reached, draws everybody anew */}
          <button type="button" className={cs.go} data-testid="race-draw" disabled={!v.players.length} onClick={() => { before(); line(draw(v, n, v.line.length < n ? v.line : [])); }}>{t("cup.draw")}</button>
        </div>
        <fieldset className={s.length}>
          <legend>{t("race.length")}</legend>
          {(Object.keys(LENGTHS) as RaceLength[]).map((x) => <label key={x}><input type="radio" name="race-length" checked={v.cfg.length === x} onChange={() => set({ length: x })} /><span>{t(`race.${x}`, { n: LENGTHS[x].right })}</span></label>)}
        </fieldset>
        <div className={cs.set}><Switch label={t("race.shuffle")} on={v.cfg.shuffle} onChange={(shuffle) => set({ shuffle })} /></div>
      </aside>
    </div>
  );
}
