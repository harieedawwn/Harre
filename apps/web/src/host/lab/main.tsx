/** /thu: the whole app on one computer. Left the real projector page, right a real phone page, and bots as the class. */
import "../../text/host";
import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import "../../ui/plain.css";
import "../../ui/fonts-host.css";
import { t } from "../../text/t";
// words of a page nobody is linked to: vi.json travels to every phone
import words from "../../text/lab.json";
import { modeOf, MODES, type ModeId } from "../modes";
import { TEA_STATIONS, type TeaStation } from "@harre/core";
import { Auto } from "./auto";
import { Class, MAX_BOTS, type Level, type Where } from "./bots";
import s from "./lab.module.css";
import { TEST_QUIZ } from "./quiz";

const LEVELS: readonly Level[] = ["mixed", "strong", "weak", "spoil"];
/** as host/room.ts keeps them: the frame on the left shares this tab's storage */
const HERE = "harre.host.here", LAST = "harre.host.room";
const here = (): Where | null => { try { return JSON.parse(sessionStorage.getItem(HERE) ?? "null") as Where | null; } catch { return null; } };
here() && sessionStorage.removeItem(HERE);

/** /thu?auto=pha plays at once */
const asked = new URLSearchParams(location.search).get("auto") as TeaStation | null;

function Lab() {
  const phone = useRef<HTMLIFrameElement>(null), hand = useRef<Auto | null>(null), [st, setSt] = useState<TeaStation>(asked && TEA_STATIONS.includes(asked) ? asked : "pha"), [auto, setAuto] = useState(false);
  const stage = useRef<HTMLIFrameElement>(null), cls = useRef<Class | null>(null);
  const [n, setN] = useState(24), [level, setLevel] = useState<Level>("mixed");
  const [room, setRoom] = useState<Where | null>(null), [state, setState] = useState<"" | "busy" | "err">("");
  const want = useRef({ n, level });
  want.current = { n, level };
  // whatever room the projector page opens, by its own buttons or by those up here: the class goes there
  useEffect(() => {
    const id = setInterval(() => {
      const r = here(), c = cls.current;
      if (r && c?.at.code === r.code) { if (c.at.quizId !== r.quizId) c.moved(r); return; }
      if (!r && !c) return;
      c?.close();
      cls.current = null;
      setRoom(r);
      if (!r) return;
      const next = new Class(r, () => { if (cls.current === next) { cls.current = null; if (here()?.code === r.code) sessionStorage.removeItem(HERE); setRoom(null); } });
      next.level = want.current.level;
      next.size(want.current.n);
      cls.current = next;
    }, 400);
    const bye = () => cls.current?.close();
    addEventListener("pagehide", bye);
    return () => { clearInterval(id); removeEventListener("pagehide", bye); };
  }, []);
  useEffect(() => cls.current?.size(n), [n]);
  useEffect(() => { if (cls.current) cls.current.level = level; }, [level]);

  const play = async (mode: ModeId) => {
    setState("busy");
    const old = here();
    const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ mode, ...(modeOf(mode)?.needsQuiz ? { quiz: TEST_QUIZ } : {}) }) }).catch(() => null);
    if (!res?.ok) return void setState("err");
    const r = (await res.json()) as Where;
    if (old) void fetch(`/api/rooms/${old.code}/end`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ hostKey: old.hostKey }) }).catch(() => null);
    const v = JSON.stringify({ code: r.code, hostKey: r.hostKey });
    sessionStorage.setItem(HERE, v);
    localStorage.setItem(LAST, v);
    stage.current!.contentWindow!.location.reload(); // a reloaded projector page goes back into its room
    setState("");
    return r.code;
  };
  /** a hand that is already at this station goes on; another station needs a new room */
  const watch = async (station: TeaStation) => {
    setAuto(true);
    if (hand.current?.station === station && hand.current.plays()) return hand.current.set(true);
    hand.current?.stop();
    hand.current = null;
    if (want.current.n < 5) setN(5);
    const code = await play("tea");
    if (code) hand.current = new Auto(station, () => phone.current, () => (cls.current?.at.code === code ? cls.current : null)); else setAuto(false);
  };
  const mine = () => { hand.current?.set(false); setAuto(false); };
  useEffect(() => { if (asked) void watch(st); return () => hand.current?.stop(); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={s.page}>
      <header className={s.bar}>
        <h1>{words.title}</h1>
        <div className={s.group} role="group" aria-label={words.play}>
          {MODES.map((m) => <button key={m.id} type="button" disabled={state === "busy"} onClick={() => { if (hand.current) { hand.current.stop(); hand.current = null; setAuto(false); } void play(m.id); }}>{t(`mode.${m.id}.name`)}</button>)}
        </div>
        <div className={s.group}>
          <span>{words.people}</span>
          <button type="button" aria-label={words.less} disabled={!n} onClick={() => setN(Math.max(0, n - 4))}>−</button>
          <output>{n}</output>
          <button type="button" aria-label={words.more} disabled={n === MAX_BOTS} onClick={() => setN(Math.min(MAX_BOTS, n + 4))}>+</button>
          <select aria-label={words.level} value={level} onChange={(e) => setLevel(e.target.value as Level)}>{LEVELS.map((x) => <option key={x} value={x}>{words[`level.${x}`]}</option>)}</select>
          <button type="button" disabled={!room || !n} onClick={() => cls.current?.drop(5)}>{words.drop}</button>
          <button type="button" onClick={() => void stage.current?.contentDocument?.documentElement.requestFullscreen?.()}>{words.full}</button>
        </div>
        <div className={s.group}>
          <select aria-label={words["auto.station"]} value={st} onChange={(e) => { const x = e.target.value as TeaStation; setSt(x); if (auto) void watch(x); }}>{TEA_STATIONS.map((x) => <option key={x} value={x}>{t(`tea.st.${x}`)}</option>)}</select>
          <button type="button" data-testid="auto" aria-pressed={auto} disabled={state === "busy"} onClick={() => (auto ? mine() : void watch(st))}>{words[auto ? "auto.off" : "auto"]}</button>
        </div>
        <p role="status">{state && words[state]}</p>
      </header>
      <iframe ref={stage} className={s.stage} src="/host" title={words.title} allow="autoplay; fullscreen; clipboard-write" />
      <aside className={s.phone} aria-label={words.phone}>
        {room ? <iframe ref={phone} key={room.code} src={`/#${room.code}`} title={words.phone} allow="autoplay; vibrate" /> : <p>{words["phone.wait"]}</p>}
      </aside>
    </div>
  );
}
createRoot(document.getElementById("root")!).render(<Lab />);
