/** The bubble tea tournament on the projector (docs/spec/tea.md): stations and names, the tree, the stage of the two shops (Stage.tsx), the champion. */
import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { TEA_STATIONS, type TeaHostView } from "@harre/core";
import { mmss, signOf } from "../../play/tea/shop";
import { t } from "../../text/t";
import { Avatar } from "../../ui/Avatar";
import { canFilm } from "../live/Live";
import type { ModeScreenProps } from "../modes";
import { Invite } from "../Screens";
import { Ctl, Need, Sec } from "../shell/Shell";
import type { Story } from "../film/story";
import { TeaLobby } from "./Lobby";
import { TeaStage, useClock } from "./Stage";
import { nameOf, type Now } from "./state";
import { TeaTree } from "./Tree";
import s from "./tea.module.css";

const Film = lazy(() => import("../film/Cine").then((m) => ({ default: m.Cine })));
type P = Omit<ModeScreenProps, "v"> & { v: TeaHostView };

export default function Tea(p: P) {
  const { v, cmd } = p;
  if (v.phase === "lobby") {
    const ready = v.teams.filter((x) => x.ids.some((id) => v.players.find((q) => q.id === id)?.connected)).length, why = !v.fit ? t("tea.fitLow") : ready < 2 ? t("tea.needTeams") : null;
    return (
      <>
        <TeaLobby v={v} cmd={cmd} />
        <Ctl primary={{ label: t("tea.start"), onClick: () => cmd({ t: "start" }), disabled: !!why }}><Invite code={v.code} />{why && <Need text={why} />}</Ctl>
      </>
    );
  }
  return <Running {...p} />;
}

function Running({ v, cmd, now, onAgain, onMode, onQuiz, onKeep }: P) {
  const [names, setNames] = useState(false);
  const early = v.phase === "setup" || v.phase === "tree", over = v.phase === "podium" || v.phase === "ended", paused = v.pausedAt !== null;
  useEffect(() => { if (!early) setNames(false); }, [early]);
  const next = () => cmd({ t: "next" }), pause = (on: boolean) => cmd({ t: "pause", on });
  const stop = <Stop cmd={cmd} />, see = <Sec onClick={() => setNames(!names)}>{t(names ? "tea.hideNames" : "tea.seeNames")}</Sec>;
  // what this page has seen before: only then is a change shown, a reload finds things as they stand
  const key = `${v.phase}@${v.at}`, was = useRef({ key: "", fresh: false });
  if (was.current.key !== key) was.current = { key, fresh: was.current.key !== "" };
  const [film, setFilm] = useState<"wait" | "on" | "done">("wait");
  useEffect(() => { setFilm((f) => (over ? (f === "wait" ? (was.current.fresh && v.champion !== null && canFilm() ? "on" : "done") : f) : "wait")); }, [over]); // eslint-disable-line react-hooks/exhaustive-deps
  // behind the tree the street is set up in its own time, after the tree is there
  const [calm, setCalm] = useState(false);
  useEffect(() => { if (v.phase !== "tree") return setCalm(v.phase !== "setup" && !over); const id = setTimeout(() => setCalm(true), 400); return () => clearTimeout(id); }, [v.phase, over]);
  const stage = (v.phase === "tree" && calm) || ["enter", "open", "closing", "count"].includes(v.phase);
  let ctl: ReactNode, body: ReactNode = null;
  if (over && film === "on") ctl = <Ctl primary={{ label: t("film.skip"), onClick: () => setFilm("done") }} />;
  else if (over) {
    body = film === "done" ? <Champion v={v} /> : null;
    ctl = <Ctl primary={{ label: t("end.again"), onClick: onAgain }}><Sec onClick={onMode}>{t("end.otherMode")}</Sec><Sec onClick={onQuiz}>{t("end.otherQuiz")}</Sec>{onKeep && <Sec onClick={onKeep}>{t("lib.save")}</Sec>}</Ctl>;
  } else if (v.phase === "setup") {
    body = <Setup v={v} now={now} />;
    ctl = <Ctl primary={{ label: t("tea.done"), onClick: next }}>{see}{stop}</Ctl>;
  } else if (v.phase === "tree") {
    body = <TeaTree v={v} now={now} fresh={was.current.fresh} />;
    ctl = <Ctl primary={{ label: t("tea.go"), onClick: next }}>{see}{stop}</Ctl>;
  } else if (v.phase === "count") {
    ctl = <Ctl primary={{ label: t(v.winner === null ? "tea.more" : "q.hostNext"), onClick: next }}>{stop}</Ctl>;
  } else {
    ctl = paused ? <Ctl primary={{ label: t("tea.resume"), onClick: () => pause(false) }}>{stop}</Ctl>
      : v.phase === "enter" ? <Ctl primary={{ label: t("tea.opening"), onClick: next }}><Sec onClick={() => pause(true)}>{t("tea.pause")}</Sec>{stop}</Ctl>
      : <Ctl primary={v.phase === "closing" ? { label: t("q.hostNext"), onClick: next } : { label: t("tea.pause"), onClick: () => pause(true) }}>{v.phase === "open" && <Twice label={t("tea.closeNow")} sure={t("tea.stopSure")} go={() => cmd({ t: "endQuestion" })} />}{stop}</Ctl>;
  }
  return <>{v.phase === "tree" && body}{stage && <TeaStage key="stage" v={v} now={now} over={v.phase === "tree"} />}{over && film === "on" && <Ending v={v} done={() => setFilm("done")} />}{v.phase !== "tree" && body}{names && <Names v={v} cmd={cmd} />}{ctl}</>;
}

/** asks once more in the same place */
function Twice({ label, sure, go }: { label: string; sure: string; go: () => void }) {
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!ask) return;
    const id = setTimeout(() => setAsk(false), 3000);
    return () => clearTimeout(id);
  }, [ask]);
  return <Sec onClick={() => (ask ? go() : setAsk(true))}>{ask ? sure : label}</Sec>;
}
const Stop = ({ cmd }: { cmd: (c: object) => void }) => <Twice label={t("tea.stop")} sure={t("tea.stopSure")} go={() => cmd({ t: "teaStop" })} />;

/** What the teams have typed is on the TV only when the host asks for it; one press replaces it */
function Names({ v, cmd }: { v: TeaHostView; cmd: (c: object) => void }) {
  return (
    <section className={s.names} data-testid="tea-names" aria-label={t("tea.seeNames")}>
      {v.teams.map((x, i) => <p key={i}><b>{x.name === null ? t("tea.unnamed") : signOf(x.name)}</b><small>{x.ids.map((id) => nameOf(v, id)).join(", ")}</small><button type="button" onClick={() => cmd({ t: "teaRename", team: i })}>{t("tea.rename")}</button></p>)}
    </section>
  );
}

function Setup({ v, now }: { v: TeaHostView; now: Now }) {
  const c = useClock(v, now, true);
  return (
    <main className={`gr ${s.page}`} data-testid="tea-setup" tabIndex={0}>
      <header className={s.head}><h1>{t("tea.settle")}</h1><b data-testid="tea-clock">{mmss((v.until ?? c) - c)}</b></header>
      <div className={s.teams} data-n={v.teams.length}>
        {v.teams.map((x, i) => (
          <section key={i} data-team={i}>
            <h2>{t("tea.team", { n: i + 1 })}<small>{t(x.name ? "tea.named" : "tea.unnamed")}</small></h2>
            <ul>
              {TEA_STATIONS.map((st, k) => <li key={st}><b>{t(`tea.st.${st}`)}</b>{x.seats[k] ? <><Avatar id={x.seats[k]!} bust className={s.face} /><span>{nameOf(v, x.seats[k]!)}</span></> : <span className={s.none}>{t("tea.free")}</span>}</li>)}
            </ul>
            <p>{x.ids.filter((id) => !x.seats.includes(id)).map((id) => nameOf(v, id)).join(", ")}</p>
          </section>
        ))}
      </div>
    </main>
  );
}

/** the film of the winners (host/film): three people on an empty stage */
function Ending({ v, done }: { v: TeaHostView; done: () => void }) {
  const story = useMemo((): Story => {
    const x = v.teams[v.champion!]!, person = (id: string) => { const p = v.players.find((q) => q.id === id); return { id, name: p?.name ?? "", code: p?.avatar ?? "00000000" }; };
    return { id: "team", acts: [{ place: 1, name: signOf(x.name), people: x.ids.slice(0, 3).map(person), score: "" }], rest: v.players.filter((p) => p.connected && !x.ids.includes(p.id)).slice(0, 57).map((p) => person(p.id)), line: "", draw: false, alone: true, room: v.code };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const end = useRef(done);
  end.current = done;
  return <Suspense fallback={null}><Film story={story} all={v.players} onDone={useCallback(() => end.current(), [])} /></Suspense>;
}
function Champion({ v }: { v: TeaHostView }) {
  const team = v.champion === null ? null : v.teams[v.champion];
  return (
    <main className={`gr ${s.page} ${s.end}`} data-testid="tea-champion" tabIndex={0}>
      {team && <><p>{t("tea.champion")}</p><h1>{signOf(team.name)}</h1><ul>{team.ids.map((id) => <li key={id}><Avatar id={id} mood="laugh" className={s.hero} /><span>{nameOf(v, id)}</span></li>)}</ul></>}
    </main>
  );
}
