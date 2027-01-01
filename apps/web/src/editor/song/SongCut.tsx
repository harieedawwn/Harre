/** Cutting the song of a "Đoán nhạc" question: the whole file, its start enlarged, the length. What leaves the computer is the cut. */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent, type ReactNode } from "react";
import { TIMES } from "@harre/core";
import { formatStart, parseStart } from "@harre/core/quiz/song.js";
import { BARS, setPeaks } from "../../host/music/heard";
import { CUT_SKIP, decodeSound, peaksOf } from "../../sound/music/cut";
import { t } from "../../text/t";
import { cutSong, fitLength, fitStart, lengths, readSong, type SongError } from "./cut";
import s from "./song.module.css";

/** A chosen file stays in the page until the editor closes, so that the window can still be moved. */
export interface Source { file: File; start: number; /** start and length of the cut the question has */ cut?: string; n?: number }
interface Props {
  source: Source | undefined;
  /** the cut the question has, its path and length */
  audio: Blob | null;
  path: string | null;
  ms: number;
  onCut: (source: Source, cut: { path: string; blob: Blob; timeMs: number }) => void;
  /** +1 when a cut is due, −1 when it is there */
  onBusy: (d: 1 | -1) => void;
  children: ReactNode;
}
/** seconds the enlarged picture shows, half of them before the start */
const NEAR = 6;
/** a pointer that moved less than this has clicked, px */
const CLICK = 4;

export default function SongCut({ source, audio, path, ms, onCut, onBusy, children }: Props) {
  const [buf, setBuf] = useState<AudioBuffer | null>(null);
  const [saved, setSaved] = useState<AudioBuffer | null>(null);
  const [err, setErr] = useState<SongError | null>(null);
  const [start, setStart] = useState(0);
  const [len, setLen] = useState(ms / 1000);
  /** while the window is dragged: where the enlarged picture stood */
  const [held, setHeld] = useState<number | null>(null);
  const gone = useRef(false), cb = useRef({ onCut, onBusy });
  /** start of the window when the pointer went down */
  const start0 = useRef(0);
  cb.current = { onCut, onBusy };
  useEffect(() => { gone.current = false; return () => { gone.current = true; }; }, []);

  const file = source?.file;
  useEffect(() => {
    setBuf(null);
    setErr(null);
    if (!source || !file) return;
    let live = true;
    cb.current.onBusy(1);
    readSong(file).then(
      (b) => {
        if (!live) return;
        const n = fitLength(b, ms / 1000);
        setLen(n);
        setStart(fitStart(b, source.start, n));
        setBuf(b);
      },
      (e: Error) => { if (live) setErr(e.message as SongError); },
    ).finally(() => cb.current.onBusy(-1));
    return () => { live = false; };
  }, [file]); // eslint-disable-line react-hooks/exhaustive-deps

  // the cut follows half a second after the last change, or at once when the question is left
  useEffect(() => {
    if (!buf || !source || held !== null) return;
    source.start = start;
    const key = `${start}|${len}`;
    if (source.cut === key) return;
    let ran = false;
    const { onBusy } = cb.current;
    onBusy(1);
    const go = () => {
      ran = true;
      const n = (source.n = (source.n ?? 0) + 1);
      cutSong(buf, start, len).then(
        (c) => {
          if (source.n !== n) return;
          source.cut = key;
          setPeaks(c.path, () => peaksOf(buf, start, start + len, BARS));
          cb.current.onCut(source, { ...c, timeMs: len * 1000 });
        },
        () => setErr("errBad"),
      ).finally(() => onBusy(-1));
    };
    const tm = window.setTimeout(go, 500);
    return () => { clearTimeout(tm); if (!ran) { if (gone.current) go(); else onBusy(-1); } };
  }, [buf, source, start, len, held]);

  // a saved question: its cut alone
  useEffect(() => {
    setSaved(null);
    if (file || !audio) return;
    let live = true;
    void audio.arrayBuffer().then(decodeSound).then((b) => { if (live) { setSaved(b); if (path) setPeaks(path, () => peaksOf(b, CUT_SKIP, CUT_SKIP + ms / 1000, BARS)); } }, () => { if (live) setErr("errBad"); });
    return () => { live = false; };
  }, [file, audio, path, ms]);

  // ---------- listening ----------
  const ctx = useRef<AudioContext | null>(null), node = useRef<AudioBufferSourceNode | null>(null);
  const [play, setPlay] = useState<{ what: "start" | "end" | "at"; from: number; t0: number } | null>(null);
  const stop = useCallback(() => { const n = node.current; node.current = null; if (n) { n.onended = null; n.stop(); } setPlay(null); }, []);
  useEffect(() => () => { void ctx.current?.close(); ctx.current = null; }, []);
  useEffect(stop, [buf, saved, start, len, stop]);
  const hear = (what: "start" | "end" | "at", from: number, to: number) => {
    const b = buf ?? saved;
    stop();
    if (!b || to <= from) return;
    const c = (ctx.current ??= new AudioContext()), n = c.createBufferSource(), skip = buf ? 0 : CUT_SKIP;
    void c.resume();
    n.buffer = b;
    n.connect(c.destination);
    n.onended = () => { if (node.current === n) { node.current = null; setPlay(null); } };
    n.start(0, from + skip, to - from);
    node.current = n;
    setPlay({ what, from, t0: c.currentTime });
  };
  /** s in the file that are heard now */
  const at = () => (play && ctx.current ? play.from + Math.max(0, ctx.current.currentTime - play.t0 - (ctx.current.outputLatency || 0)) : null);

  const move = (x: number) => { if (buf) setStart(fitStart(buf, x, len)); };
  const keys = (e: KeyboardEvent) => {
    const d = { ArrowLeft: -0.1, ArrowDown: -0.1, ArrowRight: 0.1, ArrowUp: 0.1 }[e.key];
    if (!d) return;
    e.preventDefault();
    move(start + (e.shiftKey ? 10 * d : d));
  };
  const clicked = (x: number) => { const inside = x >= start && x < start + len; hear("at", Math.max(0, x), inside ? start + len : Math.min(buf!.duration, x + len)); };
  const mid = held ?? start, can = buf ? lengths(buf) : [];
  const hearBtn = (what: "start" | "end", from: number, to: number, label: string) => (
    <button type="button" aria-pressed={play?.what === what} onClick={() => (play?.what === what ? stop() : hear(what, from, to))}>{play?.what === what ? t("song.stop") : label}</button>
  );
  return (
    <div className={s.song} data-testid="song-cut" data-ready={(!!buf && source?.cut === `${start}|${len}`) || (!buf && !!saved) || undefined}>
      <div className={s.row}>
        {children}
        <span className={s.file}>{file ? (err ? "" : !buf ? t("song.reading") : source?.cut === `${start}|${len}` ? file.name : t("song.cutting")) : !audio ? t("song.pickHint") : ""}</span>
      </div>
      {err && <p className={s.bad} role="alert">{t(`song.${err}`)}</p>}
      {!buf && saved && (
        <>
          <Wave b={saved} from={CUT_SKIP} to={CUT_SKIP + ms / 1000} at={() => { const x = at(); return x === null ? null : x + CUT_SKIP; }} on={!!play} onClick={(x) => hear("at", Math.max(0, x - CUT_SKIP), ms / 1000)} />
          <div className={s.row}>{hearBtn("start", 0, ms / 1000, t("song.hearStart"))}{hearBtn("end", ms / 1000 - 3, ms / 1000, t("song.hearEnd"))}</div>
          <p className={s.note}>{t("song.saved", { n: ms / 1000 })}</p>
        </>
      )}
      {buf && (
        <>
          <div className={s.lens} role="group" aria-label={t("song.length")}>
            <span>{t("song.length")}</span>
            {TIMES.map((n) => <button key={n} type="button" aria-pressed={n === len} disabled={!can.includes(n)} onClick={() => { setLen(n); setStart(fitStart(buf, start, n)); }}>{n}</button>)}
          </div>
          <Wave b={buf} from={0} to={buf.duration} win={[start, start + len]} at={at} on={!!play} onClick={clicked} onHold={(on) => setHeld(on ? start : null)}
            onDrag={(x, dx, x0) => move(x0 < start0.current || x0 > start0.current + len ? x - len / 2 : start0.current + dx)} onGrab={() => { start0.current = start; }}
            slider={{ label: t("song.where"), value: start, max: buf.duration - len, text: formatStart(start), onKeyDown: keys }} />
          <Wave b={buf} tall from={mid - NEAR / 2} to={mid + NEAR / 2} win={[start, start + len]} at={at} on={!!play} onClick={clicked} onHold={(on) => setHeld(on ? start : null)}
            onDrag={(_, dx) => move(start0.current + dx)} onGrab={() => { start0.current = start; }} />
          <div className={s.row}>
            <label className={s.start}>{t("song.start")}<Start value={start} onChange={move} onKeyDown={keys} /></label>
            <button type="button" aria-label={t("song.back")} data-tip={t("song.shift")} onClick={(e) => move(start - (e.shiftKey ? 1 : 0.1))}>−0,1</button>
            <button type="button" aria-label={t("song.forward")} data-tip={t("song.shift")} onClick={(e) => move(start + (e.shiftKey ? 1 : 0.1))}>+0,1</button>
            {hearBtn("start", start, start + len, t("song.hearStart"))}
            {hearBtn("end", start + len - 3, start + len, t("song.hearEnd"))}
          </div>
        </>
      )}
    </div>
  );
}

/** the start as it is typed; taken over when the field is left or with Enter */
function Start({ value, onChange, onKeyDown }: { value: number; onChange: (x: number) => void; onKeyDown: (e: KeyboardEvent) => void }) {
  const [text, setText] = useState<string | null>(null);
  const done = () => { const x = text === null ? null : parseStart(text); setText(null); if (x !== null) onChange(x); };
  return (
    <input value={text ?? formatStart(value)} inputMode="decimal" data-testid="song-start" onChange={(e) => setText(e.target.value)} onBlur={done}
      onKeyDown={(e) => { if (e.key === "Enter") done(); else if (e.key === "ArrowUp" || e.key === "ArrowDown") { setText(null); onKeyDown(e); } }} />
  );
}

interface WaveProps {
  b: AudioBuffer;
  from: number;
  to: number;
  tall?: boolean;
  /** the chosen part; what is outside is dimmed */
  win?: [number, number];
  /** s heard now */
  at: () => number | null;
  on: boolean;
  onClick: (x: number) => void;
  onGrab?: () => void;
  onHold?: (on: boolean) => void;
  /** pointer at `x` s, moved by `dx` s since it went down at `x0` */
  onDrag?: (x: number, dx: number, x0: number) => void;
  slider?: { label: string; value: number; max: number; text: string; onKeyDown: (e: KeyboardEvent) => void };
}
function Wave({ b, from, to, tall, win, at, on, onClick, onGrab, onHold, onDrag, slider }: WaveProps) {
  const box = useRef<HTMLDivElement>(null), cv = useRef<HTMLCanvasElement>(null), line = useRef<HTMLElement>(null);
  const [w, setW] = useState(0);
  useLayoutEffect(() => {
    const look = () => setW(box.current!.clientWidth), o = new ResizeObserver(look);
    look();
    o.observe(box.current!);
    return () => o.disconnect();
  }, []);
  useLayoutEffect(() => {
    const c = cv.current!, r = devicePixelRatio || 1, h = c.clientHeight, n = Math.floor(w / 3);
    if (!n) return;
    c.width = w * r;
    c.height = h * r;
    const g = c.getContext("2d")!, p = peaksOf(b, from, to, n);
    g.scale(r, r);
    g.fillStyle = getComputedStyle(c).color;
    p.forEach((x, i) => { const y = Math.max(1, x * (h - 6)); g.fillRect(i * 3, (h - y) / 2, 2, y); });
  }, [b, from, to, w]);
  const pos = useRef({ at, from, to });
  pos.current = { at, from, to };
  useEffect(() => {
    if (!on) return;
    let id = 0;
    const step = () => {
      const { at, from, to } = pos.current, x = at(), el = line.current!;
      el.style.opacity = x === null || x < from || x > to ? "0" : "1";
      if (x !== null) el.style.transform = `translateX(${((x - from) / (to - from)) * box.current!.clientWidth}px)`;
      id = requestAnimationFrame(step);
    };
    step();
    return () => { cancelAnimationFrame(id); if (line.current) line.current.style.opacity = "0"; };
  }, [on]);
  /** where the pointer went down: the picture stays still while it is dragged */
  const g = useRef<{ px: number; x0: number; moved: boolean } | null>(null);
  const secs = (px: number) => (px / box.current!.clientWidth) * (to - from);
  const down = (e: PointerEvent) => {
    if (e.button) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    g.current = { px: e.clientX, x0: from + secs(e.clientX - box.current!.getBoundingClientRect().left), moved: false };
    onGrab?.();
  };
  const drag = (e: PointerEvent) => {
    const d = g.current;
    if (!d || !onDrag || (!d.moved && Math.abs(e.clientX - d.px) < CLICK)) return;
    if (!d.moved) { d.moved = true; onHold?.(true); }
    const dx = secs(e.clientX - d.px);
    onDrag(d.x0 + dx, dx, d.x0);
  };
  const up = (click: boolean) => { const d = g.current; g.current = null; if (d?.moved) onHold?.(false); else if (d && click) onClick(d.x0); };
  const pct = (x: number) => `${Math.max(0, Math.min(100, ((x - from) / (to - from)) * 100))}%`;
  return (
    <div ref={box} className={s.wave} data-tall={tall || undefined} data-drag={!!onDrag || undefined} data-testid={tall ? "song-near" : "song-all"} onPointerDown={down} onPointerMove={drag} onPointerUp={() => up(true)} onPointerCancel={() => up(false)}
      {...(slider ? { role: "slider", tabIndex: 0, "aria-label": slider.label, "aria-valuemin": 0, "aria-valuemax": slider.max, "aria-valuenow": slider.value, "aria-valuetext": slider.text, onKeyDown: slider.onKeyDown } : { "aria-hidden": true })}>
      <canvas ref={cv} />
      {win && <><i className={s.dim} style={{ left: 0, width: pct(win[0]) }} /><i className={s.dim} style={{ left: pct(win[1]), right: 0 }} /><i className={s.win} style={{ left: pct(win[0]), right: `calc(100% - ${pct(win[1])})` }} /></>}
      <i ref={line} className={s.line} />
    </div>
  );
}
