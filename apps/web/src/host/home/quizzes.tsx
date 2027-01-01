/** The saved quizzes on home and in the library: the list, the three-dot menu of a cover, delete with undo. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../text/t";
import { link } from "../shell/nav";
import { fillCounts, library, removeQuiz, restoreQuiz, type LibraryItem, type Removed } from "./library";
import s from "./home.module.css";

export function useQuizzes() {
  const [items, setItems] = useState(library), [gone, setGone] = useState<(Removed & { title: string }) | null>(null);
  useEffect(() => { void fillCounts(items).then((ok) => ok && setItems(library())); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { if (!gone) return; const id = setTimeout(() => setGone(null), 8000); return () => clearTimeout(id); }, [gone]);
  const drop = (x: LibraryItem) => { const r = removeQuiz(x.id); if (r) setGone({ ...r, title: x.title }); setItems(library()); };
  const toast = gone && (
    <div key={gone.at + gone.title} className={s.undo} role="status">
      <span>{t("sets.deleted", { title: gone.title })}</span>
      <button type="button" autoFocus onClick={() => { restoreQuiz(gone); setItems(library()); setGone(null); }}>{t("sets.undo")}</button>
    </div>
  );
  return { items, drop, toast };
}

/** the menu's size, the same as in the CSS: it is placed before it shows */
const W = 176, H = 148;

/** Top right of a cover. A native popover: above every tile, closed by a press outside or Esc. */
export function QuizMenu({ x, busy, onPlay, onDelete }: { x: LibraryItem; busy: boolean; onPlay: () => void; onDelete: () => void }) {
  const menu = useRef<HTMLDivElement>(null), dots = useRef<HTMLButtonElement>(null), id = `menu-${x.id}`;
  const [open, setOpen] = useState(false);
  const close = () => menu.current?.hidePopover();
  // placed once: a scroll or a resize would leave it behind
  useEffect(() => {
    if (!open) return;
    addEventListener("scroll", close, true); addEventListener("resize", close);
    return () => { removeEventListener("scroll", close, true); removeEventListener("resize", close); };
  }, [open]);
  const place = () => {
    const b = dots.current!.getBoundingClientRect(), m = menu.current!.style;
    m.left = `${Math.max(8, Math.min(b.right - W, innerWidth - W - 8))}px`;
    m.top = `${b.bottom + 4 + H > innerHeight - 8 ? Math.max(8, b.top - 4 - H) : b.bottom + 4}px`;
  };
  const keys = (e: React.KeyboardEvent) => {
    if (e.key === "Tab") return close();
    const list = [...menu.current!.querySelectorAll<HTMLElement>("[role=menuitem]")], i = list.indexOf(document.activeElement as HTMLElement);
    const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: -1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list.at(to % list.length)!.focus();
  };
  return (
    <>
      <button ref={dots} type="button" className={s.dots} popoverTarget={id} aria-haspopup="menu" aria-expanded={open} aria-label={`${t("sets.more")} ${x.title}`} onClick={place}><i /></button>
      <div ref={menu} id={id} popover="auto" role="menu" className={s.menu} onKeyDown={keys}
        onToggle={(e) => { const now = e.newState === "open"; setOpen(now); if (now) menu.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus(); }}>
        <button type="button" role="menuitem" disabled={busy} onClick={() => { close(); onPlay(); }}>{t("home.play")}</button>
        <a role="menuitem" {...link(`/host?edit=${x.id}`)}>{t("editor.edit")}</a>
        <button type="button" role="menuitem" onClick={() => { close(); onDelete(); }}>{t("sets.delete")}</button>
      </div>
    </>
  );
}
