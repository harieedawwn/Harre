/** Beside the list: one whole question (answers only when asked for), or the chosen ones in their order. */
import { useEffect, useRef, useState } from "react";
import { hasChoices } from "@harre/core";
import { shuffleFor } from "@harre/core/quiz/order.js";
import type { LibEntry, LibQuiz } from "@harre/core/quiz/library.js";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import { Tex } from "./Tex";
import { TYPE, useThumb } from "./parts";
import s from "./library.module.css";

const Close = ({ onClose }: { onClose: () => void }) => <button type="button" className={s.ico} aria-label={t("lib.close")} onClick={onClose}><Icon n="close" /></button>;

function Pic({ path, regions }: { path: string | null; regions?: { x: number; y: number; w: number; h: number }[] }) {
  const src = useThumb(path);
  if (!src) return null;
  const p = (n: number) => `${n * 100}%`;
  return <span className={s.pic}><img src={src} alt="" />{regions?.map((r, i) => <i key={i} style={{ left: p(r.x), top: p(r.y), width: p(r.w), height: p(r.h) }} />)}</span>;
}

export function QuestionPane({ e, quizzes, shown, onShown, ticked, canTick, onTick, onDelete, onClose }: { e: LibEntry; quizzes: Map<string, LibQuiz>; shown: boolean; onShown: (on: boolean) => void; ticked: boolean; canTick: boolean; onTick: () => void; onDelete: () => void; onClose: () => void }) {
  const box = useRef<HTMLElement>(null);
  useEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.scrollTo(0, 0); }, [e.k]);
  const q = e.q;
  const titles = [...new Set(e.src.map((x) => quizzes.get(x.quiz)?.title).filter(Boolean))].join(", ");
  // until the answer is asked for, the page holds no trace of it: the right order is shuffled, nothing is marked
  const items = q.type === "order" ? (shown ? q.items : shuffleFor(q.items.length, e.k).map((i) => q.items[i]!)) : [];
  return (
    <section ref={box} className={s.pane} tabIndex={-1} aria-label={t("lib.openQuestion")} data-testid="lib-question">
      <header><h2>{t(TYPE[q.type])}</h2><Close onClose={onClose} /></header>
      <p className={s.ask}><Tex text={q.prompt} /></p>
      <Pic path={q.image} regions={shown && q.type === "pinpoint" ? q.regions : undefined} />
      {hasChoices(q) && (
        <ol className={s.choices}>{q.choices.map((c, i) => <li key={c.id} data-i={i} data-ok={(shown && c.correct) || undefined}><b>{"ABCDEF"[i]}</b><span><Tex text={c.text} /><Pic path={c.image} /></span>{shown && c.correct && <Icon n="check" />}</li>)}</ol>
      )}
      {q.type === "order" && <ol className={s.choices}>{items.map((x, i) => <li key={x} data-i="n"><b>{shown ? i + 1 : ""}</b><span><Tex text={x} /></span></li>)}</ol>}
      {q.type === "info" && q.body && <p><Tex text={q.body} /></p>}
      {shown && q.type === "text" && <p data-answer>{t("lib.accepts", { list: q.accept.join(", ") })}</p>}
      {shown && q.explain && <div data-answer className={s.explain}><Tex text={q.explain.text} /><Pic path={q.explain.image} /></div>}
      <p className={s.dim}>{titles && t("lib.inQuiz", { list: titles })}</p>
      <button type="button" className={s.btn} onClick={onDelete}><Icon n="trash" />{t("lib.delete")}</button>
      <div className={s.stick}>
        {q.type !== "info" && <button type="button" className={s.btn} aria-pressed={shown} onClick={() => onShown(!shown)}>{t(shown ? "lib.hideAnswer" : "lib.showAnswer")}</button>}
        <button type="button" className={s.btn} disabled={!ticked && !canTick} onClick={onTick}><Icon n={ticked ? "close" : "plus"} />{t(ticked ? "lib.unadd" : "lib.add")}</button>
      </div>
    </section>
  );
}

export function ChosenPane({ list, onOrder, onClose }: { list: LibEntry[]; onOrder: (keys: string[]) => void; onClose: () => void }) {
  const box = useRef<HTMLElement>(null), rows = useRef<HTMLOListElement>(null);
  const [held, setHeld] = useState<string | null>(null);
  const keys = useRef<string[]>([]);
  keys.current = list.map((e) => e.k);
  useEffect(() => box.current?.focus({ preventScroll: true }), []);
  const put = (from: number, to: number) => {
    if (from === to || to < 0 || to >= keys.current.length) return;
    const ks = [...keys.current];
    ks.splice(to, 0, ...ks.splice(from, 1));
    onOrder(ks);
  };
  useEffect(() => {
    if (!held) return;
    let y = 0, raf = 0;
    const step = () => {
      const o = rows.current!, r = o.getBoundingClientRect(), pane = box.current!, b = pane.getBoundingClientRect();
      if (y) {
        if (y < b.top + 48) pane.scrollTop -= 8;
        else if (y > b.bottom - 48) pane.scrollTop += 8;
        const h = r.height / keys.current.length;
        put(keys.current.indexOf(held), Math.min(keys.current.length - 1, Math.max(0, Math.floor((y - r.top) / h))));
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    const move = (e: PointerEvent) => { y = e.clientY; };
    const up = () => setHeld(null);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); };
  }, [held]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section ref={box} className={s.pane} tabIndex={-1} aria-label={t("lib.chosen")} data-testid="lib-chosen">
      <header><h2>{t("lib.chosenTitle", { n: list.length })}</h2><Close onClose={onClose} /></header>
      <ol ref={rows} className={s.order}>
        {list.map((e, i) => (
          <li key={e.k} data-held={held === e.k || undefined}>
            <span className={s.grip} aria-hidden="true" onPointerDown={(x) => { if (x.button) return; x.preventDefault(); setHeld(e.k); }}><Icon n="drag" /></span>
            <b>{i + 1}</b>
            <span className={s.what}><Tex text={e.q.prompt} line /></span>
            <button type="button" className={s.ico} aria-label={t("lib.up", { n: i + 1 })} disabled={i === 0} onClick={() => put(i, i - 1)}><Icon n="up" /></button>
            <button type="button" className={s.ico} aria-label={t("lib.down", { n: i + 1 })} disabled={i === list.length - 1} onClick={() => put(i, i + 1)}><Icon n="down" /></button>
            <button type="button" className={s.ico} aria-label={t("lib.remove", { n: i + 1 })} onClick={() => onOrder(keys.current.filter((k) => k !== e.k))}><Icon n="close" /></button>
          </li>
        ))}
      </ol>
      {list.length > 0 && <button type="button" className={s.btn} onClick={() => onOrder([])}>{t("lib.clear")}</button>}
    </section>
  );
}
