import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { missingPlayers, missingTeams, type AnyHostView, type HostView, type RaceHostView, type TeamHostView, type TugHostView } from "@harre/core";
import { Conn } from "../net/socket";
import { ropeBus, type RopeMsg } from "./tug/bus";
import { hallBus, type HallMsg } from "./hall/bus";
import { teaBus, type TeaMsg } from "../net/shops";
import { strideBus, type Stride } from "../net/strides";
import { draw } from "./race/draw";
import { t, type TextKey } from "../text/t";
import { Icon } from "../ui/Icon";
import { BoostLayer } from "../ui/BoostLayer";
import { Boost, warmBoost } from "./boost/Boost";
import { Cine as Film } from "./film/Cine";
import { Table } from "./film/Table";
import type { Print } from "./live/cine";
import { remember, storyOf, type Past } from "./film/story";
import { can3D, canFilm, LiveSeen, warm3D } from "./live/Live";
import { chunk } from "./chunk";
import { Chooser, Home, NextUp, OpenRoom, QuizPicker, sampleItem } from "./home/Home";
import { library, markPlayed, picked, pickedItem, ticks, type LibraryItem, type Picked } from "./home/library";
import { current, end, enter, forget, leftOpen, type Room } from "./room";
import { Leave } from "./shell/Leave";
import { setReplay, useReplay, useWhy } from "./music/heard";
import { Hushed } from "./music/stage";
import { MODES, modeOf, viewMode, type ModeId } from "./modes";
import { useHalt } from "./halt";
import { level, loadGsap } from "./motion";
import { Question } from "./Question";
import { Rare } from "./rare/Rare";
import { Board, Explain, Invite, Lobby } from "./Screens";
import { keepSets, setsOf } from "./sets";
import { usePrefs } from "./settings";
import type { PickGame } from "./roster/Sheet";
import { LineNote, Prefs, RoomMenu } from "./shell/Menu";
import { go, tidy, useSearch } from "./shell/nav";
import { Ctl, Need, Sec, Shell } from "./shell/Shell";
import { vt } from "./shell/vt";
import { Stage } from "../ui/base";
import { useTheme } from "../ui/theme";
import { Codes } from "../ui/Avatar";
import { playBoardCues, useViewSounds } from "../sound";
import s from "./host.module.css";

const itemOf = (id: string): LibraryItem => { const p = picked(id); return library().find((x) => x.id === id) ?? (p ? pickedItem(p) : { ...sampleItem(), id }); };
const Sets = lazy(() => import("./home/Sets").then((m) => ({ default: m.Sets })));
const QuestionLibrary = lazy(() => import("./library/Library").then((m) => ({ default: m.QuestionLibrary })));
const Music = lazy(() => import("./music/Music"));
const KeepSheet = lazy(() => import("./library/Save").then((m) => ({ default: m.KeepSheet })));

/** lazy screens of the modes that own the whole stage */
const SCREENS = Object.fromEntries(MODES.filter((m) => m.load).map((m) => [m.id, lazy(m.load!)]));
/** screens of the modes that share the question flow; fetched while people join */
const TEAM = chunk(() => import("./team/Team")), TUG = chunk(() => import("./tug/Tug")), RACE = chunk(() => import("./race/Race"));
const EXTRA: Record<string, { load: () => Promise<unknown> }> = { team: TEAM, tug: TUG, race: RACE };
const TeamLobby = TEAM.pick((m) => m.TeamLobby), TeamBoard = TEAM.pick((m) => m.TeamBoard);
const TugStage = TUG.pick((m) => m.TugStage), TugCamera = TUG.pick((m) => m.Camera), RaceLobby = RACE.pick((m) => m.RaceLobby), RaceStage = RACE.pick((m) => m.RaceStage), RaceCamera = RACE.pick((m) => m.Camera);
type QuizView = HostView | TeamHostView | TugHostView | RaceHostView;
type Msg = Record<string, unknown> & { t: string };
/** a switch may have to fetch a quiz, over a slow line */
const SWITCH_MS = 8000;
/** What is on screen without a room, or over a finished game. */
type Page = { p: "home" } | { p: "mode"; quiz: LibraryItem; back?: Page } | { p: "quiz" } | { p: "next" } | { p: "library"; back: Page };
/** the first press on the film within this long is a slip: it does nothing */
const GUARD_MS = 3000;

/** Screens that differ by this key are joined by a shared-element transition; inside one key the screen animates itself. */
const sceneOf = (v: AnyHostView | null) => (!v ? "" : viewMode(v) === "tug" && (v.phase === "intro" || v.phase === "open" || v.phase === "podium") ? "tug:pull" : OVER.has(v.phase) ? `${viewMode(v)}:over` : v.phase === "intro" || v.phase === "open" || v.phase === "closed" || v.phase === "reveal" ? `${viewMode(v)}:play` : `${viewMode(v)}:${v.phase}`);

/** one question gives way to the next: the picture goes out of focus and comes back */
const toNext = (a: AnyHostView, b: AnyHostView) => b.phase === "intro" && a.phase !== "lobby" && "qi" in a && "qi" in b && (a.phase === "boost" || a.qi !== b.qi);
/** the ground replaces the old screen while the card holds it out of focus */
const SWAP_S = 2.1;
/** What lies under the card: the screen before it, then the bare ground. */
function useUnder(v: QuizView | null, now: () => number): QuizView | null {
  const before = useRef<QuizView | null>(null);
  const [swapped, setSwapped] = useState(0);
  const at = v?.boost?.at ?? 0, halted = !!v && v.pausedAt !== null;
  useEffect(() => {
    if (!at || halted) return;
    const id = setTimeout(() => setSwapped(at), Math.max(0, SWAP_S * 1000 - (now() - at)));
    return () => clearTimeout(id);
  }, [at, now, halted]);
  useEffect(() => { if (v?.nextBoost) warmBoost(v.nextBoost); }, [v?.nextBoost]);
  useEffect(() => { if (v && v.phase !== "boost") before.current = v; }, [v]);
  const b = before.current;
  return at && swapped !== at && b && b.code === v!.code && b.phase !== "lobby" ? b : v;
}

export function App() {
  const [prefs, setPrefs] = usePrefs();
  const [view, setView] = useState<AnyHostView | null>(null);
  const [page, setPage] = useState<Page>({ p: "home" });
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [down, setDown] = useState<TextKey | null>(null);
  const [note, setNote] = useState<TextKey | null>(null);
  const [prog, setProg] = useState<{ answered: number; connected: number } | null>(null);
  const [menu, setMenu] = useState(false);
  /** phones on a slow line, as the room counts them */
  const [slow, setSlow] = useState(0);
  /** a room of this browser that is still running, while this page shows home */
  const [open, setOpen] = useState<Room | null>(null);
  const conn = useRef<Conn | null>(null);
  /** the quiz chosen for the next game, if it is not the room's own; a class tool in between keeps it */
  const [other, setOther] = useState<LibraryItem | null>(null);
  const pressed = useRef<{ c: object; at: string; t: number } | null>(null), fresh = useRef(false);
  /** the room refused what `next` asked for */
  const lost = useRef<(() => void) | null>(null);
  useViewSounds(view, () => conn.current?.now() ?? Date.now());
  const latest = useRef<AnyHostView | null>(null);
  /** the room's clock; in a pause it stands still, and with it everything that is drawn from it */
  const now = useCallback(() => (latest.current && pausedAt(latest.current)) ?? conn.current?.now() ?? Date.now(), []);
  useHalt(!!view && pausedAt(view) !== null && HALTS.has(viewMode(view)));

  const show = useCallback((v: AnyHostView | null) => {
    const prev = latest.current;
    latest.current = v;
    const put = () => { setView(latest.current); if (latest.current?.phase === "lobby" && sceneOf(prev) !== sceneOf(latest.current)) { setPage({ p: "home" }); ticks.write([]); tidy(); } };
    // the picker and the duels run their own scene; everything else morphs between screens
    if (prev && v && toNext(prev, v)) vt(put, "blur");
    else if (v?.phase === "boost" && prev && prev.phase !== "lobby") put(); // the card arrives over the screen that is there
    else if (sceneOf(prev) !== sceneOf(v) && !(v && prev && (viewMode(v) === "picker" || (viewMode(v) === "cup" && viewMode(prev) === "cup" && v.phase !== "lobby" && prev.phase !== "lobby")))) vt(put);
    else put();
  }, []);

  const connect = useCallback((code: string, key: string) => {
    setOpen(null);
    conn.current?.close();
    hallBus.clear();
    conn.current = new Conn({
      url: () => `/ws/${code}?role=host&key=${key}`,
      onFirstFail: (why) => {
        if (why === "overloaded") setErr("net.overloaded"); // the room is still there: a reload finds it again
        else { forget(code); setNote("room.over"); }
        setBusy(false);
        show(null);
      },
      onStatus: (st) => setDown((d) => (st === "open" ? null : st === "overloaded" || d === "net.overloaded" ? "net.overloaded" : "net.reconnecting")),
      onOpen: () => { fresh.current = true; },
      onMsg: (m: Msg) => {
        if (m.t === "host" && (m.view as AnyHostView).shut) { // closed in another tab
          conn.current?.close();
          forget(code);
          setDown(null);
          setNote("room.over");
          show(null);
        } else if (m.t === "host") {
          setBusy(false);
          const p = pressed.current, again = fresh.current && p && p.at === spot(m.view as AnyHostView) && Date.now() - p.t < AGAIN_MS;
          if (fresh.current || (p && p.at !== spot(m.view as AnyHostView))) pressed.current = null;
          fresh.current = false;
          if (again) conn.current?.send(p.c);
          strideBus.view();
          teaBus.view();
          show(m.view as AnyHostView);
          setSlow(Number(m.slow ?? 0));
          setProg(null);
        } else if (m.t === "error") lost.current?.(); // the quiz of the next game is gone
        else if (m.t === "go" || m.t === "emote") hallBus.push(m as unknown as HallMsg);
        else if (m.t === "shop") teaBus.push(m as unknown as TeaMsg);
        else if (m.t === "rope") ropeBus.push(m as unknown as RopeMsg);
        else if (m.t === "stride") strideBus.push(m as unknown as Stride);
        else if (m.t === "places") hallBus.places(m.at as Parameters<typeof hallBus.places>[0]);
        else if (m.t === "progress") setProg({ answered: m.answered as number, connected: m.connected as number });
      },
    });
  }, [show]);

  useEffect(() => {
    const r = current();
    if (r) connect(r.code, r.hostKey);
    return () => conn.current?.close();
  }, [connect]);
  // the room's alarm may fail (a daily limit, a restart): a tap on the shoulder makes it do what is due; not due = nothing happens
  const moving = !!view && movesOn(view);
  useEffect(() => {
    if (!moving) return;
    const id = setInterval(() => { conn.current?.probe(); conn.current?.send({ t: "flush" }); }, NUDGE_MS);
    return () => clearInterval(id);
  }, [view, moving]);
  useEffect(() => {
    if (view) return;
    let dead = false;
    const look = () => { if (document.visibilityState === "visible" && !current()) void leftOpen().then((r) => !dead && !current() && setOpen(r)); };
    look();
    document.addEventListener("visibilitychange", look); // it may have ended meanwhile
    return () => { dead = true; document.removeEventListener("visibilitychange", look); };
  }, [!view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!note) return;
    const id = setTimeout(() => setNote(null), 6000);
    return () => clearTimeout(id);
  }, [note]);

  const create = async (mode: ModeId = "classic", quizId?: string) => {
    setBusy(true);
    setErr(null);
    try {
      const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...(mode === "classic" ? {} : { mode }), ...(quizId ? { quizId } : {}), settings: setsOf(mode) }) });
      if (res.status === 503) throw new Error("net.overloaded");
      if (res.status === 429) throw new Error("net.tooMany");
      if (!res.ok) throw new Error("host.errCreate");
      const r = (await res.json()) as Room;
      enter({ code: r.code, hostKey: r.hostKey, quizId });
      if (modeOf(mode)?.needsQuiz) markPlayed(quizId ?? "", mode);
      connect(r.code, r.hostKey); // `busy` ends with the first view
    } catch (e) {
      const m = (e as Error).message;
      setErr(m.startsWith("net.") ? m : "host.errCreate");
      setBusy(false);
    }
  };
  // "Bắt đầu" shows the name of the quiz first; the game begins when it has been read, or at a second press
  const [title, setTitle] = useState<{ name: string; n: number } | null>(null), titled = useRef(0);
  const inLobby = view?.phase === "lobby";
  useEffect(() => { if (!inLobby) { clearTimeout(titled.current); titled.current = 0; setTitle(null); } }, [inLobby]);
  const cmd = useCallback((c: object) => {
    const v = latest.current;
    const tell = () => {
      const at = latest.current;
      if (at && AGAIN.has((c as { t: string }).t)) pressed.current = { c, at: spot(at), t: Date.now() };
      conn.current?.send(c);
      conn.current?.probe();
    };
    if ((c as { t?: string }).t === "start" && v?.phase === "lobby" && "title" in v && v.title && level() !== "off") {
      const go = () => { titled.current = -1; tell(); setTimeout(() => { if (latest.current?.phase === "lobby") { titled.current = 0; setTitle(null); } }, 2500); };
      if (titled.current < 0) return;
      if (titled.current) { clearTimeout(titled.current); return go(); }
      setTitle({ name: v.title, n: "total" in v ? v.total : 0 });
      titled.current = window.setTimeout(go, TITLE_MS);
      return;
    }
    if (latest.current) keepSets(viewMode(latest.current), c);
    tell();
  }, []);
  const leave = () => {
    conn.current?.close();
    const r = current();
    if (r) end(r);
    setPage({ p: "home" });
    setOther(null);
    setMenu(false);
    setDown(null);
    show(null);
  };
  /** Same room, next game (modes.md). Without an answer the room stays as it is: a new one would leave the class behind. */
  const next = (mode: ModeId, quizId?: string, pick?: Parameters<PickGame>[2]) => {
    const r = current();
    const same = quizId === undefined || quizId === (r?.quizId ?? "");
    const kept = setsOf(mode);
    // teams made by hand need everybody on their own phone
    const settings = { ...kept, ...pick?.settings, ...(pick?.teams ? { device: "person" } : {}) };
    setBusy(true);
    cmd({ t: "switch", mode, ...(same ? {} : { quizId: quizId || "sample" }), ...pick, settings });
    markPlayed(quizId ?? r?.quizId ?? "", mode);
    if (quizId !== undefined) setOther((d) => (d && d.id === quizId ? d : null));
    if (r && quizId !== undefined) enter({ ...r, quizId: quizId || undefined });
    const check = () => {
      clearTimeout(timer);
      lost.current = null;
      setBusy(false);
      if (!latest.current || (latest.current.phase === "lobby" && viewMode(latest.current) === mode)) return; // left meanwhile, or there
      if (r && current()?.code === r.code) enter(r);
      setNote("roster.failed");
    };
    const timer = setTimeout(check, SWITCH_MS);
    lost.current = check;
  };
  const [keep, setKeep] = useState<Picked | null>(null);
  const [kept, setKept] = useState(0);
  const chosen = useMemo(() => picked(current()?.quizId), [view?.code, view?.phase, kept]); // eslint-disable-line react-hooks/exhaustive-deps
  const query = useSearch();
  const shelf = !view && page.p === "home" && new URLSearchParams(query).has("questions"), sets = !view && page.p === "home" && new URLSearchParams(query).has("library");
  const disc = other ?? itemOf(current()?.quizId ?? "");
  const toNextUp = () => vt(() => setPage({ p: "next" })), toDiscs = () => vt(() => setPage({ p: "quiz" }));
  const over = view && OVER.has(view.phase);
  const under = useUnder(view && "boost" in view ? (view as QuizView) : null, now);
  const inRoom = view && !((over || viewMode(view) === "hall") && page.p !== "home");
  useTheme(inRoom ? ("theme" in view ? view.theme : null) : page.p === "mode" ? page.quiz.theme : page.p === "next" ? disc.theme : null);

  let body: ReactNode, strip: ReactNode = null;
  if (inRoom) {
    const Screen = SCREENS[viewMode(view)];
    body = Screen ? (
      <Suspense fallback={null}><Screen v={view} cmd={cmd} now={now} onNew={leave} quizId={modeOf(viewMode(view))?.group === "tool" ? disc.id : current()?.quizId ?? ""} onGame={next} onNext={toNextUp}
        onAgain={() => next(viewMode(view))} onMode={toNextUp} onQuiz={toDiscs} onKeep={chosen && (() => setKeep(chosen))} /></Suspense>
    ) : (
      <>
        <Game view={under!} prog={prog} cmd={cmd} now={now} busy={busy} scale={prefs.textScale} onAgain={() => next(viewMode(view))}
          onMode={toNextUp} onQuiz={toDiscs} onHome={leave} onKeep={chosen && (() => setKeep(chosen))} />
        <BoostLayer view={view as QuizView} now={now} card={(x, at) => <Boost x={x} at={at} />} />
      </>
    );
    if (view.phase !== "lobby") strip = <><b style={{ viewTransitionName: "code" }} aria-label={`${t("join.codeLabel")} ${view.code}`}>{view.code}</b>{view.locked && <Icon n="lock" />}<span data-wide>{location.host}</span></>;
  } else if (page.p === "mode") {
    const quiz = page.quiz;
    body = <Chooser quiz={quiz} busy={busy} err={err} onBack={() => vt(() => setPage(page.back ?? { p: "home" }))} onMode={(m) => void create(m, quiz.id || undefined)} />;
  } else if (page.p === "next" && view) {
    body = <NextUp quiz={disc} busy={busy} onBack={() => vt(() => setPage({ p: "home" }))} onChange={toDiscs}
      // a tool plays no quiz: the disc stays in. The hall from the hall is just going back to it
      onMode={(m) => (m === "hall" && viewMode(view) === "hall" ? vt(() => setPage({ p: "home" })) : next(m, modeOf(m)?.needsQuiz ? disc.id : undefined))} />;
  } else if (page.p === "quiz" && view) {
    body = <QuizPicker busy={busy} onBack={toNextUp} onPick={(x) => { setOther(x); toNextUp(); }} />;
  } else if (sets) {
    body = <Suspense fallback={null}><Sets busy={busy} onOpen={(quiz) => { setErr(null); vt(() => setPage({ p: "mode", quiz, back: page })); }} /></Suspense>;
  } else if (shelf || (page.p === "library" && view)) {
    const back = page.p === "library" ? page.back : null;
    body = <Suspense fallback={null}><QuestionLibrary busy={busy} onBack={() => (back ? vt(() => setPage(back)) : go("/host"))}
      onPlay={(quiz) => { setErr(null); if (view) { setOther(quiz); toNextUp(); } else vt(() => setPage({ p: "mode", quiz, back: page })); }} /></Suspense>;
  } else {
    body = <Home busy={busy} err={err} onQuiz={(quiz) => { setErr(null); vt(() => setPage({ p: "mode", quiz })); }} onTool={(m) => void create(m)}
      top={open && <OpenRoom code={open.code} busy={busy} onBack={() => { setBusy(true); enter(open); connect(open.code, open.hostKey); }} onEnd={() => { end(open); setOpen(null); }} />} />;
  }

  // everybody who can be on screen: players, watchers, and names without a phone in the teams
  const seen = view ? [...view.players, ...("watchers" in view ? view.watchers : []), ...("cfg" in view && "teams" in view ? view.teams.flatMap((x) => ("members" in x ? x.members : [])) : [])] : [];
  const looks = seen.map((p) => `${p.id}:${p.avatar}`).join();
  const codes = useMemo(() => new Map(seen.map((p) => [p.id, p.avatar])), [looks]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <Codes.Provider value={codes}>
    <Shell waits={!!view && view.phase !== "lobby" && !movesOn(view)} strip={strip} menuOpen={menu} onMenu={setMenu} menuLabel={view ? t("settings.menu") : t("settings.title")}
      leave={view && <Leave ask={view.players.length > 0} onLeave={leave} />}
      music={view && <Suspense fallback={null}><Music view={view} now={now} live={!down} /></Suspense>}
      menu={<>{view && <RoomMenu v={view} cmd={cmd} onClose={() => setMenu(false)} />}<Prefs prefs={prefs} set={setPrefs} />{view && <LineNote v={view} slow={slow} conn={conn.current} />}</>}>
      {(down && view) || note ? <div className={s.banner} role="status">{down && view ? <><Icon n="offline" />{t(down)}</> : t(note!)}</div> : null}
      {body}
      {inRoom && pausedAt(view) !== null && HALTS.has(viewMode(view)) && <div className={s.halt} data-testid="paused" role="status"><span>{t("tug.paused")}</span></div>}
      {title && <QuizTitle {...title} />}
      {keep && <Suspense fallback={null}><KeepSheet item={keep} onClose={(done) => { setKeep(null); if (done) { setKept((n) => n + 1); setNote("editor.saved"); } }} /></Suspense>}
    </Shell>
    </Codes.Provider>
  );
}

/** Phases that end by themselves. In all others the class waits for the host. */
const MOVES = new Set(["intro", "ready", "open", "closed", "hiding", "seeking", "wait", "enter", "turn", "result", "tie", "advance", "setup", "closing"]);
const movesOn = (v: AnyHostView) => {
  if (pausedAt(v) !== null) return false;
  if (!MOVES.has(v.phase) || ["poll", "wall"].includes(viewMode(v))) return false;
  const st = (v as { settings?: { introMs?: number; closedMs?: number } }).settings;
  if (v.phase === "closed" && "question" in v && v.question?.type === "song") return true; // the music goes out, then the answer
  return !(v.phase === "intro" && st?.introMs === 0) && !(v.phase === "closed" && st?.closedMs === 0);
};
/** the moment the host stopped the clock (modes with a clock), or null */
const pausedAt = (v: AnyHostView): number | null => (v as { pausedAt?: number | null }).pausedAt ?? null;
/** modes whose picture is stopped from here; the others stop their own */
const HALTS = new Set<string>(["classic", "team", "picker"]);
/** ms without a word from the room in such a phase after which the projector asks it to look at its clock */
const NUDGE_MS = 4000;
/** a press the room may not have heard is sent again over the new line, if the game still stands where it was (its clock may have moved: the room holds it while the projector is away) */
const AGAIN_MS = 20_000;
const AGAIN = new Set(["start", "next", "endQuestion", "pause"]);
const spot = (v: AnyHostView) => { const x = v as { qi?: number; cur?: unknown }; return JSON.stringify([v.code, v.phase, x.qi, x.cur, pausedAt(v) !== null]); };

/** the name of the quiz before its first question */
const TITLE_MS = 2600;
function QuizTitle({ name, n }: { name: string; n: number }) {
  return (
    <div className={`${s.quizTitle} gr`} data-testid="quiz-title" role="status">
      <h1 className="x" style={{ "--len": Math.max(12, name.length) } as CSSProperties}>{name}</h1>
      {n > 0 && <p>{t("title.count", { n })}</p>}
    </div>
  );
}

/** Lobby, board and end of the modes that share the question flow. */
function ModeScreen({ v, cmd, now, rope }: { v: QuizView; cmd: (c: object) => void; now: () => number; /** the end of a tug: stop it, and what it hands over */ rope?: { stop: boolean; onEnd: (p: Print[]) => void } }) {
  const mode = viewMode(v);
  // one picture from "ready" to the winner
  if (mode === "tug" && (v.phase === "intro" || v.phase === "open" || v.phase === "podium")) return <TugStage v={v as TugHostView} now={now} end={rope} />;
  if (v.phase === "lobby") {
    if (mode === "team" || mode === "tug") return <TeamLobby v={v as TeamHostView | TugHostView} cmd={cmd} />;
    if (mode === "race") return <RaceLobby v={v as RaceHostView} cmd={cmd} />;
    return <Lobby v={v} cmd={cmd} />;
  }
  if (mode === "race" && (v.phase === "intro" || v.phase === "open")) return <RaceStage v={v as RaceHostView} now={now} />;
  if (v.phase === "board") {
    if (mode === "team") return <TeamBoard v={v as TeamHostView} />;
    return <Board v={v} />;
  }
  return null;
}

/** the song once more, at the answer; Space stays "next" */
function Encore() {
  const { on } = useReplay(), why = useWhy();
  return <Sec play disabled={!!why && !on} onClick={() => { (document.activeElement as HTMLElement | null)?.blur(); setReplay(!on); }}>{t(on ? "song.stop" : "song.again")}</Sec>;
}
/** the question goes on without its song; the host reads why */
function NoSound() {
  const why = useWhy();
  return why && <div className={s.banner} role="status" data-testid="song-why">{t(why)}</div>;
}

/** the last pull of the rope and the cheer after it */
const ROPE_MS = 7600, ROPE_STILL_MS = 2600;
const OVER: ReadonlySet<string> = new Set(["podium", "awards", "ended"]);
/** longest wait for a scene that does not come */
const LATE_MS = 9000;
interface GameProps { view: QuizView; prog: { answered: number; connected: number } | null; cmd: (c: object) => void; now: () => number; scale: number; busy: boolean; onAgain: () => void; onMode: () => void; onQuiz: () => void; onHome: () => void; /** the game was a selection from the library, not a saved quiz */ onKeep?: () => void }

function Game({ view: v, prog, cmd, now, scale, busy, onAgain, onMode, onQuiz, onHome, onKeep }: GameProps) {
  const q = v.question;
  const [, setTick] = useState(0);
  useEffect(() => {
    if (v.phase !== "open") return;
    const id = setInterval(() => setTick((x) => x + 1), 250);
    return () => clearInterval(id);
  }, [v.phase]);
  useEffect(() => {
    if (v.phase === "lobby") { void import("../net/math"); void loadGsap(); warm3D(viewMode(v)); if ("mode" in v) void EXTRA[v.mode]?.load(); } // prefetch while players join
  }, [v.phase]);
  // a rare moment has the screen first; Space or a few seconds lead on to the board
  const rare = v.phase === "board" && v.moment?.rare ? `${v.code}:${v.qi}` : "";
  const [told, setTold] = useState("");
  const toBoard = useCallback(() => void vt(() => {
    setTold(rare);
    playBoardCues(v);
  }), [rare, v]);
  // the film after the last question; a page opened when the game was already over goes straight to the prints on the table
  const over = OVER.has(v.phase), opened = useRef(over ? v.code + v.qi : "");
  const past = useRef<Past>([]);
  const prints = useRef<Print[] | null>(null);
  /** wait = nothing yet (a tug: the last pull), on = the film, froze / done = the table, with or without the last picture freezing first */
  const [film, setFilm] = useState<"wait" | "on" | "froze" | "done">("wait");
  const [stop, setStop] = useState(false);
  useEffect(() => {
    if (v.phase === "lobby") { past.current = []; opened.current = ""; prints.current = null; setFilm("wait"); setStop(false); }
    if (v.phase === "board") remember(past.current, v);
  }, [v.phase, v.qi]); // eslint-disable-line react-hooks/exhaustive-deps
  const isTug = viewMode(v) === "tug", fresh = over && opened.current !== v.code + v.qi && film !== "done" && film !== "froze";
  const rope = fresh && isTug, ending = fresh && !isTug && canFilm();
  const story = useMemo(() => (over ? storyOf(v, past.current) : null), [over, v.code, v.qi]); // eslint-disable-line react-hooks/exhaustive-deps
  const [seen, setSeen] = useState(false);
  // what is timed waits for its scene; never forever
  const stands = seen || !can3D();
  const take = useCallback((p: Print[]) => { prints.current = p; }, []);
  /** the last picture freezes: no transition, it is the same picture */
  const settle = useCallback((end: boolean) => (end && prints.current ? setFilm("froze") : void vt(() => setFilm("done"))), []);
  const ropeEnd = useMemo(() => ({ stop, onEnd: (p: Print[]) => { take(p); settle(true); } }), [stop, take, settle]);
  useEffect(() => {
    if (!rope) return;
    const id = setTimeout(() => settle(false), canFilm() ? (stands ? ROPE_MS : ROPE_MS + LATE_MS) : ROPE_STILL_MS);
    return () => clearTimeout(id);
  }, [rope, settle, stands]);
  const guard = useRef({ at: 0, slipped: false }), rolling = !!story && ending;
  useEffect(() => { if (rolling) guard.current = { at: performance.now(), slipped: false }; }, [rolling]);
  const skip = () => {
    const g = guard.current;
    if (!g.slipped && performance.now() - g.at < GUARD_MS) g.slipped = true;
    else settle(false);
  };
  // phones say their place once the prints lie still
  const still = useCallback(() => cmd({ t: "told" }), [cmd]);
  const missing = missingPlayers(viewMode(v), v.players.length);
  const teams = "teams" in v && missingTeams(v.teams) > 0;
  const tug = viewMode(v) === "tug" ? (v as TugHostView) : null;
  const race = viewMode(v) === "race" ? (v as RaceHostView) : null;
  const left = v.songs ? t("song.left", { n: v.songs }) : "";
  const need = v.songs && !v.total ? <Need text={t("song.only")} /> : (tug || race) && !v.total ? <Need text={t("tug.noQuestions")} /> : missing > 0 ? (v.players.length > 0 ? <Need n={missing} /> : null) : race && !race.line.length ? <Need text={t("race.none")} /> : teams ? <Need teams /> : null;
  const screen = <LiveSeen.Provider value={setSeen}><Suspense fallback={null}><ModeScreen v={v} cmd={cmd} now={now} rope={ropeEnd} /></Suspense></LiveSeen.Provider>;
  const msLeft = Math.max(0, v.closesAt - now());
  const clock = { at: v.pausedAt, set: (on: boolean) => cmd({ t: "pause", on }) };
  // a step that ends by itself can be stopped
  const clocked = v.pausedAt !== null || v.phase === "boost" || (q?.type !== "info" && movesOn(v));
  const next = <Ctl pause={clocked && clock} primary={{ label: t("q.hostNext"), onClick: () => cmd({ t: "next" }) }} />;
  if (v.phase === "lobby")
    return (
      <>
        {screen}
        <Ctl primary={{ label: t(race ? "race.start" : "lobby.hostStart"), onClick: () => cmd({ t: "start" }), disabled: missing > 0 || !!need }}><Invite code={v.code} />{need ?? (left && <Need text={left} />)}</Ctl>
      </>
    );
  if (tug && (v.phase === "intro" || v.phase === "open"))
    return <>{screen}<Ctl pause={clock}><Suspense fallback={null}><TugCamera /></Suspense><Sec play onClick={() => cmd({ t: "endQuestion" })}>{t("tug.stop")}</Sec></Ctl></>;
  if (race && (v.phase === "intro" || v.phase === "open"))
    return <>{screen}<Ctl pause={clock}>{/* its own boundary: a bar that waits for a chunk would take the whole page with it */}<Suspense fallback={null}><RaceCamera /></Suspense><Sec play onClick={() => cmd({ t: "endQuestion" })}>{t("race.stop")}</Sec></Ctl></>;
  if (q && (v.phase === "intro" || v.phase === "open" || v.phase === "closed" || v.phase === "reveal"))
    return (
      <>
        <Question key={q.qid} v={v} left={Math.ceil(msLeft / 1000)} answered={prog?.answered ?? v.answered} connected={prog?.connected ?? v.connected} scale={scale} now={now} />
        {q.type === "song" && v.phase !== "closed" && <NoSound />}
        {v.phase === "open" && q.type !== "info" ? <Ctl pause={clock} primary={{ label: t("q.hostEndQuestion"), onClick: () => cmd({ t: "endQuestion" }) }} /> : q.type === "song" && v.phase === "reveal" ? <Ctl pause={clocked && clock} primary={{ label: t("q.hostNext"), onClick: () => cmd({ t: "next" }) }}><Encore /></Ctl>
          : v.phase !== "closed" || (v.settings.closedMs === 0 && q.type !== "song") ? next : <Ctl pause={clock} />}
      </>
    );
  if (v.phase === "boost") return <><Stage fluid>{null}</Stage>{next}</>;
  if (v.phase === "explain") return <><Explain v={v} />{next}</>;
  if (rare && told !== rare)
    return <><Hushed by="rare" /><Rare key={rare} v={v} m={v.moment!} onDone={toBoard} /><Ctl primary={{ label: t("q.hostNext"), onClick: toBoard }} /></>;
  if (v.phase === "board") return <>{screen}{next}</>;
  // a second press never waits: the scene hands over what it has
  if (rope) return <>{screen}<Ctl primary={{ label: t("film.skip"), onClick: () => (canFilm() && seen && !stop ? setStop(true) : settle(false)) }} /></>;
  if (story && ending) return <><Hushed by="film" /><Film story={story} all={v.players} onPrints={take} onDone={settle} /><Ctl primary={{ label: t("film.skip"), onClick: skip }} /></>;
  if (!story) return null;
  return <Table key={v.code + v.qi} v={v} story={story} prints={prints.current} frozen={film === "froze"} onStill={still} onAwards={() => v.phase === "podium" && cmd({ t: "next" })}
    ways={race && [[t("race.next"), () => cmd({ t: "raceAgain", ids: draw(race, race.line.length < 8 ? Math.max(race.line.length, Math.min(8, v.players.length)) : 8) })], [t("race.again"), () => cmd({ t: "raceAgain", ids: race.line })]]}
    busy={busy} onAgain={onAgain} onHome={onHome} onMode={onMode} onQuiz={onQuiz} onKeep={onKeep} />;
}
