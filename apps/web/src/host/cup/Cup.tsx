/** Tournament on the projector: lobby settings, the two-sided bracket (up to 32 names) and the champion. */
import { useRef, type CSSProperties } from "react";
import type { CupHostView, CupMatch, CupSide } from "@harre/core";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { Stage } from "../../ui/base";
import { useRefit } from "../fit";
import hs from "../host.module.css";
import { bracketCols, fitNames, roundName, type BracketCol } from "./state";
import s from "./cup.module.css";

export function CupConfig({ v, cmd }: { v: CupHostView; cmd: (c: object) => void }) {
  const num = (key: "qual" | "per", max: number, label: string) => (
    <label>{label}
      <select value={v.cfg[key]} onChange={(e) => cmd({ t: "cupSettings", settings: { [key]: Number(e.target.value) } })}>
        {Array.from({ length: max }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
    </label>
  );
  return (
    <div className={s.cfg}>
      {num("qual", 10, t("cup.qualCount"))}
      {num("per", 5, t("cup.perRound"))}
      <label>{t("cup.losers")}
        <select value={v.cfg.losers} onChange={(e) => cmd({ t: "cupSettings", settings: { losers: e.target.value } })}>
          <option value="cheer">{t("cup.losersCheer")}</option>
          <option value="out">{t("cup.losersOut")}</option>
        </select>
      </label>
      {v.players.length > 1 && <p className={s.note}>{t("cup.size", { n: v.size })}</p>}
    </div>
  );
}

function Side({ x, m, pts }: { x: CupSide | null; m: CupMatch | null; pts: boolean }) {
  if (!x) return <div className={s.side} data-empty />;
  return (
    <div className={s.side} data-win={m?.winner === x.id || undefined} data-lost={(m?.winner && m.winner !== x.id) || undefined}>
      <i>{x.seed}</i><Avatar id={x.id} bust className={s.face} /><span data-name={x.name}>{x.name}</span>{pts && <b>{x.pts}</b>}
    </div>
  );
}
function Match({ m, pts, fans }: { m: CupMatch | null; pts: boolean; fans?: boolean }) {
  const n = fans && m ? [m.a?.fans ?? 0, m.b?.fans ?? 0] : [0, 0];
  return (
    <div className={s.match} data-match>
      <Side x={m?.a ?? null} m={m} pts={pts} />
      <Side x={m?.b ?? null} m={m} pts={pts} />
      {n[0]! + n[1]! > 0 && <p className={s.fans}><span>{t("cup.fans", { n: n[0]! })}</span><span>{t("cup.fans", { n: n[1]! })}</span></p>}
    </div>
  );
}

function Bracket({ cols, asked, over }: { cols: BracketCol[]; asked: number; over: boolean }) {
  const outer = cols.slice(0, -1), final = cols[cols.length - 1]!;
  const n = outer.length;
  /** columns with names get the room, rounds still to come are only slots */
  const grow = (c: BracketCol, i: number) => (c.matches[0] ? (i ? 13 : 16) : n > 2 ? 4 : 8);
  const wing = (right: boolean) => (
    <div className={s.wing} data-right={right || undefined}>
      {outer.map((c, i) => {
        const half = c.matches.length / 2;
        return (
          <div key={c.size} className={s.col} data-live={c.live || undefined} data-new={(c.live && !asked) || undefined} data-last={i === n - 1 || undefined} style={{ flexGrow: grow(c, i) }}>
            {c.matches.slice(right ? half : 0, right ? undefined : half).map((m, k) => (
              <div key={k} className={s.cell} style={{ "--i": Math.min(k, 5) } as CSSProperties}><Match m={m} pts={!!m?.winner || (c.live && asked > 0)} fans={c.live && c.size <= 8} /></div>
            ))}
          </div>
        );
      })}
    </div>
  );
  return (
    <div className={s.bracket} data-cols={n} data-testid="bracket" data-no-clip style={{ "--n": n } as CSSProperties}>
      {n > 0 && wing(false)}
      <div className={s.center} data-live={final.live || undefined} data-new={(final.live && !asked) || undefined}>
        {!over && <h2>{t("cup.final")}</h2>}
        <Match m={final.matches[0] ?? null} pts={over || (final.live && asked > 0)} fans={final.live} />
      </div>
      {n > 0 && wing(true)}
    </div>
  );
}

/** After each question of a round, and at the end. Qualifying uses the normal board. */
export function CupBoard({ v }: { v: CupHostView }) {
  const root = useRef<HTMLDivElement>(null);
  const over = v.stage === "over" && v.phase !== "board";
  const live = v.rounds[v.rounds.length - 1]!;
  const champ = over ? live.matches.flatMap((m) => [m.a, m.b]).find((x) => x?.id === v.champion) : null;
  useRefit(root, () => root.current && fitNames(root.current), [v]);
  return (
    <Stage>
      <div className={hs.top}><span className={hs.title}>{v.title}</span>{v.stage === "round" && v.asked > 0 && <span>{t("q.counter", { i: v.asked, n: v.of })}</span>}</div>
      {champ ? (
        <div className={s.champ} data-testid="champion"><Avatar id={champ.id} mood="laugh" bust className={s.hero} /><p><small>{t("cup.champion")}</small><b>{champ.name}</b></p></div>
      ) : (
        <h1 className={s.title}>{roundName(live.size)}</h1>
      )}
      <div ref={root}>
      <div className={s.area} data-over={!!champ || undefined} data-fans={(champ && v.supporters.length > 0) || undefined}><Bracket cols={bracketCols(v)} asked={v.asked} over={v.stage === "over"} /></div>
      {champ && v.supporters.length > 0 && (
        <section className={s.sup}>
          <h2>{t("cup.supporters")}</h2>
          <ol>{v.supporters.slice(0, 5).map((x) => <li key={x.id}><Avatar id={x.id} bust className={s.fan} /><span data-name={x.name}>{x.name}</span><b>{x.points}</b></li>)}</ol>
        </section>
      )}
      </div>
    </Stage>
  );
}
