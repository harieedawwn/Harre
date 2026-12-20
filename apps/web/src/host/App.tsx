import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { AnyHostView, HostView, TeamHostView } from "@harre/core";
import { Conn } from "../net/socket";
import { t } from "../text/t";
import { loadGsap } from "./motion";
import { Question } from "./Question";
import { Board, Explain, Lobby, Podium } from "./Screens";
import { usePrefs, type HostPrefs } from "./settings";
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
const PickerHost = lazy(() => import("./picker/Picker"));
const PollHost = lazy(() => import("./poll/Poll"));
const WallHost = lazy(() => import("./wall/Wall"));
const SplitHost = lazy(() => import("./split/Split"));
const TeamLobby = lazy(() => import("./team/Team").then((m) => ({ default: m.TeamLobby })));
const TeamBoard = lazy(() => import("./team/Team").then((m) => ({ default: m.TeamBoard })));
const TeamPodium = lazy(() => import("./team/Team").then((m) => ({ default: m.TeamPodium })));
type Mode = "classic" | "team" | "split" | "picker" | "poll" | "wall";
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

  const create = async (mode: Mode = "classic", quizId?: string) => {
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
                    <button className={s.btn2} disabled={busy} onClick={() => create("team", x.id || undefined)}>{t("team.hostCreate")}</button>
                    {x.id && <a className={s.btn2} href={`/host?edit=${x.id}`}>{t("editor.edit")}</a>}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <section className={s.homeSec}>
            <h2 className={s.h2s}>{t("home.tools")}</h2>
            <div className={s.toolRow}>
              <button className={s.btn2} onClick={() => create("poll")} disabled={busy}>{t("poll.hostCreate")}</button>
              <button className={s.btn2} onClick={() => create("wall")} disabled={busy}>{t("wall.hostCreate")}</button>
              <button className={s.btn2} onClick={() => create("split")} disabled={busy}>{t("split.hostCreate")}</button>
              <button className={s.btn2} onClick={() => create("picker")} disabled={busy}>{t("picker.hostCreate")}</button>
            </div>
          </section>
        </main>
      ) : "mode" in view && view.mode === "poll" ? (
        <Suspense fallback={null}><PollHost v={view} cmd={cmd} onNew={newGame} /></Suspense>
      ) : "mode" in view && view.mode === "wall" ? (
        <Suspense fallback={null}><WallHost v={view} cmd={cmd} onNew={newGame} /></Suspense>
      ) : "mode" in view && view.mode === "picker" ? (
        <Suspense fallback={null}><PickerHost v={view} cmd={cmd} now={() => conn.current?.now() ?? Date.now()} onNew={newGame} /></Suspense>
      ) : "mode" in view && view.mode === "split" ? (
        <Suspense fallback={null}><SplitHost v={view} cmd={cmd} onNew={newGame} /></Suspense>
      ) : (
        <Game view={view} prog={prog} cmd={cmd} now={() => conn.current?.now() ?? Date.now()} onNew={newGame} scale={prefs.textScale} />
      )}
    </div>
  );
}

function Settings({ prefs, set }: { prefs: HostPrefs; set: (p: Partial<HostPrefs>) => void }) {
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
      <label><input type="checkbox" checked={prefs.sound} onChange={(e) => set({ sound: e.target.checked })} /> {t("settings.sound")}</label>
    </section>
  );
}

interface GameProps { view: HostView | TeamHostView; prog: { answered: number; connected: number } | null; cmd: (c: object) => void; now: () => number; onNew: () => void; scale: number }

function Game({ view: v, prog, cmd, now, onNew, scale }: GameProps) {
  const q = v.question;
  const tv = "mode" in v ? v : null; // team battle: same flow, team screens for lobby / board / podium
  const answered = prog?.answered ?? v.answered;
  const connected = prog?.connected ?? v.connected;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (v.phase !== "open") return;
    const id = setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [v.phase]);
  useEffect(() => {
    if (v.phase === "lobby") { void import("../net/math"); void loadGsap(); } // prefetch while players join
  }, [v.phase]);
  const msLeft = Math.max(0, v.closesAt - now());
  const left = Math.ceil(msLeft / 1000);
  const frac = q ? msLeft / q.timeMs : 0;

  const next = <button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("q.hostNext")}</button>;
  let screen: React.ReactNode = null;
  let ctl: React.ReactNode = null;
  if (v.phase === "lobby") {
    screen = tv ? <Suspense fallback={null}><TeamLobby v={tv} cmd={cmd} /></Suspense> : <Lobby v={v} cmd={cmd} />;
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
    screen = tv ? <Suspense fallback={null}><TeamBoard v={tv} /></Suspense> : <Board v={v} />;
    ctl = next;
  } else if (v.phase === "podium" || v.phase === "awards" || v.phase === "ended") {
    screen = tv && v.phase === "podium" ? <Suspense fallback={null}><TeamPodium v={tv} /></Suspense> : <Podium v={v} />;
    ctl = v.phase === "podium" ? <button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("podium.hostShowAwards")}</button> : <button className={s.btn} onClick={onNew}>{t("host.newGame")}</button>;
  }
  return (
    <>
      {screen}
      <div className={s.ctl}>{ctl}</div>
    </>
  );
}
