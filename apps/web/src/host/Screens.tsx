import { useEffect, useRef } from "react";
import type { HostView } from "@harre/core";
import { t } from "../text/t";
import { Rich } from "../ui/Rich";
import { QImage } from "../ui/QImage";
import { Stage } from "../ui/base";
import { fitText, useRefit } from "./fit";
import { kOf, level, loadGsap } from "./motion";
import { Qr } from "./Qr";
import s from "./host.module.css";

const Top = ({ v }: { v: HostView }) => (
  <div className={s.top}>
    <span className={s.title}>{v.title}</span>
  </div>
);

export function Lobby({ v, cmd, options }: { v: HostView; cmd: (c: object) => void; options?: React.ReactNode }) {
  const joinUrl = `${location.origin}/#${v.code}`;
  const list = useRef<HTMLUListElement>(null);
  // 42+ names: shrink the chips until all of them fit the area
  useRefit(list, () => {
    const el = list.current!;
    fitText(el, el.clientHeight, 30, 14);
  }, [v.players.length, v.players.map((p) => p.name).join("|")]);
  return (
    <Stage>
      <Top v={v} />
      <div className={s.lobby}>
        <div className={s.qr}><Qr text={joinUrl} size={300} /></div>
        <div>
          <p className={s.join}>{t("lobby.hostJoinAt")} <b>{location.host}</b></p>
          <p className={s.code} data-testid="code">{v.code}</p>
          <p className={s.count}>{t("lobby.hostPlayerCount", { count: v.players.length })}</p>
        </div>
        {options && <div className={s.opts}>{options}</div>}
      </div>
      <ul ref={list} className={s.players} data-no-clip data-fit>
        {v.players.length === 0 && <li className={s.empty}>{t("lobby.hostEmpty")}</li>}
        {v.players.map((p) => (
          <li key={p.id} className={s.player} data-offline={!p.connected}>
            <span>{p.name}</span>
            <button className={s.kick} onClick={() => cmd({ t: "kick", playerId: p.id })} aria-label={`${t("host.kick")} ${p.name}`}>{t("host.kick")}</button>
          </li>
        ))}
      </ul>
    </Stage>
  );
}

export function Explain({ v }: { v: HostView }) {
  return (
    <Stage>
      <Top v={v} />
      <h1 className={s.h2}>{t("q.explainTitle")}</h1>
      <div className={s.body} style={{ top: 240 }}><Rich text={v.explain?.text ?? ""} /></div>
      {v.explain?.image && <QImage pack={v.pack} path={v.explain.image} max="360px" />}
    </Stage>
  );
}

/** Rows rise in from below, best rank first. */
function useRise(ref: React.RefObject<HTMLElement | null>, sel: string, dep: unknown) {
  useEffect(() => {
    const lv = level();
    if (lv === "low" || lv === "off" || !ref.current) return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead || !ref.current) return;
      g.from(ref.current.querySelectorAll(sel), { autoAlpha: 0, y: 24, duration: 0.5 * kOf(lv), ease: "power3.out", stagger: 0.05 * kOf(lv) });
    });
    return () => { dead = true; };
  }, [dep]);
}

export function Board({ v, title }: { v: HostView; title?: string }) {
  const ref = useRef<HTMLOListElement>(null);
  useRise(ref, "li", v.qi);
  return (
    <Stage>
      <Top v={v} />
      <h1 className={s.h2}>{title ?? t("board.title")}</h1>
      {v.board?.hidden ? (
        <p className={s.body} style={{ top: 240 }}>{t("board.hidden")}</p>
      ) : (
        <ol ref={ref} className={s.board} style={{ top: 220 }} data-no-clip>
          {v.board?.top.slice(0, 7).map((r) => {
            const c = v.board?.climbers.find((x) => x.id === r.id);
            return (
              <li key={r.id} className={s.row} data-rank={r.rank}>
                <span className={s.rk}>{r.rank}</span>
                <span className={s.nm}>{r.name}</span>
                {c && <span className={s.up}>{t("board.climber", { n: c.from - c.to })}</span>}
                <span className={s.sc}>{r.score}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Stage>
  );
}

/** Podium 3 -> 2 -> 1; the awards page replaces it when the host asks. */
export function Podium({ v, score = String }: { v: HostView; score?: (n: number) => string }) {
  const ref = useRef<HTMLDivElement>(null);
  const awards = v.phase !== "podium" && v.awards;
  useEffect(() => {
    const lv = level(), el = ref.current;
    if (!el || lv === "low" || lv === "off") return;
    let dead = false;
    void loadGsap().then((g) => {
      if (dead) return;
      const K = kOf(lv);
      const col = (n: number) => el.querySelector<HTMLElement>(`[data-place="${n}"]`);
      [3, 2, 1].forEach((n, i) => {
        const c = col(n);
        if (!c) return;
        g.from(c.querySelector("[data-plinth]"), { scaleY: 0, transformOrigin: "50% 100%", duration: 0.6 * K, ease: "expo.out", delay: i * 0.7 * K });
        g.from(c.querySelectorAll("[data-who]"), { autoAlpha: 0, y: 20, duration: 0.5 * K, ease: "back.out(2)", delay: (i * 0.7 + 0.35) * K });
      });
    });
    return () => { dead = true; };
  }, [!!awards]);
  const places = [2, 1, 3].map((n) => ({ n, rows: (v.podium ?? []).filter((r) => Math.min(r.rank, 3) === n) }));
  return (
    <Stage>
      <Top v={v} />
      <h1 className={s.h2}>{t("podium.title")}</h1>
      {awards ? (
        <div className={s.awards} data-no-clip>
          {v.awards!.map((a) => (
            <div key={a.id} className={s.award}><small>{t(`awards.${a.id}`)}</small><b>{a.name}</b></div>
          ))}
        </div>
      ) : (
        <div ref={ref} className={s.podium} data-tie={places.some((p) => p.rows.length > 1) || undefined} data-no-clip>
          {places.map(({ n, rows }) => (
            <div key={n} className={s.col} data-place={n}>
              {rows.map((r) => (
                <div key={r.id} data-who style={{ textAlign: "center" }}>
                  <div className={s.pname}>{r.name}</div>
                  <div className={s.pscore}>{score(r.score)}</div>
                </div>
              ))}
              <div className={s.plinth} data-plinth>{n}</div>
            </div>
          ))}
        </div>
      )}
    </Stage>
  );
}
