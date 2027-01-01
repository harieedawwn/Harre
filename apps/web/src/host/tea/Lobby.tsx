/** The lobby of the tea tournament: the class waits in the hall, the teams of three stand on the right. Drawn by chance or picked by hand. */
import { useEffect, useState } from "react";
import { TEA_TEAM, TEA_TEAMS_MAX, type TeaHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { HallStage } from "../hall/HallStage";
import { headCount, JoinCard, Scene } from "../Screens";
import { Switch } from "../shell/Menu";
import c from "../cup/cup.module.css";
import s from "./tea.module.css";

export function TeaLobby({ v, cmd }: { v: TeaHostView; cmd: (c: object) => void }) {
  useEffect(() => { void import("../../net/math"); }, []);
  const teams = v.teams.map((x) => x.ids), inside = new Set(teams.flat()), here = v.players.filter((p) => p.connected);
  const most = Math.min(TEA_TEAMS_MAX, here.length);
  const [want, setWant] = useState<number | null>(null);
  const n = Math.max(2, Math.min(want ?? Math.floor(here.length / TEA_TEAM), most));
  const tell = (x: string[][]) => cmd({ t: "teaTeams", teams: x.filter((ids) => ids.length) });
  const draw = () => {
    const pool = here.map((p) => p.id);
    for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    tell(Array.from({ length: n }, (_, i) => pool.slice(0, n * TEA_TEAM).filter((_, k) => k % n === i)));
  };
  /** into the first team with a free place, else a new one; who is in one goes out */
  const toggle = (id: string) => {
    if (inside.has(id)) return tell(teams.map((x) => x.filter((y) => y !== id)));
    const i = teams.findIndex((x) => x.length < TEA_TEAM);
    if (i >= 0) tell(teams.map((x, k) => (k === i ? [...x, id] : x)));
    else if (teams.length < TEA_TEAMS_MAX) tell([...teams, [id]]);
  };
  const name = (id: string) => v.players.find((p) => p.id === id)?.name ?? "";
  return (
    <div className={c.lobby}>
      <div className={c.hall}>
        <Scene />
        <HallStage players={v.players.filter((p) => !inside.has(p.id))} hall={v.hall} cmd={cmd} card={<JoinCard code={v.code} count={v.players.length} />} count={headCount(v.players.length, 0)} onPick={toggle} empty={v.players.length ? t("tea.allIn") : undefined} />
      </div>
      <aside className={c.side} data-testid="tea-side">
        <header><h2>{t("tea.teams")}</h2><b data-testid="tea-count">{teams.length}</b>{teams.length > 0 && <button type="button" onClick={() => tell([])}>{t("tea.clear")}</button>}</header>
        <ol className={s.list} data-testid="tea-teams">
          {teams.length ? teams.map((ids, i) => (
            <li key={i}><b>{i + 1}</b>{Array.from({ length: TEA_TEAM }, (_, k) => ids[k] ? <button key={k} type="button" data-line={ids[k]} aria-label={t("tea.remove", { name: name(ids[k]) })} onClick={() => toggle(ids[k]!)}><Avatar id={ids[k]} bust className={s.face} /><span>{name(ids[k])}</span></button> : <i key={k} />)}</li>
          )) : <li className={s.none}>{t("tea.empty")}</li>}
        </ol>
        <div className={c.draw}>
          <button type="button" aria-label="−" disabled={n <= 2} onClick={() => setWant(n - 1)}>−</button>
          <output aria-label={t("tea.count")}>{n}</output>
          <button type="button" aria-label="+" disabled={n + 1 > most} onClick={() => setWant(n + 1)}>+</button>
          <button type="button" className={c.go} data-testid="tea-draw" disabled={here.length < 2} onClick={draw}>{t("tea.draw")}</button>
        </div>
        <div className={c.set}>
          <Switch label={t("tea.names")} on={v.cfg.names} onChange={(names) => cmd({ t: "teaSettings", settings: { names } })} />
          <Switch label={t("tea.pov.set")} on={v.cfg.pov !== false} onChange={(pov) => cmd({ t: "teaSettings", settings: { pov } })} />
          <Switch label={t("tea.bags")} on={v.cfg.clear} onChange={(clear) => cmd({ t: "teaSettings", settings: { clear } })} />
        </div>
      </aside>
    </div>
  );
}
