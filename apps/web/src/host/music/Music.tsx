/** Button and small panel for music, in the bar of the projector; also runs both players. Loaded when there is a room. */
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { AnyHostView } from "@harre/core";
import { t, type TextKey } from "../../text/t";
import { onSound, setSound, soundPrefs, useSound } from "../../sound/prefs";
import { viewMode } from "../modes";
import { Switch } from "../shell/Menu";
import { bed } from "./bed";
import { musicBus } from "./bus";
import { current, onSounding, own, ownBusy, skip, sounding } from "./own";
import { musicPrefs, onMusic, setMusic, WHEN, whenOf, type When } from "./prefs";
import { question, questionBusy } from "./question";
import { onHeard } from "./heard";
import { onSongFile, song as playSong } from "./song";
import { add, onSongs, remove, songs } from "./songs";
import { hushed, onHush } from "./stage";
import s from "./music.module.css";

/** same grid and stroke as ui/Icon; here, because that file is part of the phone too */
const P = {
  note: "M9 18V6l11-2v12M9 18a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20 16a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0z",
  play: "M7 4.5v15l12-7.5z",
  pause: "M8 5v14M16 5v14",
  next: "M5 5l9 7-9 7zM19 5v14",
  plus: "M12 5v14M5 12h14",
  trash: "M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5",
};
const Ic = ({ n }: { n: keyof typeof P }) => <svg width={22} height={22} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={P[n]} /></svg>;
const NAMES: Record<When, TextKey> = { lobby: "music.lobby", tug: "mode.tug.name", board: "music.board", tools: "music.tools" };

/** untouched for this long: the panel closes, the button fades */
const IDLE = 3000;
/** px around the button that count as near */
const NEAR = 110;

function useAwake(box: React.RefObject<HTMLElement | null>): [boolean, () => void] {
  const [awake, setAwake] = useState(true);
  const timer = useRef(0);
  const wake = useCallback(() => {
    setAwake(true);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setAwake(false), IDLE);
  }, []);
  useEffect(() => {
    wake();
    const near = (e: PointerEvent) => {
      const el = box.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      if ((e.target instanceof Node && el.contains(e.target)) || (e.clientX > r.left - NEAR && e.clientX < r.right + NEAR && e.clientY > r.top - NEAR && e.clientY < r.bottom + NEAR)) wake();
    };
    addEventListener("pointermove", near, { passive: true });
    addEventListener("pointerdown", near, { passive: true });
    return () => { removeEventListener("pointermove", near); removeEventListener("pointerdown", near); clearTimeout(timer.current); };
  }, [box, wake]);
  return [awake, wake];
}

/** somebody has the floor in the seated hall */
const spoken = (v: AnyHostView) => { const h = "hall" in v ? v.hall : undefined; return !!h?.seated && h.speakers.length > 0; };

/** Runs the players: on every change, and four times a second while a question is open. */
function usePlayers(view: AnyHostView, now: () => number, live: boolean) {
  const at = useRef({ view, now, live });
  at.current = { view, now, live };
  const run = useCallback(() => {
    const { view: v, now, live } = at.current;
    const when = whenOf(v), p = musicPrefs();
    const want = !!when && p.when[when] && !p.paused && p.volume > 0 && soundPrefs().on && !document.hidden;
    if (!want) own(false, false, 0);
    question(v, now, live, ownBusy());
    playSong(v, now);
    bed(v, now, live, want && !!current());
    if (want) own(true, spoken(v) || !!hushed(), questionBusy());
  }, []);
  useEffect(run, [view, live, run]);
  useEffect(() => {
    const off = [onMusic(run), onSound(run), onSongs(run), onHush(run), onHeard(() => void Promise.resolve().then(run))];
    onSongFile(run);
    const ctx = musicBus()?.ctx;
    ctx?.addEventListener("statechange", run);
    document.addEventListener("visibilitychange", run);
    return () => {
      off.forEach((f) => f());
      ctx?.removeEventListener("statechange", run);
      document.removeEventListener("visibilitychange", run);
      own(false, false, 0);
      question(null, Date.now, false, 0);
      onSongFile(null);
      playSong(null, Date.now);
      bed(null, Date.now, false, false);
    };
  }, [run]);
  const open = view.phase === "open";
  useEffect(() => {
    if (!open) return;
    const id = setInterval(run, 250);
    return () => clearInterval(id);
  }, [open, run]);
}

function Volume({ value, label, off, onChange }: { value: number; label: string; off?: boolean; onChange: (v: number) => void }) {
  return <input type="range" min="0" max="1" step="0.05" value={value} aria-label={label} disabled={off} onChange={(e) => onChange(Number(e.target.value))} />;
}

export default function Music({ view, now, live }: { view: AnyHostView; now: () => number; live: boolean }) {
  usePlayers(view, now, live);
  const p = useSyncExternalStore(onMusic, musicPrefs), list = useSyncExternalStore(onSongs, songs);
  const heard = useSyncExternalStore(onSounding, sounding), hush = useSyncExternalStore(onHush, hushed);
  const [sound] = useSound();
  const box = useRef<HTMLDivElement>(null), file = useRef<HTMLInputElement>(null);
  const [awake, wake] = useAwake(box);
  const [open, setOpen] = useState(false);
  const [bad, setBad] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const close = useCallback(() => {
    if (box.current?.contains(document.activeElement)) (document.activeElement as HTMLElement).blur(); // Space is the "next" of the remote again
    setOpen(false);
    setBad(null);
  }, []);
  const gone = hush === "film" || (viewMode(view) === "cup" && view.phase !== "lobby" && view.phase !== "podium" && view.phase !== "ended");
  useEffect(() => { if (!awake && !busy) close(); }, [awake, busy, close]);
  useEffect(() => { if (gone) close(); }, [gone, close]);
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    const away = (e: PointerEvent) => !box.current?.contains(e.target as Node) && close();
    addEventListener("keydown", esc);
    addEventListener("pointerdown", away);
    return () => { removeEventListener("keydown", esc); removeEventListener("pointerdown", away); };
  }, [open, close]);

  const song = current(), plays = !!song && !p.paused && sound.on;
  const toggle = () => { if (plays) return setMusic({ paused: true }); setSound({ on: true }); setMusic({ paused: false }); };
  const take = async (files: File[]) => {
    if (!files.length) return;
    setBusy(true);
    setBad(null);
    let first = true;
    // the first of the new files is the one the host wants to hear
    const no = await add(files, (x) => { if (first) setMusic({ song: x.id, paused: false }); first = false; });
    setBusy(false);
    if (no.length) { setBad(no[0]!); setOpen(true); }
    wake();
  };
  const drop = () => { if (song) { if (list.length > 1) skip(); remove(song.id); } };

  return (
    <div ref={box} className={s.music} hidden={gone} data-awake={awake || open || undefined} onFocus={wake} onKeyDown={wake} onInput={wake}>
      <button type="button" className={s.btn} aria-expanded={open} aria-label={t("music.title")} data-heard={heard || undefined} onClick={() => (open ? close() : setOpen(true))}>
        {heard ? <span className={s.bars} aria-hidden="true"><i /><i /><i /></span> : <Ic n="note" />}
      </button>
      <input ref={file} type="file" hidden multiple accept="audio/*,.mp3,.m4a,.ogg,.wav" data-testid="music-file" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {open && (
        <div className={s.panel} data-panel role="dialog" aria-label={t("music.title")}>
          {song ? (
            <>
              <p className={s.name} data-testid="music-name">{song.name}</p>
              <div className={s.row}>
                <button type="button" data-main aria-label={t(plays ? "music.pause" : "music.play")} onClick={toggle}><Ic n={plays ? "pause" : "play"} /></button>
                {list.length > 1 && <button type="button" aria-label={t("music.next")} onClick={skip}><Ic n="next" /></button>}
                <Volume value={p.volume} label={t("settings.volume")} onChange={(volume) => setMusic({ volume })} />
                <button type="button" aria-label={t("music.add")} disabled={busy} onClick={() => file.current?.click()}><Ic n="plus" /></button>
                <button type="button" aria-label={t("music.remove")} onClick={drop}><Ic n="trash" /></button>
              </div>
              <Switch label={t("music.loop")} on={p.loop} onChange={(loop) => setMusic({ loop })} />
              <fieldset className={s.when}>
                <legend>{t("music.when")}</legend>
                {WHEN.map((w) => <label key={w}><input type="checkbox" checked={p.when[w]} onChange={(e) => setMusic({ when: { ...p.when, [w]: e.target.checked } })} /><span>{t(NAMES[w])}</span></label>)}
              </fieldset>
            </>
          ) : <button type="button" className={s.pick} disabled={busy} onClick={() => file.current?.click()}><Ic n="plus" />{t("music.add")}</button>}
          {bad && <p className={s.bad} role="alert">{t("music.bad", { name: bad })}</p>}
          <div className={s.q}>
            <Switch label={t("music.question")} on={p.q} onChange={(q) => setMusic({ q })} />
            <Volume value={p.qVolume} label={`${t("music.question")}: ${t("settings.volume")}`} off={!p.q} onChange={(qVolume) => setMusic({ qVolume })} />
          </div>
        </div>
      )}
    </div>
  );
}
