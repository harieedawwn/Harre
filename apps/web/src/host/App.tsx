import { useCallback, useEffect, useRef, useState } from "react";
import type { HostView } from "@harre/core";
import { Conn } from "../net/socket";
import { t } from "../text/t";
import { QImage } from "../ui/QImage";
import { Rich } from "../ui/Rich";
import { Qr } from "./Qr";
import { usePrefs, type HostPrefs } from "./settings";
import s from "./host.module.css";

const KEY = "harre.host.room";
type Msg = Record<string, unknown> & { t: string };

export function App() {
  const [prefs, setPrefs] = usePrefs();
  const [view, setView] = useState<HostView | null>(null);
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
          setView(m.view as HostView);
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

  const create = async () => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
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
      <button className={s.gear} onClick={() => setShowSettings((v) => !v)} aria-expanded={showSettings}>{t("settings.title")}</button>
      {showSettings && <Settings prefs={prefs} set={setPrefs} />}
      {down && view && <div className={s.banner} role="status">{t("net.reconnecting")}</div>}
      {!view ? (
        <main className={s.stage}>
          <h1 className={s.h1}>{t("app.name")}</h1>
          <p className={s.sub}>{t("host.sampleNote")}</p>
          {err && <p role="alert" className={s.err}>{err.includes(".") ? t(err as "net.overloaded") : err}</p>}
          <button className={s.btn} onClick={create} disabled={busy}>{busy ? t("host.creating") : t("host.create")}</button>
          <p><a href="/host?edit">{t("editor.newQuiz")}</a></p>
        </main>
      ) : (
        <Stage view={view} prog={prog} cmd={cmd} now={() => conn.current?.now() ?? Date.now()} onNew={newGame} />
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

interface StageProps { view: HostView; prog: { answered: number; connected: number } | null; cmd: (c: object) => void; now: () => number; onNew: () => void }

function Stage({ view: v, prog, cmd, now, onNew }: StageProps) {
  const q = v.question;
  const answered = prog?.answered ?? v.answered;
  const connected = prog?.connected ?? v.connected;
  const joinUrl = `${location.origin}/#${v.code}`;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (v.phase !== "open") return;
    const id = setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [v.phase]);
  useEffect(() => {
    if (v.phase === "lobby") void import("../net/math"); // prefetch KaTeX while players join
  }, [v.phase]);
  void tick;
  const left = Math.max(0, Math.ceil((v.closesAt - now()) / 1000));

  const top = (
    <header className={s.top}>
      <span className={s.title}>{v.title}</span>
      {q && v.phase !== "lobby" && <span>{t("q.counter", { i: v.qi + 1, n: v.total })}</span>}
    </header>
  );

  if (v.phase === "lobby")
    return (
      <main className={s.stage}>
        {top}
        <div className={s.lobby}>
          <Qr text={joinUrl} size={320} />
          <div>
            <p className={s.sub}>{t("lobby.hostJoinAt")} <b>{location.host}</b></p>
            <p className={s.code} data-testid="code">{v.code}</p>
            <p className={s.sub}>{t("lobby.hostPlayerCount", { count: v.players.length })}</p>
          </div>
        </div>
        <ul className={s.players} data-no-clip>
          {v.players.length === 0 && <li className={s.sub}>{t("lobby.hostEmpty")}</li>}
          {v.players.map((p) => (
            <li key={p.id} className={s.player} data-offline={!p.connected}>
              <span>{p.name}</span>
              <button className={s.small} onClick={() => cmd({ t: "kick", playerId: p.id })} aria-label={`${t("host.kick")} ${p.name}`}>{t("host.kick")}</button>
            </li>
          ))}
        </ul>
        <div className={s.row}>
          <button className={s.btn} onClick={() => cmd({ t: "start" })} disabled={v.players.length === 0}>{t("lobby.hostStart")}</button>
          <button className={s.btn2} onClick={() => cmd({ t: "lockRoom", on: !v.locked })}>{v.locked ? t("host.unlock") : t("lobby.hostLock")}</button>
        </div>
      </main>
    );

  if (q && (v.phase === "intro" || v.phase === "open" || v.phase === "closed" || v.phase === "reveal")) {
    const rev = v.phase === "reveal" ? v.reveal : null;
    return (
      <main className={s.stage}>
        {top}
        <h1 className={s.prompt}><Rich text={q.prompt} /></h1>
        <QImage pack={v.pack} path={q.media} />
        {q.type === "info" && q.body && <p className={s.body}><Rich text={q.body} /></p>}
        {q.choices.length > 0 && (
          <div className={s.choices}>
            {q.choices.map((c, i) => {
              const ok = rev?.correct.includes(c.id);
              return (
                <div key={c.id} className={`${s.choice} ${s[`c${i % 4}`]}`} data-dim={rev && !ok} data-correct={ok || undefined}>
                  <b>{"ABCDEF"[i]}</b>
                  <Rich text={c.text} />
                  <QImage pack={v.pack} path={c.image} />
                  {rev && <span className={s.count}>{rev.distribution[c.id] ?? 0}</span>}
                </div>
              );
            })}
          </div>
        )}
        {rev && q.type === "text" && (
          <p className={s.body}>{t("q.revealCorrect")}: <b>{rev.accept.join(" / ")}</b> ({rev.correctCount}/{rev.answered})</p>
        )}
        <div className={s.row}>
          {v.phase === "open" && <span className={s.timer}>{left}s</span>}
          {(v.phase === "open" || v.phase === "closed") && <span>{t("q.answeredCount", { answered, connected })}</span>}
          {v.phase === "open" && <button className={s.btn2} onClick={() => cmd({ t: "endQuestion" })}>{t("q.hostEndQuestion")}</button>}
          {(v.phase === "reveal" || q.type === "info" || v.phase === "intro") && <button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("q.hostNext")}</button>}
          {(v.phase === "intro" || v.phase === "open") && q.type !== "info" && <button className={s.small} onClick={() => cmd({ t: "skip" })}>{t("q.hostSkip")}</button>}
        </div>
      </main>
    );
  }

  if (v.phase === "explain")
    return (
      <main className={s.stage}>
        {top}
        <h1 className={s.h1}>{t("q.explainTitle")}</h1>
        <p className={s.body}><Rich text={v.explain?.text ?? ""} /></p>
        <div className={s.row}><button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("q.hostNext")}</button></div>
      </main>
    );

  if (v.phase === "board")
    return (
      <main className={s.stage}>
        {top}
        <h1 className={s.h1}>{t("board.title")}</h1>
        {v.board?.hidden ? (
          <p className={s.sub}>{t("board.hidden")}</p>
        ) : (
          <ol className={s.board} data-no-clip>
            {v.board?.top.map((r) => {
              const c = v.board?.climbers.find((x) => x.id === r.id);
              return (
                <li key={r.id}><span>{r.rank}. {r.name}</span><span>{r.score}{c ? ` · ${t("board.climber", { n: c.from - c.to })}` : ""}</span></li>
              );
            })}
          </ol>
        )}
        <div className={s.row}><button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("q.hostNext")}</button></div>
      </main>
    );

  if (v.phase === "podium" || v.phase === "awards" || v.phase === "ended")
    return (
      <main className={s.stage}>
        {top}
        <h1 className={s.h1}>{t("podium.title")}</h1>
        <ol className={s.board} data-no-clip>
          {v.podium?.map((r) => (
            <li key={r.id}><span>{t(`podium.place${Math.min(r.rank, 3) as 1 | 2 | 3}`)}: {r.name}</span><span>{r.score}</span></li>
          ))}
        </ol>
        {v.awards && (
          <ul className={s.board} data-no-clip>
            {v.awards.map((a) => (
              <li key={a.id}><span>{t(`awards.${a.id}`)}: {a.name}</span><span>{Math.round(a.value)}</span></li>
            ))}
          </ul>
        )}
        <div className={s.row}>
          {v.phase === "podium" && <button className={s.btn} onClick={() => cmd({ t: "next" })}>{t("podium.hostShowAwards")}</button>}
          {v.phase !== "podium" && <button className={s.btn} onClick={onNew}>{t("host.newGame")}</button>}
        </div>
      </main>
    );
  return null;
}
