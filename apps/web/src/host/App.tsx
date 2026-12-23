import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { AnyHostView, CupHostView, HostView, RaceHostView, TeamHostView, TugHostView } from "@harre/core";
import { Conn } from "../net/socket";
import { t } from "../text/t";
import { chunk } from "./chunk";
import { MODES, viewMode, type ModeId } from "./modes";
import { loadGsap } from "./motion";
import { Options } from "./Options";
import { Question } from "./Question";
import { Board, Explain, Lobby, Podium } from "./Screens";
import { usePrefs, type HostPrefs } from "./settings";
import { useSound, useViewSounds } from "../sound";
import s from "./host.module.css";

/** Saved quizzes from the editor's list (same key as editor/store.ts; inlined so the host home doesn't pull the editor bundle). */
const listSaved = (): { id: string; title: string }[] => {
  try {
    const v = JSON.parse(localStorage.getItem("harre.quizzes") ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x?.id === "string").map((x) => ({ id: x.id, title: String(x.title || x.id) })) : [];
  } catch {
    return [];
  }
};

const KEY = "harre.host.room";
/** lazy screens of the modes that own the whole stage */
const SCREENS = Object.fromEntries(MODES.filter((m) => m.load).map((m) => [m.id, lazy(m.load!)]));
/** screens of the modes that share the question flow; fetched while people join */
const TEAM = chunk(() => import("./team/Team")), TUG = chunk(() => import("./tug/Tug")), RACE = chunk(() => import("./race/Race")), CUP = chunk(() => import("./cup/Cup"));
const EXTRA: Record<string, { load: () => Promise<unknown> }> = { team: TEAM, tug: TUG, race: RACE, cup: CUP };
const TeamLobby = TEAM.pick((m) => m.TeamLobby), TeamBoard = TEAM.pick((m) => m.TeamBoard), TeamPodium = TEAM.pick((m) => m.TeamPodium);
const TugBoard = TUG.pick((m) => m.TugBoard), RaceBoard = RACE.pick((m) => m.RaceBoard);
const CupBoard = CUP.pick((m) => m.CupBoard), CupConfig = CUP.pick((m) => m.CupConfig);
type Msg = Record<string, unknown> & { t: string };

export function App() {
  const [prefs, setPrefs] = usePrefs();
  const [view, setView] = useState<AnyHostView | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [down, setDown] = useState(false);
  const [prog, setProg] = useState<{ answered: number; connected: number } | null>(null);
  const [showSettings, setShowSettings] = useState(false);
  const conn = useRef<Conn | null>(null);
  useViewSounds(view, () => conn.current?.now() ?? Date.now());

  const connect = useCallback((code: string, key: string) => {
    conn.current?.close();
    conn.current = new Conn({
      url: () => `/ws/${code}?role=host&key=${key}`,
      onFirstFail: () => {
        localStorage.removeItem(KEY);
        setView(null);
      },
      onStatus: (st) => setDown(st !== "open"),
      onOpen: () => {},
      onMsg: (m: Msg) => {
        if (m.t === "host") {
          setView(m.view as AnyHostView);
          setProg(null);
        } else if (m.t === "progress") setProg({ answered: m.answered as number, connected: m.connected as number });
      },
    });
  }, []);

  useEffect(() => {
    try {
      const r = JSON.parse(localStorage.getItem(KEY) ?? "null") as { code: string; hostKey: string } | null;
      if (r) connect(r.code, r.hostKey);
    } catch {
      /* ignore */
    }
    return () => conn.current?.close();
  }, [connect]);

  const create = async (mode: ModeId = "classic", quizId?: string) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(mode === "classic" ? {} : { mode }), ...(quizId ? { quizId } : {}) }) });
      if (res.status === 503) throw new Error("net.overloaded");
      if (!res.ok) throw new Error("host.errCreate");
      const r = (await res.json()) as { code: string; hostKey: string };
      localStorage.setItem(KEY, JSON.stringify(r));
      connect(r.code, r.hostKey);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const cmd = (c: object) => conn.current?.send(c);
  const newGame = () => {
    conn.current?.close();
    localStorage.removeItem(KEY);
    setView(null);
  };

  const Screen = view ? SCREENS[viewMode(view)] : undefined;

  return (
    <div className={s.root}>
      <div className={s.chrome}><button className={s.gear} onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings}>{t("settings.title")}</button></div>
      {showSettings && <Settings prefs={prefs} set={setPrefs} />}
      {down && view && <div className={s.banner} role="status">{t("net.reconnecting")}</div>}
      {!view ? (
        <main className={s.home}>
          <div className={s.homeTop}>
            <h1 className={s.h1}>{t("app.name")}</h1>
            <a className={s.btn2} href="/">{t("home.joinWithCode")}</a>
          </div>
          {err && <p role="alert" className={s.err}>{err.includes(".") ? t(err as "net.overloaded") : err}</p>}
          <section className={s.homeSec}>
            <div className={s.homeHead}>
              <h2 className={s.h2s}>{t("home.quizzes")}</h2>
              <a className={s.btn} href="/host?edit">{t("editor.newQuiz")}</a>
            </div>
            <ul className={s.quizList}>
              {[{ id: "", title: t("home.sample") }, ...listSaved()].map((x) => (
                <li key={x.id || "sample"} className={s.quizCard}>
                  <span className={s.quizTitle}>{x.title}</span>
                  <span className={s.quizBtns}>
                    <button className={s.btn} disabled={busy} onClick={() => create("classic", x.id || undefined)}>{t("home.play")}</button>
                    {MODES.filter((m) => m.group === "quiz" && m.id !== "classic").map((m) => (
                      <button key={m.id} className={s.btn2} disabled={busy} onClick={() => create(m.id, x.id || undefined)}>{t(`mode.${m.id}.name`)}</button>
                    ))}
                    {x.id && <a className={s.btn2} href={`/host?edit=${x.id}`}>{t("editor.edit")}</a>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className={s.homeSec}>
            <h2 className={s.h2s}>{t("home.tools")}</h2>
            <div className={s.toolRow}>
              {MODES.filter((m) => m.group === "tool").map((m) => (
                <button key={m.id} className={s.btn2} onClick={() => create(m.id)} disabled={busy}>{t(`mode.${m.id}.name`)}</button>
              ))}
            </div>
          </section>
        </main>
      ) : Screen ? (
        <Suspense fallback={null}><Screen v={view} cmd={cmd} now={() => conn.current?.now() ?? Date.now()} onNew={newGame} /></Suspense>
      ) : (
        <Game view={view as QuizView} prog={prog} cmd={cmd} now={() => conn.current?.now() ?? Date.now()} onNew={newGame} scale={prefs.textScale} />
      )}
    </div>
  );
}

function Settings({ prefs, set }: { prefs: HostPrefs; set: (p: Partial<HostPrefs>) => void }) {
  const [sound, setSound] = useSound();
  return (
    <section className={s.settings} aria-label={t("settings.title")}>
      <label>{t("settings.textScale")}
        <input type="range" min="0.8" max="1.5" step="0.1" value={prefs.textScale} onChange={(e) => set({ textScale: Number(e.target.value) })} />
      </label>
      <label>{t("settings.motion")}
        <select value={prefs.motion} onChange={(e) => set({ motion: e.target.value as HostPrefs["motion"] })}>
          <option value="high">{t("settings.motionHigh")}</option>
          <option value="medium">{t("settings.motionMedium")}</option>
          <option value="low">{t("settings.motionLow")}</option>
          <option value="off">{t("settings.motionOff")}</option>
        </select>
      </label>
      <label>{t("settings.theme")}
        <select value={prefs.theme} onChange={(e) => set({ theme: e.target.value as HostPrefs["theme"] })}>
          <option value="light">{t("settings.themeLight")}</option>
          <option value="dark">{t("settings.themeDark")}</option>
        </select>
      </label>
      <label><input type="checkbox" checked={sound.on} onChange={(e) => setSound({ on: e.target.checked })} /> {t("settings.sound")}</label>
      <label>{t("settings.volume")}
        <input type="range" min="0.1" max="1" step="0.1" value={sound.volume} disabled={!sound.on} onChange={(e) => setSound({ volume: Number(e.target.value) })} />
      </label>
    </section>
  );
}

type QuizView = HostView | TeamHostView | TugHostView | RaceHostView | CupHostView;
/** Lobby, board and podium of the modes that share the question flow. */
function ModeScreen({ v, cmd }: { v: QuizView; cmd: (c: object) => void }) {
  const mode = "mode" in v ? v.mode : "classic";
  if (v.phase === "lobby") {
    if (mode === "team" || mode === "tug") return <TeamLobby v={v as TeamHostView | TugHostView} cmd={cmd} />;
    return <Lobby v={v} cmd={cmd} options={<>{mode === "cup" && <CupConfig v={v as CupHostView} cmd={cmd} />}<Options settings={v.settings} cmd={cmd} guess={mode !== "cup"} /></>} />;
  }
  if (v.phase === "board") {
    if (mode === "team") return <TeamBoard v={v as TeamHostView} />;
    if (mode === "tug") return <TugBoard v={v as TugHostView} />;
    if (mode === "race") return <RaceBoard v={v as RaceHostView} />;
    if (mode === "cup") return (v as CupHostView).stage === "qual" ? <Board v={v} title={t("cup.qualify")} /> : <CupBoard v={v as CupHostView} />;
    return <Board v={v} />;
  }
  if (v.phase === "podium") {
    if (mode === "team") return <TeamPodium v={v as TeamHostView} />;
    if (mode === "tug") return <TugBoard v={v as TugHostView} />;
    if (mode === "cup" && (v as CupHostView).rounds.length) return <CupBoard v={v as CupHostView} />;
  }
  return <Podium v={v} score={mode === "race" ? (n) => `${n}%` : undefined} />;
}

interface GameProps { view: QuizView; prog: { answered: number; connected: number } | null; cmd: (c: object) => void; now: () => number; onNew: () => void; scale: number }

function Game({ view: v, prog, cmd, now, onNew, scale }: GameProps) {
  const q = v.question;
  const answered = prog?.answered ?? v.answered;
  const connected = prog?.connected ?? v.connected;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (v.phase !== "open") return;
    const id = setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [v.phase]);
  useEffect(() => {
    if (v.phase === "lobby") { void import("../net/math"); void loadGsap(); if ("mode" in v) void EXTRA[v.mode]?.load(); } // prefetch while players join
  }, [v.phase]);
  const msLeft = Math.max(0, v.closesAt - now());
  const left = Math.ceil(msLeft / 1000);
  const frac = q ? msLeft / q.timeMs : 0;

  const next = <button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("q.hostNext")}</button>;
  let screen: React.ReactNode = null;
  let ctl: React.ReactNode = null;
  if (v.phase === "lobby") {
    screen = <Suspense fallback={null}><ModeScreen v={v} cmd={cmd} /></Suspense>;
    ctl = (
      <>
        <button className={s.btn} onClick={() => cmd({ t: "start" })} disabled={v.players.length === 0}>{t("lobby.hostStart")}</button>
        <button className={s.btn2} onClick={() => cmd({ t: "lockRoom", on: !v.locked })}>{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>
      </>
    );
  } else if (q && (v.phase === "intro" || v.phase === "open" || v.phase === "closed" || v.phase === "reveal")) {
    screen = <Question key={q.qid} v={v} left={left} frac={frac} answered={answered} connected={connected} scale={scale} />;
    ctl = (
      <>
        {v.phase === "open" && <button className={s.btn2} onClick={() => cmd({ t: "endQuestion" })}>{t("q.hostEndQuestion")}</button>}
        {(v.phase === "reveal" || q.type === "info" || v.phase === "intro") && next}
        {(v.phase === "intro" || v.phase === "open") && q.type !== "info" && <button className={s.small} onClick={() => cmd({ t: "skip" })}>{t("q.hostSkip")}</button>}
      </>
    );
  } else if (v.phase === "explain") {
    screen = <Explain v={v} />;
    ctl = next;
  } else if (v.phase === "board") {
    screen = <Suspense fallback={null}><ModeScreen v={v} cmd={cmd} /></Suspense>;
    ctl = next;
  } else if (v.phase === "podium" || v.phase === "awards" || v.phase === "ended") {
    screen = <Suspense fallback={null}><ModeScreen v={v} cmd={cmd} /></Suspense>;
    ctl = v.phase === "podium" ? <button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("podium.hostShowAwards")}</button> : <button className={s.btn} onClick={onNew}>{t("host.newGame")}</button>;
  }
  return (
    <>
      {screen}
      <div className={s.ctl}>{ctl}</div>
    </>
  );
}
