/** Team battle on the projector: team lobby, team board, team podium. Lazy-loaded for team rooms only. */
import { useState, useEffect, useMemo, useRef, type CSSProperties } from "react";
import { TeamGrid } from "./TeamGrid";
import { teamColorVar, TUG_MINUTES, type TeamHostView, type TeamRow, type TugHostView } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { Live, use3D } from "../live/Live";
import { kOf, level, loadGsap, playBoard, playMoment } from "../motion";
import { JoinCard, MomentLine, momentOf, Podiums, Scene } from "../Screens";
import { sideName } from "../tug/state";
import hs from "../host.module.css";
import s from "./team.module.css";

const tcStyle = (i: number) => ({ ["--tc" as string]: teamColorVar(i) });
export const teamName = (i: number) => t("team.name", { n: i + 1 });

export function TeamLobby({ v, cmd }: { v: TeamHostView | TugHostView; cmd: (c: object) => void }) {
  const grid = useRef<HTMLDivElement>(null);
  const names = v.teams.map((x) => x.members.map((m) => m.name).join("|")).join("#");
  // 42+ names: shrink every list until it fits its column
  useRefit(grid, () => {
    const els = [...(grid.current?.querySelectorAll<HTMLElement>("[data-list]") ?? [])];
    const m = Math.min(...els.map((el) => fitText(el, el.clientHeight, 28, 12)));
    els.forEach((el) => (el.style.fontSize = `${m}px`)); // same size in every team
  }, [names, v.cfg.count]);
  const set = (settings: object) => cmd({ t: "teamSettings", settings });
  return (
    <>
    <Scene />
    <Stage fluid bg={false}>
      <div className={hs.lobby}>
        <JoinCard code={v.code} count={v.teams.reduce((n, x) => n + x.members.length, 0)} watching={v.watchers.length} side={
          <div className={s.cfg}>
            {v.mode === "team" && <label><span>{t("team.count")}</span>
              <select value={v.cfg.count} onChange={(e) => set({ count: Number(e.target.value) })}>{[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}</select>
            </label>}
            {v.mode === "tug" && <label><span>{t("tug.length")}</span>
              <select value={v.minutes} onChange={(e) => cmd({ t: "tugSettings", minutes: Number(e.target.value) })}>{TUG_MINUTES.map((n) => <option key={n} value={n}>{t("tug.minutes", { n })}</option>)}</select>
            </label>}
            <select aria-label={t("team.devicePerson")} value={v.cfg.device} onChange={(e) => set({ device: e.target.value })}>
              <option value="person">{t("team.devicePerson")}</option>
              <option value="team">{t("team.deviceTeam")}</option>
            </select>
            {v.cfg.device === "team" ? (
              <label className={s.chk}><input type="checkbox" checked={v.cfg.allowSecond} onChange={(e) => set({ allowSecond: e.target.checked })} /><span>{t("team.allowSecond")}</span></label>
            ) : <>
              <div className={s.pair}>
                <button type="button" onClick={() => cmd({ t: "teamEven" })}>{t("team.even")}</button>
                <button type="button" onClick={() => cmd({ t: "reshuffle" })}>{t("team.reshuffle")}</button>
              </div>
              <label className={s.chk}><input type="checkbox" checked={v.cfg.self} onChange={(e) => set({ self: e.target.checked })} /><span>{t("team.self")}</span></label>
            </>}
          </div>
        } />
        <TeamGrid gridRef={grid} teams={v.teams} name={v.mode === "tug" ? sideName : teamName}
          onSize={v.cfg.device === "person" ? (team, by) => cmd({ t: "teamSize", team, by }) : undefined}
          onMove={v.cfg.device === "person" ? (playerId, team) => cmd({ t: "teamMove", playerId, team }) : undefined} />
      </div>
    </Stage>
    </>
  );
}

const sorted = (v: TeamHostView): TeamRow[] => [...v.teams].sort((a, b) => a.rank - b.rank || a.index - b.index);
const memberLine = (x: TeamRow) => x.members.map((m) => m.name).join(", ");

export function TeamBoard({ v }: { v: TeamHostView }) {
  const ref = useRef<HTMLDivElement>(null);
  const rows = sorted(v);
  const lead = Math.max(1, ...rows.map((x) => x.score));
  const m = momentOf(v);
  useEffect(() => {
    const lv = level(), el = ref.current;
    if (lv === "low" || lv === "off" || !el) return;
    let dead = false;
    const list = el.querySelector<HTMLElement>("ol"), line = el.querySelector<HTMLElement>("[data-moment]");
    if (list) list.style.visibility = "hidden";
    void loadGsap().then((g) => {
      if (dead) return;
      const wait = line ? playMoment(g, line, el, kOf(lv)) : 0;
      if (!list) return;
      list.style.visibility = "";
      const before = rows.map((r, i) => ({ i, v: r.score - r.delta })).sort((a, b) => b.v - a.v || a.i - b.i);
      playBoard(g, list, rows.map((_, i) => before.findIndex((b) => b.i === i)), rows.map((r) => r.delta), kOf(lv), wait);
    });
    return () => { dead = true; if (list) list.style.visibility = ""; };
  }, [v.qi]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <Stage fluid soft>
      <div ref={ref} className={hs.boardWrap}>
        <h1 className={hs.h2}>{t("board.title")}</h1>
        {m && <MomentLine m={m} id={v.players.find((p) => p.name === m.name)?.id ?? m.id} />}
        {v.board?.hidden ? (
          <p className={hs.hiddenNote}>{t("board.hidden")}</p>
        ) : (
          <ol className={s.board} data-no-clip>
            {rows.map((x) => (
              <li key={x.index} className={s.row} data-row style={{ ...tcStyle(x.index), viewTransitionName: `team-${x.index}` }} data-team={x.index} data-rank={x.rank}>
                <i className={s.len} data-len style={{ "--p": x.score / lead } as CSSProperties} />
                <span className={s.rk}>{x.rank}</span>
                <span className={s.faces}>{x.members.slice(0, 3).map((m) => <Avatar key={m.id} id={m.id} bust />)}</span>
                <span className={s.nm}><b>{teamName(x.index)}</b><small>{memberLine(x)}</small></span>
                {x.delta > 0 && <span className={s.dl} data-gain>{t("you.points", { points: x.delta })}</span>}
                <span className={s.sc} data-score={x.score}>{x.score}</span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </Stage>
  );
}

/** Podium of teams: up to three members cheer on the step, all names small on the plate. */
export function TeamPodium({ v, settled }: { v: TeamHostView; settled?: boolean }) {
  const [three, onReady] = use3D();
  const [here, setHere] = useState(false);
  const figs = useMemo(() => ({ settled, figs: v.teams.filter((x) => x.rank <= 3).flatMap((x) => x.members.slice(0, 3).map((m) => ({ id: m.id, code: m.avatar, place: x.rank as 1 | 2 | 3 }))) }), [v.teams, settled]); // eslint-disable-line react-hooks/exhaustive-deps
  const places = [2, 1, 3].map((n) => ({
    n,
    rows: sorted(v).filter((x) => x.rank === n).map((x) => ({
      key: x.index,
      top: <span className={s.trio}>{x.members.slice(0, 3).map((m) => (three ? <span key={m.id} data-fig={m.id} className={s.tfig3d} /> : <Avatar key={m.id} id={m.id} small className={s.tfig} />))}</span>,
      node: (
        <div className={hs.plate} style={tcStyle(x.index)}>
          <div className={hs.pname}><i className={s.dot} />{teamName(x.index)}</div>
          <div className={hs.pscore}>{x.score}</div>
          <div className={s.members}>{memberLine(x)}</div>
        </div>
      ),
    })),
  }));
  return (
    <>
      <Scene />
      {three && <Live kind="podium" state={figs} flat={null} onReady={(ok) => { onReady(ok); setHere(true); }} />}
      <Stage fluid bg={false}><h1 className={hs.sceneTitle}>{t("podium.title")}</h1><Podiums places={places} settled={settled} go={!three || here} /></Stage>
    </>
  );
}
