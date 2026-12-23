import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode, type Ref } from "react";
import s from "./base.module.css";

export const LETTERS = "ABCDEF";

/**
 * Projector canvas scaled to its box. Default: exactly 1600x900, letterboxed (scenes that place things by pixel).
 * `fluid`: at least 1600x900 and as tall or wide as the box, so 4:3 and 16:10 projectors have no dead bands; a phone held
 * upright gets a 760-wide portrait canvas (`data-portrait`). CSS reads the canvas size from --W / --H (px).
 */
export function Stage({ children, stageRef, shakeRef, bg = true, fluid = false }: { children: ReactNode; stageRef?: Ref<HTMLDivElement>; shakeRef?: Ref<HTMLDivElement>; bg?: boolean; fluid?: boolean }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [f, setF] = useState({ s: 0.5, x: 0, y: 0, w: 1600, h: 900 });
  useLayoutEffect(() => {
    const el = wrap.current!;
    const fit = () => {
      const cw = el.clientWidth, ch = el.clientHeight;
      if (!cw || !ch) return;
      let w = 1600, h = 900;
      if (fluid && cw < ch) { w = 760; h = Math.max(1000, Math.round((760 * ch) / cw)); }
      else if (fluid) { const r = cw / ch; if (r < 16 / 9) h = Math.round(1600 / r); else w = Math.min(2000, Math.round(900 * r)); }
      const k = Math.min(cw / w, ch / h);
      setF({ s: k, x: (cw - w * k) / 2, y: (ch - h * k) / 2, w, h });
    };
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    fit();
    return () => ro.disconnect();
  }, [fluid]);
  return (
    <div ref={wrap} className={`${s.frame}${bg ? " stage-bg" : ""}`}>
      <div ref={stageRef} className={s.stage} data-stage data-portrait={f.w < f.h || undefined} style={{ width: f.w, height: f.h, transform: `translate(${f.x}px,${f.y}px) scale(${f.s})`, "--W": `${f.w}px`, "--H": `${f.h}px` } as CSSProperties}>
        <div ref={shakeRef} className={s.shake}>{children}</div>
      </div>
    </div>
  );
}

/** "Câu 3 /12" header counter. Parts come from the single vi.json string split at the numbers. */
export function Counter({ word, i, of, numRef, wordRef, ofRef }: { word: string; i: number; of: string; numRef?: Ref<HTMLSpanElement>; wordRef?: Ref<HTMLSpanElement>; ofRef?: Ref<HTMLSpanElement> }) {
  return (
    <span className={s.cnt}>
      <span ref={wordRef} className={s.cw}>{word}</span>
      <span ref={numRef} data-cn className={s.cn}>{i}</span>
      <span ref={ofRef} className={s.cof}>{of}</span>
    </span>
  );
}

export function TimerTrack({ frac, low, paused }: { frac: number; low: boolean; paused: boolean }) {
  return (
    <div className={s.track} data-hd data-low={low || undefined} data-paused={paused || undefined}>
      <i style={{ "--t": Math.max(0, Math.min(1, frac)) } as CSSProperties} />
    </div>
  );
}

export function Header({ children }: { children: ReactNode }) {
  return <div className={s.hd}>{children}</div>;
}
export function Timer({ value, low, timerRef }: { value: number; low: boolean; timerRef?: Ref<HTMLSpanElement> }) {
  return <span ref={timerRef} className={s.tm} data-low={low || undefined}>{value}</span>;
}
export function Answered({ html }: { html: ReactNode }) {
  return <span className={s.ans}>{html}</span>;
}

export interface TileProps {
  i: number;
  children: ReactNode;
  lit?: boolean;
  out?: boolean;
  win?: boolean;
  rv?: boolean;
  tag?: string;
  count?: number;
  p?: number;
  extra?: ReactNode;
}
/** Host answer tile. `data-lit` is also set directly by the GSAP intro timeline (React never owns that attribute while animating). */
export function Tile({ i, children, lit, out, win, rv, tag, count, p = 0, extra }: TileProps) {
  return (
    <div className={s.tile} data-i={i} data-tile data-lit={lit || undefined} data-out={out || undefined} data-win={win || undefined} data-rv={rv || undefined}>
      <span className={s.fill} data-fill />
      <span className={s.lt}>{LETTERS[i]}</span>
      <span className={s.tx} data-tx data-fit>{children}</span>
      {extra}
      {tag && <span className={s.tag}>{tag}</span>}
      {rv && (
        <>
          <span className={s.bar} data-bar><i style={{ "--p": p } as CSSProperties} /></span>
          <span className={s.n} data-n={count}>{count}</span>
        </>
      )}
    </div>
  );
}
export function Bar({ p }: { p: number }) {
  return <span className={s.bar} style={{ opacity: 1 }}><i style={{ "--p": p } as CSSProperties} /></span>;
}

/** Phone pad: a big letter. Ripple from the touch point; `me` ring, others dimmed via `dim`. */
export function Pad({ i, onPick, disabled, off, dim, me, pressed, label }: { i: number; onPick: () => void; disabled?: boolean; off?: boolean; dim?: boolean; me?: boolean; pressed?: boolean; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const ripple = (e: React.PointerEvent) => {
    const b = ref.current;
    if (!b || disabled) return;
    const r = b.getBoundingClientRect();
    const el = document.createElement("span");
    el.className = s.rp ?? "";
    el.style.left = `${e.clientX - r.left}px`;
    el.style.top = `${e.clientY - r.top}px`;
    b.append(el);
    requestAnimationFrame(() => requestAnimationFrame(() => el.setAttribute("data-go", "")));
    setTimeout(() => el.remove(), 700);
  };
  return (
    <button ref={ref} data-pad data-i={i} className={s.pad} disabled={disabled} data-off={off || undefined} data-dim={dim || undefined} data-me={me || undefined} aria-pressed={pressed} aria-label={label} onPointerDown={ripple} onClick={onPick}>
      {LETTERS[i]}
    </button>
  );
}
