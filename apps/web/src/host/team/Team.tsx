/** Team battle on the projector: team lobby, team board, team podium. Lazy-loaded for team rooms only. */
import { useEffect, useRef } from "react";
import { teamColorVar, type TeamHostView, type TeamRow, type TugHostView } from "@harre/core";
import { t } from "../../text/t";
import { Stage } from "../../ui/base";
import { fitText, useRefit } from "../fit";
import { kOf, level, loadGsap } from "../motion";
import { Options } from "../Options";
import { Qr } from "../Qr";
import { sideName } from "../tug/state";
import hs from "../host.module.css";
import s from "./team.module.css";

const tcStyle = (i: number) => ({ ["--tc" as string]: teamColorVar(i) });
export const teamName = (i: number) => t("team.name", { n: i + 1 });

export function TeamLobby({ v, cmd }: { v: TeamHostView | TugHostView; cmd: (c: object) => void }) {
  const joinUrl = `${location.origin}/#${v.code}`;
  const grid = useRef<HTMLDivElement>(null);
  const names = v.teams.map((x) => x.members.map((m) => m.name).join("|")).join("#");
  // 42+ names: shrink every list until it fits its column
  useRefit(grid, () => {
    grid.current?.querySelectorAll<HTMLElement>("[data-list]").forEach((el) => fitText(el, el.clientHeight, 28, 12));
  }, [names, v.cfg.count]);
  const people = v.teams.reduce((n, x) => n + x.members.length, 0);
  return (
    <Stage>
      <div className={hs.top}><span className={hs.title}>{v.title}</span></div>
      <div className={hs.lobby}>
        <div className={hs.qr}><Qr text={joinUrl} size={220} /></div>
        <div>
          <p className={hs.join}>{t("lobby.hostJoinAt")} <b>{location.host}</b></p>
          <p className={hs.code} style={{ fontSize: 110 }} data-testid="code">{v.code}</p>
          <p className={hs.count}>{t("lobby.hostPlayerCount", { count: people })}</p>
        </div>
        <div className={s.cfg}>
          {v.mode === "team" && <label>{t("team.count")}
            <select value={v.cfg.count} onChange={(e) => cmd({ t: "teamSettings", settings: { count: Number(e.target.value) } })}>
              {[2, 3, 4, 5, 6].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </label>}
          <label>
            <select value={v.cfg.device} onChange={(e) => cmd({ t: "teamSettings", settings: { device: e.target.value } })}>
              <option value="person">{t("team.devicePerson")}</option>
              <option value="team">{t("team.deviceTeam")}</option>
            </select>
          </label>
          {v.cfg.device === "team" && (
            <label><input type="checkbox" checked={v.cfg.allowSecond} onChange={(e) => cmd({ t: "teamSettings", settings: { allowSecond: e.target.checked } })} /> {t("team.allowSecond")}</label>
          )}
          {v.cfg.device === "person" && <button className={hs.btn2} onClick={() => cmd({ t: "reshuffle" })}>{t("team.reshuffle")}</button>}
          <Options settings={v.settings} cmd={cmd} />
        </div>
      </div>
      <div ref={grid} className={s.grid} style={{ gridTemplateColumns: `repeat(${v.cfg.count},minmax(0,1fr))` }} data-no-clip>
        {v.teams.map((x) => (
          <section key={x.index} className={s.team} style={tcStyle(x.index)} data-team={x.index}>
            <h2 className={s.tname}>{v.mode === "tug" ? sideName(x.index) : teamName(x.index)}<small>{x.members.length}</small></h2>
            <ul className={s.list} data-list data-fit>
              {x.members.length === 0 && <li className={s.none}>{t("team.empty")}</li>}
              {x.members.map((m) => (
                <li key={m.id} className={s.chip} data-offline={!m.connected}>
                  <span>{m.name}</span>
                  <button className={hs.kick} onClick={() => cmd({ t: "kick", playerId: m.id })} aria-label={`${t("host.kick")} ${m.name}`}>{t("host.kick")}</button>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </Stage>
  );
}

const sorted = (v: TeamHostView): TeamRow[] => [...v.teams].sort((a, b) => a.rank - b.rank || a.index - b.index);
const memberLine = (x: TeamRow) => x.members.map((m) => m.name).join(", ");

export function TeamBoard({ v }: { v: TeamHostView }) {
  const ref = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const lv = level();
    if (lv === "low" || lv === "off" || !ref.current) return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead || !ref.current) return;
      g.from(ref.current.querySelectorAll("li"), { autoAlpha: 0, y: 24, duration: 0.5 * kOf(lv), ease: "power3.out", stagger: 0.07 * kOf(lv) });
    });
    return () => { dead = true; };
  }, [v.qi]);
  return (
    <Stage>
      <div className={hs.top}><span className={hs.title}>{v.title}</span></div>
      <h1 className={hs.h2}>{t("board.title")}</h1>
      {v.board?.hidden ? (
        <p className={hs.body} style={{ top: 240 }}>{t("board.hidden")}</p>
      ) : (
        <ol ref={ref} className={s.board} data-no-clip>
          {sorted(v).map((x) => (
            <li key={x.index} className={s.row} style={tcStyle(x.index)} data-rank={x.rank}>
              <span className={s.rk}>{x.rank}</span>
              <span className={s.sw} aria-hidden />
              <span className={s.nm}><b>{teamName(x.index)}</b><small>{memberLine(x)}</small></span>
              {x.delta > 0 && <span className={s.dl}>{t("you.points", { points: x.delta })}</span>}
              <span className={s.sc}>{x.score}</span>
            </li>
          ))}
        </ol>
      )}
    </Stage>
  );
}

/** Podium 3 -> 2 -> 1 of teams, members listed small under the name. */
export function TeamPodium({ v }: { v: TeamHostView }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const lv = level(), el = ref.current;
    if (!el || lv === "low" || lv === "off") return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead) return;
      const K = kOf(lv);
      [3, 2, 1].forEach((n, i) => {
        const c = el.querySelector<HTMLElement>(`[data-place="${n}"]`);
        if (!c) return;
        g.from(c.querySelector("[data-plinth]"), { scaleY: 0, transformOrigin: "50% 100%", duration: 0.6 * K, ease: "expo.out", delay: i * 0.7 * K });
        g.from(c.querySelectorAll("[data-who]"), { autoAlpha: 0, y: 20, duration: 0.5 * K, ease: "back.out(2)", delay: (i * 0.7 + 0.35) * K });
      });
    });
    return () => { dead = true; };
  }, []);
  const places = [2, 1, 3].map((n) => ({ n, rows: sorted(v).filter((x) => Math.min(x.rank, 3) === n) }));
  return (
    <Stage>
      <div className={hs.top}><span className={hs.title}>{v.title}</span></div>
      <h1 className={hs.h2}>{t("podium.title")}</h1>
      <div ref={ref} className={hs.podium} data-no-clip>
        {places.map(({ n, rows }) => (
          <div key={n} className={hs.col} data-place={n}>
            {rows.map((x) => (
              <div key={x.index} data-who className={s.who} style={tcStyle(x.index)}>
                <div className={hs.pname}><i className={s.dot} />{teamName(x.index)}</div>
                <div className={hs.pscore}>{x.score}</div>
                <div className={s.members}>{memberLine(x)}</div>
              </div>
            ))}
            <div className={hs.plinth} data-plinth>{n}</div>
          </div>
        ))}
      </div>
    </Stage>
  );
}
