import { useCallback, useEffect, useRef, useState } from "react";
import type { PlayerView, You } from "@harre/core";
import { Conn } from "../net/socket";
import { loadSaved, parseHash, save } from "../net/token";
import { t, type TextKey } from "../text/t";
import { QImage } from "../ui/QImage";
import { Rich } from "../ui/Rich";
import s from "./play.module.css";

type Stage = "code" | "connecting" | "name" | "game" | "error";
type Msg = Record<string, unknown> & { t: string };
const inApp = /Zalo|FBAN|FBAV/i.test(navigator.userAgent);
const FATAL: Record<string, TextKey> = { locked: "join.errLocked", full: "join.errFull", kicked: "join.errKicked", ended: "join.errEnded", started: "join.errStarted", overloaded: "net.overloaded", noRoom: "join.errNoRoom" };

export function App() {
  const [stage, setStage] = useState<Stage>("code");
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [err, setErr] = useState<TextKey | null>(null);
  const [view, setView] = useState<PlayerView | null>(null);
  const [you, setYou] = useState<You | null>(null);
  const [down, setDown] = useState(false);
  const [rej, setRej] = useState<{ qid: string; reason: string } | null>(null);
  const conn = useRef<Conn | null>(null);
  const ident = useRef({ code: "", name: "", token: "" });
  const joined = useRef(false);

  const doJoin = useCallback(() => {
    const i = ident.current;
    conn.current?.send({ t: "join", name: i.name, token: i.token || undefined });
  }, []);

  const connect = useCallback(
    (c: string, hashToken: string) => {
      const saved = loadSaved(c, hashToken);
      ident.current = { code: c, name: saved?.name ?? "", token: saved?.token ?? "" };
      setCode(c);
      setStage("connecting");
      setErr(null);
      conn.current?.close();
      joined.current = false;
      conn.current = new Conn({
        url: () => `/ws/${c}?role=play`,
        onFirstFail: () => {
          setErr("join.errNoRoom");
          setStage("code");
        },
        onStatus: (st) => setDown(st !== "open"),
        onOpen: () => {
          if (ident.current.name) doJoin();
          else setStage((p) => (p === "connecting" ? "name" : p));
        },
        onMsg: (m: Msg) => {
          if (m.t === "welcome") {
            ident.current.token = m.token as string;
            ident.current.name = (m.view as PlayerView).me.name;
            save(c, { token: ident.current.token, name: ident.current.name });
            joined.current = true;
            setView(m.view as PlayerView);
            setStage("game");
          } else if (m.t === "view") {
            setView(m.view as PlayerView);
            if ((m.view as PlayerView).phase === "open") conn.current?.sync();
          } else if (m.t === "rejected") {
            setRej({ qid: String(m.qid), reason: String(m.reason) });
          } else if (m.t === "you") {
            setYou(m as unknown as You);
          } else if (m.t === "error" || m.t === "kicked") {
            const code2 = m.t === "kicked" ? "kicked" : String(m.code);
            if (code2 === "name") {
              ident.current.name = "";
              setErr("join.errName");
              setStage("name");
              return;
            }
            conn.current?.close();
            setErr(FATAL[code2] ?? "join.errGeneric");
            setStage("error");
          }
        },
      });
    },
    [doJoin],
  );

  useEffect(() => {
    const h = parseHash(location.hash);
    if (h) connect(h.code, h.token);
    return () => conn.current?.close();
  }, [connect]);

  if (stage === "code")
    return (
      <Shell inApp>
        <form
          className={s.form}
          onSubmit={(e) => {
            e.preventDefault();
            const c = code.replace(/\D/g, "").slice(0, 6);
            if (c.length === 6) connect(c, "");
            else setErr("join.errNoRoom");
          }}
        >
          <label htmlFor="code">{t("join.codeLabel")}</label>
          <input id="code" className={s.input} inputMode="numeric" autoComplete="off" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} autoFocus />
          {err && <p role="alert" className={s.err}>{t(err)}</p>}
          <button className={s.btn} type="submit">{t("join.codeSubmit")}</button>
        </form>
      </Shell>
    );
  if (stage === "connecting") return <Shell><p className={s.note}>{t("net.reconnecting")}</p></Shell>;
  if (stage === "name")
    return (
      <Shell>
        <form
          className={s.form}
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim()) return setErr("join.errNameEmpty");
            ident.current.name = name;
            setErr(null);
            doJoin();
          }}
        >
          <label htmlFor="name">{t("join.nameLabel")}</label>
          <input id="name" className={s.input} autoComplete="off" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <p className={s.note}>{t("join.nameHint")}</p>
          {err && <p role="alert" className={s.err}>{t(err)}</p>}
          <button className={s.btn} type="submit">{t("join.nameSubmit")}</button>
        </form>
      </Shell>
    );
  if (stage === "error")
    return (
      <Shell>
        <p role="alert" className={s.err}>{err ? t(err) : ""}</p>
      </Shell>
    );
  if (!view) return null;
  return (
    <Shell banner={down ? t("net.reconnecting") : null}>
      <Game view={view} you={you} conn={conn} rej={rej} />
    </Shell>
  );
}

function Shell({ children, banner, inApp: showHint }: { children: React.ReactNode; banner?: string | null; inApp?: boolean }) {
  return (
    <main className={s.shell}>
      {banner && <div className={s.banner} role="status">{banner}</div>}
      {children}
      {showHint && inApp && <p className={s.hint}>{t("join.inAppHint")}</p>}
    </main>
  );
}

function Game({ view, you, conn, rej }: { view: PlayerView; you: You | null; conn: React.RefObject<Conn | null>; rej: { qid: string; reason: string } | null }) {
  const q = view.question;
  const [lockedQid, setLockedQid] = useState<string | null>(null);
  const [rejected, setRejected] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [text, setText] = useState("");
  const t0 = useRef(0);

  // enable pads at openAt on the corrected clock; reset per question
  useEffect(() => {
    setPicked([]);
    setText("");
    setRejected(null);
    setEnabled(false);
    if (!q || view.phase !== "open" || !view.eligible || view.answered) return;
    const wait = Math.max(0, view.openAt - (conn.current?.now() ?? Date.now()));
    const id = window.setTimeout(() => {
      t0.current = performance.now();
      setEnabled(true);
    }, wait);
    return () => clearTimeout(id);
  }, [q?.qid, view.phase, view.openAt, view.eligible, view.answered, conn]);

  // revert the optimistic lock if the server rejects the answer
  useEffect(() => {
    if (!rej || rej.qid !== q?.qid || rej.reason === "dup") return;
    setLockedQid(null);
    setRejected("q.phoneTooLate");
  }, [rej, q?.qid]);

  const locked = view.answered || lockedQid === q?.qid;
  const submit = (value: string | string[]) => {
    if (!q || locked || !enabled) return;
    setLockedQid(q.qid); // optimistic, before the server ack
    conn.current?.send({ t: "answer", qid: q.qid, value, elapsed: Math.max(0, Math.round(performance.now() - t0.current)) });
  };
  const bar = (
    <header className={s.top}>
      <span>{view.me.name}</span>
      {q && view.total > 0 && <span>{t("q.counter", { i: view.qi + 1, n: view.total })}</span>}
    </header>
  );

  if (view.phase === "lobby") return <>{bar}<Center>{t("lobby.phoneWaiting")}</Center></>;
  if (q && (view.phase === "intro" || view.phase === "open")) {
    if (q.type === "info")
      return (
        <>
          {bar}
          <Center>
            <h1 className={s.prompt}><Rich text={q.prompt} /></h1>
            <QImage pack={view.pack} path={q.media} />
            {q.body && <p className={s.body}><Rich text={q.body} /></p>}
          </Center>
        </>
      );
    if (locked) return <>{bar}<Center>{t("q.phoneLocked")}</Center></>;
    const off = !enabled || !view.eligible;
    return (
      <>
        {bar}
        <h1 className={s.prompt}><Rich text={q.prompt} /></h1>
        <QImage pack={view.pack} path={q.media} />
        {rejected && <p className={s.err}>{t(rejected as TextKey)}</p>}
        {q.type === "text" ? (
          <form className={s.form} onSubmit={(e) => { e.preventDefault(); if (text.trim()) submit(text); }}>
            <input className={s.input} autoComplete="off" maxLength={80} placeholder={t("q.typePlaceholder")} value={text} onChange={(e) => setText(e.target.value)} disabled={off} />
            <button className={s.btn} type="submit" disabled={off || !text.trim()}>{t("q.typeSubmit")}</button>
          </form>
        ) : (
          <>
            {q.type === "multi" && <p className={s.note}>{t("q.multiHint")}</p>}
            <div className={s.pads}>
              {q.choices.map((c, i) => (
                <button
                  key={c.id}
                  data-pad className={`${s.pad} ${s[`c${i % 4}`]}`}
                  aria-pressed={q.type === "multi" ? picked.includes(c.id) : undefined}
                  disabled={off}
                  onClick={() => (q.type === "multi" ? setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id])) : submit(c.id))}
                >
                  <b>{"ABCDEF"[i]}</b>
                  <Rich text={c.text} />
                </button>
              ))}
            </div>
            {q.type === "multi" && <button className={s.btn} disabled={off || !picked.length} onClick={() => submit(picked)}>{t("q.multiSubmit")}</button>}
          </>
        )}
      </>
    );
  }
  if (view.phase === "closed" || view.phase === "reveal" || view.phase === "explain")
    return <>{bar}<Center>{view.answered ? t("q.phoneLookUp") : t("q.phoneTooLate")}</Center></>;
  if (view.phase === "board") {
    const y = you ?? view.you;
    return (
      <>
        {bar}
        <Center>
          {y ? (
            <>
              <p className={s.big}>{y.points > 0 ? t("you.points", { points: y.points }) : t("you.missed")}</p>
              {y.rank != null && <p>{t("you.rank", { rank: y.rank })}</p>}
              {y.streak >= 2 && <p>{t("you.streak", { n: y.streak })}</p>}
            </>
          ) : (
            t("q.phoneLookUp")
          )}
        </Center>
      </>
    );
  }
  const y = you ?? view.you;
  return (
    <>
      {bar}
      <Center>
        {y?.rank != null && <p className={s.big}>{t("you.rank", { rank: y.rank })}</p>}
        <p>{view.phase === "ended" ? t("podium.phoneEnded") : t("q.phoneLookUp")}</p>
      </Center>
    </>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className={s.center}>{typeof children === "string" ? <p>{children}</p> : children}</div>;
}
