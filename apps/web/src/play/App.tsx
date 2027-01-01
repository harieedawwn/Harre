import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { AnyPlayerView, PlayerView, TeamPlayerView, TugPlayerView, You } from "@harre/core";
import { useHare } from "../hare/useHare";
import { Conn } from "../net/socket";
import { forgetToken, keepName, lastName, loadSaved, parseHash, save } from "../net/token";
import { t, type TextKey } from "../text/t";
import { Pad } from "../ui/base";
import { Avatar, Model, type Look } from "../ui/Avatar";
import { Flame, FLAME_FROM } from "../ui/Flame";
import { Icon } from "../ui/Icon";
import { timesOf, useTheme } from "../ui/theme";
import { BoostLayer } from "../ui/BoostLayer";
import { PlayBoost } from "../ui/BoostParts";
import { usePadKeys } from "./keys";
import { TeamBadge, TeamChip, TeamPick, TeamSwap } from "./team/Team";
import { Guess } from "./guess/Guess";
import { keepAvatar, myAvatar } from "./wardrobe/mine";
import { tugBus, type TugMsg } from "./tug/bus";
import { strideBus, type Stride } from "../net/strides";
import { teaBus, type TeaMsg } from "../net/shops";
import { ModeChip, ModeLine } from "./extra";
import s from "./play.module.css";

const Wardrobe = lazy(() => import("./wardrobe/Wardrobe"));
const cupPlay = () => import("./cup/Cup");
const CupPlay = lazy(() => cupPlay().then((m) => ({ default: m.CupPlay })));
const teaPlay = () => import("./tea/Tea");
const TeaPlay = lazy(teaPlay);
const racePlay = () => import("./race/Race");
const RacePlay = lazy(() => racePlay().then((m) => ({ default: m.RacePlay })));
/** the question is announced seconds before the first tap counts: time enough to fetch it */
const pinPad = () => import("./pin/Pin");
const PinPad = lazy(() => pinPad().then((m) => ({ default: m.PinPad })));
const HallPlay = lazy(() => import("./hall/HallPlay"));
const tugMatch = () => import("./tug/Match");
const TugMatch = lazy(tugMatch);
const PhoneSound = lazy(() => import("../sound/PhoneSound"));
/** the class tools are fetched in their lobby, which every phone sees first */
const TOOLS = { poll: () => import("./poll/Poll"), wall: () => import("./wall/Wall"), split: () => import("./split/Split"), picker: () => import("./picker/Picker") };
const PollPlay = lazy(() => TOOLS.poll().then((m) => ({ default: m.PollPlay })));
const WallPlay = lazy(() => TOOLS.wall().then((m) => ({ default: m.WallPlay })));
const SplitPlay = lazy(() => TOOLS.split().then((m) => ({ default: m.SplitPlay })));
const PickerPlay = lazy(() => TOOLS.picker().then((m) => ({ default: m.PickerPlay })));
const watchers = () => import("./watch/Watch");
const Watch = lazy(() => watchers().then((m) => ({ default: m.Watch })));
const OVER = new Set(["podium", "awards", "ended"]);
type Stage = "code" | "connecting" | "name" | "game" | "error" | "over";
/** a projector that only reloads is back before anybody should hear of it */
const AWAY_MS = 2500;
/** the first screen has settled by then */
const AHEAD_MS = 2000;
type Msg = Record<string, unknown> & { t: string };
const inApp = /Zalo|FBAN|FBAV/i.test(navigator.userAgent);
const FATAL: Record<string, TextKey> = { locked: "join.errLocked", full: "join.errFull", kicked: "join.errKicked", ended: "join.errEnded", started: "join.errStarted", overloaded: "net.overloaded", noRoom: "join.errNoRoom" };

export function App() {
  const [stage, setStage] = useState<Stage>("code");
  const [code, setCode] = useState("");
  const [name, setName] = useState(lastName);
  const [err, setErr] = useState<TextKey | null>(null);
  const [view, setView] = useState<AnyPlayerView | null>(null);
  const [you, setYou] = useState<You | null>(null);
  const [down, setDown] = useState<TextKey | null>(null);
  const [taken, setTaken] = useState(false);
  const [rej, setRej] = useState<{ qid: string; reason: string } | null>(null);
  const conn = useRef<Conn | null>(null);
  const ident = useRef({ code: "", name: "", token: "" });
  const joined = useRef(false);
  /** next game in the same room: question ids start over, so nothing of the last game may stay */
  const [game, setGame] = useState(0);
  const phase = useRef("");
  const qi = useRef(-1);
  const show = useCallback((v: AnyPlayerView) => {
    // also when the phone was away while the next game began
    const fresh = v.phase === "lobby" ? phase.current !== "lobby" : (OVER.has(phase.current) && !OVER.has(v.phase)) || ("qi" in v && v.qi < qi.current);
    qi.current = "qi" in v ? v.qi : -1;
    if (fresh) {
      setGame((n) => n + 1);
      setYou(null);
      setRej(null);
    }
    phase.current = v.phase;
    setView(v);
  }, []);

  const doJoin = useCallback(() => {
    const i = ident.current;
    conn.current?.send({ t: "join", name: i.name, token: i.token || undefined, avatar: myAvatar() });
  }, []);

  /** back to the start: the code field on a phone, home in a wide window */
  const toStart = useCallback(() => {
    history.replaceState(null, "", "/");
    if (innerWidth >= 900) return location.reload();
    setErr(null);
    setCode("");
    setView(null);
    setYou(null);
    phase.current = "";
    qi.current = -1;
    setStage("code");
  }, []);
  const quit = () => {
    conn.current?.send({ t: "quit" });
    conn.current?.close();
    forgetToken(ident.current.code);
    setDown(null);
    setTimeout(toStart, innerWidth >= 900 ? 200 : 0); // the message has to get out before the page goes
  };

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
        onFirstFail: (why) => {
          setErr(why === "overloaded" ? "net.overloaded" : "join.errNoRoom");
          history.replaceState(null, "", "/"); // a dead invite must not come back on reload
          setStage("code");
        },
        onStatus: (st) => setDown((d) => (st === "open" ? null : st === "overloaded" || d === "net.overloaded" ? "net.overloaded" : "net.reconnecting")),
        onOpen: () => {
          if (ident.current.name || ident.current.token) doJoin(); // hash-only token (storage wiped): the server knows the name
          else setStage((p) => (p === "connecting" ? "name" : p));
        },
        onMsg: (m: Msg) => {
          if ((m.t === "welcome" || m.t === "view") && (m.view as AnyPlayerView).shut) {
            conn.current?.close();
            forgetToken(c);
            setDown(null);
            return setStage("over");
          }
          if (m.t === "welcome" || m.t === "view") { strideBus.view(); teaBus.view(); }
          if (m.t === "welcome") {
            ident.current.token = m.token as string;
            ident.current.name = (m.view as AnyPlayerView).me.name;
            save(c, { token: ident.current.token, name: ident.current.name });
            keepName(ident.current.name);
            joined.current = true;
            const y = (m.view as { you?: You | null }).you;
            if (y) setYou(y); // the result of a question that ended while the line was dead
            show(m.view as AnyPlayerView);
            setStage("game");
          } else if (m.t === "view") {
            setTaken(false);
            show(m.view as AnyPlayerView);
            if ((m.view as AnyPlayerView).phase === "open" && !("run" in (m.view as object))) conn.current?.sync();
          } else if (m.t === "judged" || m.t === "rope") {
            tugBus.push(m as unknown as TugMsg);
          } else if (m.t === "shop" || m.t === "free") {
            teaBus.push(m as unknown as TeaMsg);
          } else if (m.t === "stride") {
            strideBus.push(m as unknown as Stride);
          } else if (m.t === "rejected") {
            tugBus.push(m as unknown as TugMsg);
            setRej({ qid: String(m.qid), reason: String(m.reason) });
          } else if (m.t === "you") {
            setYou(m as unknown as You);
          } else if (m.t === "error" && m.code === "teamTaken") {
            setTaken(true);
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
    [doJoin, show],
  );

  useEffect(() => {
    const h = parseHash(location.hash);
    if (h) connect(h.code, h.token);
    return () => conn.current?.close();
  }, [connect]);

  const tool = view && "mode" in view && view.mode in TOOLS ? (view.mode as keyof typeof TOOLS) : null;
  useEffect(() => { if (tool) void TOOLS[tool]().catch(() => {}); }, [tool]);
  const gone = !!view?.away;
  const [away, setAway] = useState(false);
  useEffect(() => {
    if (!gone) return setAway(false);
    const id = setTimeout(() => setAway(true), AWAY_MS);
    return () => clearTimeout(id);
  }, [gone]);
  useTheme(stage === "game" && view && "theme" in view ? view.theme : null);
  usePadKeys();
  const boosts = view && "boosts" in view ? view.boosts.join("") : "";
  useEffect(() => { for (const x of boosts) for (const side of ["", "-b"]) new Image().src = `/3d/cut/x${x}${side}.webp`; }, [boosts]);

  // what later screens need comes, and both faces are painted, while nothing happens: not at the moment the screen changes
  const look = view?.me.avatar, watching = !!view && "watch" in view && !!view.watch;
  useEffect(() => {
    if (!look) return;
    const id = setTimeout(() => {
      void import("../ui/look").then(async (m) => { await m.figure(look); await m.figure(look, "laugh"); }).catch(() => {});
      void (watching ? watchers() : pinPad()).catch(() => {});
    }, AHEAD_MS);
    return () => clearTimeout(id);
  }, [look, watching]);

  // the match opens at once: its code comes while people join
  const tug = !!view && "mode" in view && view.mode === "tug";
  useEffect(() => { if (tug) void tugMatch().catch(() => {}); }, [tug]);

  if (stage === "code")
    return (
      <Shell inApp front="king">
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
          <input id="code" className={`${s.input} ${s.codeIn}`} inputMode="numeric" enterKeyHint="next" autoComplete="off" maxLength={12} value={code} onChange={(e) => setCode(e.target.value)} autoFocus aria-invalid={!!err || undefined} aria-describedby={err ? "err" : undefined} />
          {err && <p id="err" role="alert" className={s.err}>{t(err)}</p>}
          <button className={s.btn} type="submit">{t("join.codeSubmit")}</button>
        </form>
        <a className={s.createLink} href="/host">{t("home.createOwn")}</a>
      </Shell>
    );
  if (stage === "connecting") return <Shell><p className={s.note}>{t("net.reconnecting")}</p></Shell>;
  if (stage === "name")
    return (
      <Shell inApp front="bomber" mine={myAvatar()} room={code}>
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
          <input id="name" className={s.input} autoComplete="off" enterKeyHint="go" aria-describedby="hint" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} autoFocus />
          <p id="hint" className={s.note}>{t("join.nameHint")}</p>
          {err && <p role="alert" className={s.err}>{t(err)}</p>}
          <button className={s.btn} type="submit">{t("join.nameSubmit")}</button>
        </form>
      </Shell>
    );
  if (stage === "over")
    return (
      <Shell>
        <div className={s.mid}>
          <p role="alert" className={s.big}>{t("room.over")}</p>
          <button className={s.btn} type="button" onClick={toStart}>{t("room.toStart")}</button>
        </div>
      </Shell>
    );
  if (stage === "error")
    return (
      <Shell>
        <div className={s.mid}>
          <p role="alert" className={s.big}>{err ? t(err) : ""}</p>
          <button className={s.btn} type="button" onClick={toStart}>{t("join.codeAgain")}</button>
        </div>
      </Shell>
    );
  if (!view) return null;
  const now = () => conn.current?.now() ?? Date.now();
  // these screens know nothing of a pause: they stay mounted behind the word, so that nothing typed or picked is lost
  const halt = "pausedAt" in view && view.pausedAt != null && (!("mode" in view) || view.mode === "team" || view.mode === "picker" || (view.mode === "tug" && !view.run?.ask));
  return (
    <>
    <Suspense fallback={null}><PhoneSound view={view} you={you} /></Suspense>
    <Shell down={down ? t(down) : away ? t("net.hostLeft") : null} onQuit={quit} me={view.me} at={`${view.phase}:${"qi" in view ? view.qi : -1}`} score={view.phase === "lobby" || !("you" in view) || view.watch ? undefined : (you ?? view.you)?.total}>
      {halt && <div data-testid="paused" role="status" className={s.mid}><Avatar code={view.me.avatar} className={s.me3d} /><p className={s.big}>{t("tug.paused")}</p></div>}
      <div className={s.live} hidden={halt}>
      {"mode" in view && view.phase === "lobby" && (view.mode === "picker" || view.mode === "split") ? (
        <Dress me={view.me} send={(m) => conn.current?.send(m)} />
      ) : "mode" in view && (view.mode === "hall" || (view.phase === "lobby" && (view.mode === "poll" || view.mode === "wall"))) ? (
        view.phase === "ended" ? <Center>{t("podium.phoneEnded")}</Center> : <InHall view={view} wait={view.mode === "poll" ? "poll.phoneWait" : view.mode === "wall" ? "wall.phoneWait" : "hall.phone"} send={(m) => conn.current?.send(m)} />
      ) : "mode" in view && (view.mode === "picker" || view.mode === "poll" || view.mode === "wall") ? (
        <Suspense fallback={null}><ModePlay view={view} send={(m) => conn.current?.send(m)} now={() => conn.current?.now() ?? Date.now()} /></Suspense>
      ) : "mode" in view && view.mode === "cup" ? (
        view.phase === "lobby" ? <InHall view={view} wait={view.drawn ? "cup.drawn" : "lobby.phoneWaiting"} send={(m) => conn.current?.send(m)}><CupLobby drawn={view.drawn} /></InHall> : <Suspense fallback={null}><CupPlay key={game} view={view} now={now} rej={rej} send={(m) => conn.current?.send(m)} /></Suspense>
      ) : "mode" in view && view.mode === "tea" ? (
        view.phase === "lobby" ? <InHall view={view} wait={view.team ? "tea.drawn" : "lobby.phoneWaiting"} send={(m) => conn.current?.send(m)}><TeaLobby drawn={!!view.team} /></InHall> : <Suspense fallback={null}><TeaPlay key={game} view={view} now={now} rej={rej} send={(m) => conn.current?.send(m)} /></Suspense>
      ) : "mode" in view && view.mode === "race" ? (
        view.phase === "lobby" ? <InHall view={view} wait={view.drawn ? "race.drawn" : "lobby.phoneWaiting"} send={(m) => conn.current?.send(m)}><RaceLobby drawn={view.drawn} /></InHall> : <Suspense fallback={null}><RacePlay key={game} view={view} now={now} send={(m) => conn.current?.send(m)} /></Suspense>
      ) : "mode" in view && view.mode === "split" ? (
        <Suspense fallback={null}><SplitPlay view={view} /></Suspense>
      ) : "watch" in view && view.watch ? (
        view.phase === "lobby" ? ("mode" in view && (view.mode === "team" || view.mode === "tug") ? <Dress me={view.me} wait="watch.lobby" send={(m) => conn.current?.send(m)} /> : <InHall view={view} wait="watch.lobby" send={(m) => conn.current?.send(m)} />) : <Suspense fallback={null}><Watch view={view} /></Suspense>
      ) : "mode" in view && (view.mode === "team" || view.mode === "tug") && view.team === null && (view.phase === "lobby" || view.cfg.device === "team") ? (
        <TeamPick view={view} send={(m) => conn.current?.send(m)} taken={taken} />
      ) : "mode" in view && view.mode === "tug" && view.run?.ask ? (
        <Suspense fallback={<Center>{t("tug.ready")}</Center>}><TugMatch key={game} view={view} send={(m) => conn.current?.send(m)} now={now} /></Suspense>
      ) : (
        // a new question is a new screen: nothing of the last one is left in its first picture
        <Game key={`${game}.${"qi" in view ? view.qi : ""}`} view={view as PlayerView} taken={taken} team={"mode" in view && view.mode === "team" ? (view as TeamPlayerView).team : undefined} you={you} conn={conn} rej={rej} />
      )}
      </div>
      {"boost" in view && !halt && <div className={s.over}><BoostLayer view={view} now={now} card={(x, at) => <PlayBoost x={x} at={at} quiet={quiet()} />} /></div>}
    </Shell>
    </>
  );
}

/** waiting for the duels: the pads come in the meantime */
function CupLobby({ drawn }: { drawn: boolean }) {
  useEffect(() => { void cupPlay(); }, []);
  return drawn ? <p className={s.sub} data-testid="cup-drawn">{t("cup.drawnNote")}</p> : null;
}

function TeaLobby({ drawn }: { drawn: boolean }) {
  useEffect(() => { void teaPlay().catch(() => {}); }, []);
  return drawn ? <p className={s.sub} data-testid="tea-drawn">{t("tea.drawnNote")}</p> : null;
}

function RaceLobby({ drawn }: { drawn: boolean }) {
  useEffect(() => { void racePlay().catch(() => {}); }, []);
  return drawn ? <p className={s.sub} data-testid="race-drawn">{t("race.drawnNote")}</p> : null;
}

/** lobbies whose projector shows the hall: walk, dance, listen; the wardrobe is one tap away */
function InHall({ view, wait, send, children }: { view: AnyPlayerView; wait?: TextKey; send: (m: object) => void; children?: React.ReactNode }) {
  const [wear, setWear] = useState(false);
  const me = view.me;
  if (wear && !view.hall) return <Dress me={me} send={send} wait={wait}><button type="button" className={s.toHall} onClick={() => setWear(false)}>{t("hall.toHall")}</button></Dress>;
  const top = <><p className={s.wait}>{t(wait ?? "lobby.phoneWaiting")}</p>{children}</>;
  return <Suspense fallback={<Center>{top}<Avatar code={me.avatar} className={s.me3d} /></Center>}><HallPlay key={me.id} me={me} hall={view.hall} send={send} onWear={() => setWear(true)}>{top}</HallPlay></Suspense>;
}

/** the other lobbies: what to wait for, and the wardrobe */
function Dress({ me, wait = "lobby.phoneWaiting", send, children }: { me: { id: string; avatar: string }; wait?: TextKey; send: (m: object) => void; children?: React.ReactNode }) {
  useEffect(() => { if (!myAvatar()) keepAvatar(me.avatar); }, [me.avatar]);
  const top = <><p className={s.wait}>{t(wait)}</p>{children}</>;
  return <Suspense fallback={<Center>{top}<Avatar code={me.avatar} className={s.me3d} /></Center>}><Wardrobe key={me.id} avatar={me.avatar} send={send}>{top}</Wardrobe></Suspense>;
}

function ModePlay({ view, send, now }: { view: Extract<AnyPlayerView, { mode: "picker" | "poll" | "wall" }>; send: (m: object) => void; now: () => number }) {
  if (view.mode === "poll") return <PollPlay view={view} send={send} />;
  if (view.mode === "wall") return <WallPlay view={view} send={send} now={now} />;
  return <PickerPlay view={view} send={send} />;
}

/** 12 345. By hand: the browser's own formatter takes 80 ms to wake up on a cheap phone, in the very moment the first result comes. */
const spaced = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, " ");

/** Every phone screen: content, then one line with who you are and the state of the connection. `at` = the step of the room it shows (read by tools/lines.mjs and the tests). `front` = before joining, with a model to look at. */
function Shell({ children, down, onQuit, me, score, at, inApp: showHint, front, mine, room }: { children: React.ReactNode; down?: string | null; onQuit?: () => void; me?: { id: string; name: string }; score?: number; at?: string; inApp?: boolean; front?: Look; mine?: string; room?: string }) {
  const page = useRef<HTMLElement>(null);
  useHare(page, !!front);
  return (
    <main ref={page} className={`${s.shell} gr`} data-front={front} data-at={at}>
      <div className={`${s.dim} dim`} />
      {front && (room ? <p className={s.room}>{t("join.room", { code: room })}</p> : <header className={s.brand}><img src="/icon.svg" alt="" width="36" height="36" /><h1>{t("app.name")}</h1></header>)}
      {front && (mine ? <Avatar code={mine} className={s.model} /> : <Model look={front} className={s.model} />)}
      <div className={s.screen}>{children}</div>
      {showHint && inApp && <p className={s.hint}>{t("join.inAppHint")}</p>}
      {me && (
        <footer className={s.me} data-down={down || undefined}>
          {onQuit && <Quit onQuit={onQuit} />}
          <span>{me.name}</span>
          {score !== undefined && !down && <b data-testid="score">{spaced(score)}</b>}
          <span className={s.net} role="status" aria-label={down ? undefined : t("net.connected")}>{down}<Icon n={down ? "offline" : "signal"} size={18} /></span>
        </footer>
      )}
    </main>
  );
}

/** "Rời phòng" in the corner of every screen, asked once */
function Quit({ onQuit }: { onQuit: () => void }) {
  const [ask, setAsk] = useState(false);
  return (
    <>
      <button type="button" className={s.quit} data-leave aria-label={t("room.leave")} aria-expanded={ask} onClick={() => setAsk(!ask)}><Icon n="exit" size={20} /></button>
      {ask && (
        <div className={s.ask} data-leave role="alertdialog" aria-label={t("room.quitAsk")}>
          <p>{t("room.quitAsk")}</p>
          <button type="button" className={s.btn} onClick={onQuit}>{t("room.leave")}</button>
          <button type="button" className={s.stay} onClick={() => setAsk(false)}>{t("room.stay")}</button>
        </div>
      )}
    </>
  );
}

const quiet = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

/** pinpoint only: one image through the worker, never the media pack ("images/x.webp" → <pack>/x.webp) */
const pinSrc = (pack: string | null, media: string | null) => (pack && media?.startsWith("images/") ? `${pack}/${media.slice(7)}` : null);

const [cw = "", cof = ""] = t("q.counter", { i: "\u0000", n: "\u0001" }).split("\u0000");
const Count = ({ i, n }: { i: number; n: number }) => (
  <span className={s.cnt}>{cw.trim()} <b>{i}</b><span>{cof.replace("\u0001", String(n))}</span></span>
);

function Game({ view, team, taken, you, conn, rej }: { view: PlayerView; team?: number | null; taken: boolean; you: You | null; conn: React.RefObject<Conn | null>; rej: { qid: string; reason: string } | null }) {
  const q = view.question;
  const [lockedQid, setLockedQid] = useState<string | null>(null);
  const [rejected, setRejected] = useState<string | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [picked, setPicked] = useState<string[]>([]);
  const [mine, setMine] = useState<{ qid: string; ids: string[] } | null>(null);
  const [text, setText] = useState("");
  const [, setTick] = useState(0);
  const t0 = useRef(0);

  // enable pads at openAt on the corrected clock; reset per question
  useEffect(() => {
    setPicked([]);
    setText("");
    setRejected(null);
  }, [q?.qid, view.phase, view.eligible, view.answered]);
  // apart from that: `openAt` also moves when the projector was away, and a half-written answer must stay
  useEffect(() => {
    setEnabled(false);
    if (!q || view.pausedAt !== undefined || view.phase !== "open" || !view.eligible || view.answered) return;
    const wait = Math.max(0, view.openAt - (conn.current?.now() ?? Date.now()));
    const id = window.setTimeout(() => {
      t0.current = performance.now() - Math.max(0, (conn.current?.now() ?? Date.now()) - view.openAt);
      setEnabled(true);
    }, wait);
    // when the time is up the pads stop here too, whatever the line does; without the projector no clock runs
    const end = view.away ? 0 : window.setTimeout(() => setEnabled(false), Math.max(wait, view.closesAt - (conn.current?.now() ?? Date.now())));
    return () => { clearTimeout(id); clearTimeout(end); };
  }, [q?.qid, view.phase, view.openAt, view.closesAt, view.pausedAt, view.away, view.eligible, view.answered, conn]);

  // seconds counter while the question is open
  useEffect(() => {
    if (view.phase !== "open") return;
    const id = setInterval(() => setTick((x) => x + 1), 500);
    return () => clearInterval(id);
  }, [view.phase]);

  // revert the optimistic lock if the server rejects the answer
  useEffect(() => {
    if (!rej || rej.qid !== q?.qid || rej.reason === "dup") return;
    setLockedQid(null);
    setMine(null);
    // caught by a pause: it can be given again afterwards
    if (view.pausedAt === undefined) setRejected("q.phoneTooLate");
  }, [rej, q?.qid]); // eslint-disable-line react-hooks/exhaustive-deps

  const locked = view.answered || lockedQid === q?.qid;
  const submit = (value: string | string[]) => {
    if (!q || locked || !enabled) return;
    setLockedQid(q.qid); // optimistic, before the server ack
    setMine({ qid: q.qid, ids: Array.isArray(value) ? value : [value] });
    conn.current?.send({ t: "answer", qid: q.qid, value, elapsed: Math.max(0, Math.round(performance.now() - t0.current)) });
  };
  const secs = Math.max(0, Math.ceil((view.closesAt - (conn.current?.now() ?? Date.now())) / 1000));
  const times = q ? timesOf(q) : undefined;
  const bar = (
    <header className={s.top}>
      {q && view.total > 0 && view.phase !== "lobby" ? <Count i={view.qi + 1} n={view.total} /> : <span />}
      {team !== undefined && <TeamChip team={team} />}
      <ModeChip view={view} />
      {times && <img className={s.times} src={`/3d/cut/x${times}.webp`} alt={`×${times}`} />}
      {view.phase === "open" && !view.away && q?.type !== "info" && <b className={s.sec} data-low={secs <= 5 || undefined}>{secs}</b>}
    </header>
  );
  // after a reload the server says which pad was chosen (PlayerView.myAnswer)
  const echo = view.myAnswer;
  const ids = mine && mine.qid === q?.qid ? mine.ids : echo == null ? [] : Array.isArray(echo) ? echo : [echo];

  const send = (m: object) => conn.current?.send(m);
  if (view.phase === "lobby")
    return !("mode" in view) || (view.mode !== "team" && view.mode !== "tug") ? (
      <InHall view={view} send={send}><ModeLine view={view} /></InHall>
    ) : (
      <Dress me={view.me} send={send}>
        {"free" in view && view.free ? <TeamSwap view={view as TeamPlayerView | TugPlayerView} send={send} taken={taken} /> : <>{team != null && <TeamBadge team={team} />}<ModeLine view={view} /></>}
      </Dress>
    );
  // the projector tells who won; until then the phone keeps still
  if (view.held) return <>{bar}<Center><Avatar code={view.me.avatar} className={s.me3d} /></Center></>;
  if (q && q.type !== "info" && (view.phase === "intro" || view.phase === "open" || ((view.phase === "closed" || view.phase === "reveal" || view.phase === "explain") && view.answered))) {
    const off = !enabled || !view.eligible || view.phase !== "open";
    const done = locked || view.phase !== "open";
    return (
      <>
        {bar}
        {rejected && <p className={s.err}>{t(rejected as TextKey)}</p>}
        {q.type === "pinpoint" ? (
          <Suspense fallback={null}><PinPad key={q.qid} src={pinSrc(view.pack, q.media)} off={off} locked={locked} mine={ids[0] ?? null} onSubmit={(v) => submit(v)} /></Suspense>
        ) : q.type === "text" ? (
          <form className={s.form} onSubmit={(e) => { e.preventDefault(); if (text.trim()) submit(text); }}>
            <input className={s.input} autoComplete="off" maxLength={80} placeholder={t("q.typePlaceholder")} value={text} onChange={(e) => setText(e.target.value)} disabled={off || locked} />
            <button className={s.btn} type="submit" disabled={off || locked || !text.trim()}>{t("q.typeSubmit")}</button>
          </form>
        ) : (
          <>
            {q.type === "order" && !locked && (
              <>
                <p className={s.big} aria-live="polite" data-testid="order-seq">{picked.map((id) => id.toUpperCase()).join(" ")}</p>
              </>
            )}
            <div className={s.pads} data-n={q.choices.length}>
              {q.choices.map((c, i) => (
                <Pad
                  key={c.id}
                  i={i}
                  label={`${"ABCDEF"[i]}`}
                  disabled={off || locked}
                  off={off && !done}
                  me={done && ids.includes(c.id)}
                  dim={done && (ids.length > 0 || !view.answered) && !ids.includes(c.id)}
                  pressed={(q.type === "multi" || q.type === "order") && !locked ? picked.includes(c.id) : undefined}
                  onPick={() =>
                    q.type === "multi"
                      ? setPicked((p) => (p.includes(c.id) ? p.filter((x) => x !== c.id) : [...p, c.id]))
                      : q.type === "order"
                        ? setPicked((p) => (p.includes(c.id) ? (p[p.length - 1] === c.id ? p.slice(0, -1) : p) : [...p, c.id]))
                        : submit(c.id)
                  }
                />
              ))}
            </div>
            {q.type === "multi" && !locked && <button className={s.btn} data-confirm disabled={off || !picked.length} onClick={() => submit(picked)}>{t("q.multiSubmit")}</button>}
            {q.type === "order" && !locked && <button className={s.btn} data-confirm disabled={off || picked.length !== q.choices.length} onClick={() => submit(picked)}>{t("q.orderSubmit")}</button>}
          </>
        )}
        <Guess view={view} locked={locked} send={send} />
      </>
    );
  }
  if (q && q.type === "info" && (view.phase === "intro" || view.phase === "open")) return <>{bar}<Center><span className={s.waitn}>{view.qi + 1}</span></Center></>;
  if (view.phase === "closed" || view.phase === "reveal" || view.phase === "explain")
    return <>{bar}<Center>{view.answered ? t("q.phoneLookUp") : t("q.phoneTooLate")}</Center></>;
  if (view.phase === "board") {
    const y = you ?? view.you;
    const won = !!y && y.points > 0;
    return (
      <>
        {won && <i className={s.wash} />}
        <header className={s.top}>
          {view.total > 0 ? <Count i={view.qi + 1} n={view.total} /> : <span />}
          {team !== undefined && <TeamChip team={team} />}
          <ModeChip view={view} />
          {y?.rank != null && <span className={s.rank}>{t("you.rank", { rank: y.rank })}</span>}
        </header>
        <div className={s.res} data-testid="result">
          <Avatar code={view.me.avatar} mood={won ? "laugh" : "smile"} className={s.me3d} />
          {y && (won ? <p className={s.pts}>{t("you.points", { points: y.points })}</p> : <p className={s.big}>{t("you.missed")}</p>)}
          {y && (y.streak >= FLAME_FROM ? <p className={s.streak} data-flame-line><Flame n={y.streak} was={won ? y.streak - 1 : y.streak} /></p> : y.streak === 2 && <p className={s.streak}>{t("you.streak", { n: y.streak })}</p>)}
          <ModeLine view={view} />
        </div>
      </>
    );
  }
  const y = you ?? view.you;
  return (
    <>
      {bar}
      <Center>
        <Avatar code={view.me.avatar} className={s.me3d} />
        {y?.rank != null && view.phase !== "boost" && <p className={s.pts}>{t("you.rank", { rank: y.rank })}</p>}
        <ModeLine view={view} />
        {view.phase === "ended" && <p className={s.sub}>{t("podium.phoneEnded")}</p>}
      </Center>
    </>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return <div className={s.mid}>{typeof children === "string" ? <p className={s.big}>{children}</p> : children}</div>;
}
