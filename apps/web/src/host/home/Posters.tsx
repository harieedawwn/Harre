/** The quiz modes as posters, five and then the newer ones: arrows, dots, a swipe, ← and →. No titles; the page one was on is remembered. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import { CHOICE, type ModeDef } from "../modes";
import s from "./home.module.css";

const KEY = "harre.modes.page";
const QUIZ = CHOICE.filter((m) => m.group === "quiz");
const LAST = QUIZ.some((m) => m.page === 2) ? 1 : 0;
export const onPage = (page: number): ModeDef[] => QUIZ.filter((m) => (m.page ?? 1) === page + 1);
const kept = () => { try { return Math.min(LAST, Math.max(0, Number(localStorage.getItem(KEY)) || 0)); } catch { return 0; } };
/** px a finger has to go */
const SWIPE = 50;

export function usePage(): [number, (page: number) => void] {
  const [page, set] = useState(kept);
  return [page, (p) => { set(p); try { localStorage.setItem(KEY, String(p)); } catch { /* no storage */ } }];
}

export function Posters({ page, onPage: go, className = "", card }: { page: number; onPage: (page: number) => void; className?: string; card: (m: ModeDef) => ReactNode }) {
  const from = useRef<{ x: number; y: number } | null>(null), swiped = useRef(false), was = useRef(page);
  const way = page === was.current ? undefined : page > was.current ? "on" : "back";
  const turn = (by: 1 | -1) => { const to = page + by; if (to >= 0 && to <= LAST) go(to); };
  const keys = useRef(turn);
  keys.current = turn;
  useEffect(() => {
    if (!LAST) return;
    // before the bar's own →, which would press the main button
    const on = (e: KeyboardEvent) => {
      if ((e.key !== "ArrowLeft" && e.key !== "ArrowRight") || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("input,textarea,select,[data-panel]")) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (!e.repeat) keys.current(e.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", on, true);
    return () => window.removeEventListener("keydown", on, true);
  }, []);
  const arrow = (by: 1 | -1) => <button type="button" className={s.turn} data-by={by} aria-label={t(by < 0 ? "home.pagePrev" : "home.pageNext")} disabled={by < 0 ? page === 0 : page === LAST} onClick={() => turn(by)}><Icon n="back" size={26} /></button>;
  return (
    <div className={`${s.pages} ${className}`} data-testid="mode-pages" data-page={page + 1}
      onPointerDown={(e) => { from.current = { x: e.clientX, y: e.clientY }; swiped.current = false; }}
      onPointerUp={(e) => {
        const a = from.current, dx = a ? e.clientX - a.x : 0;
        from.current = null;
        if (!a || Math.abs(dx) < SWIPE || Math.abs(dx) < Math.abs(e.clientY - a.y) * 1.5) return;
        swiped.current = true;
        turn(dx < 0 ? 1 : -1);
      }}
      onPointerCancel={() => { from.current = null; }}
      // a mouse would carry the picture away instead
      onDragStart={(e) => e.preventDefault()}
      // the finger that turned the page has not pressed a poster
      onClickCapture={(e) => { if (swiped.current && e.detail) { swiped.current = false; e.preventDefault(); e.stopPropagation(); } }}>
      <ul key={page} className={s.posters} data-way={way}>{onPage(page).map((m) => <li key={m.id}>{card(m)}</li>)}</ul>
      {LAST > 0 && (
        <div className={s.pager}>
          {arrow(-1)}
          {Array.from({ length: LAST + 1 }, (_, i) => <button key={i} type="button" className={s.dot} aria-label={t("home.page", { n: i + 1 })} aria-current={i === page || undefined} onClick={() => go(i)}><i /></button>)}
          {arrow(1)}
        </div>
      )}
    </div>
  );
}
