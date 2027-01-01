/** Which question waits for which round. The class sees this screen: the questions themselves stay hidden until the host asks for them. */
import { useEffect, useState, type ReactNode } from "react";
import { KEEPS, keepFor, type CupHostView, type Keep } from "@harre/core";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import { Rich } from "../../ui/Rich";
import s from "./cup.module.css";

export type Level = Keep | null;
/** two people fight one duel and nothing can wait for later: the questions are dealt as for a semifinal and a final */
export const KEEP_FROM = 4;
const TIMES: Partial<Record<CupHostView["list"][number]["points"], string>> = { double: "×2", triple: "×3", quadruple: "×4" };

// ---------- what this browser remembers for a quiz: the room's choice, never written into the quiz ----------
const KEY = "harre.cup.keep", MANY = 40;
interface Kept { on: boolean; /** the marks of the quiz when this was chosen: new ones win over it */ marks: string; levels: Record<string, Level>; at: number }
const all = (): Record<string, Kept> => { try { return JSON.parse(localStorage.getItem(KEY) ?? "{}") as Record<string, Kept>; } catch { return {}; } };
const marksOf = (v: CupHostView) => v.list.map((q) => q.mark ?? "").join();
const nameOf = (v: CupHostView, quizId: string) => quizId || v.title;
export function keptFor(v: CupHostView, quizId: string): { on: boolean; levels: Level[] } | null {
  const k = all()[nameOf(v, quizId)];
  return k && k.marks === marksOf(v) ? { on: k.on, levels: v.list.map((q) => k.levels[q.k] ?? null) } : null;
}
export function remember(v: CupHostView, quizId: string, on: boolean, levels: readonly Level[]) {
  const list = { ...all(), [nameOf(v, quizId)]: { on, marks: marksOf(v), levels: Object.fromEntries(v.list.flatMap((q, i) => (levels[i] ? [[q.k, levels[i]]] : []))), at: Date.now() } };
  const last = Object.entries(list).sort((a, b) => b[1].at - a[1].at).slice(0, MANY);
  try { localStorage.setItem(KEY, JSON.stringify(Object.fromEntries(last))); } catch { /* storage blocked */ }
}

export function KeepSheet({ v, people, onChange, close, fit }: { v: CupHostView; people: number; onChange: (levels: Level[]) => void; close: () => void; /** is the quiz enough, in one line */ fit: ReactNode }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === "Escape" && close();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [close]);
  const levels = v.list.map((q) => q.level);
  return (
    <div className={`${s.sheet} ${s.keep}`} data-panel role="dialog" aria-label={t("cup.keep")} data-testid="keep">
      <header>
        <h2>{t("cup.keep")}</h2>
        <button type="button" onClick={() => onChange(keepFor(v.list, Math.max(people, KEEP_FROM), v.cfg))}>{t("cup.keepDeal")}</button>
        <button type="button" aria-pressed={show} onClick={() => setShow(!show)}>{t("cup.keepShow")}</button>
        <button type="button" onClick={close} aria-label={t("host.menuClose")}><Icon n="close" size={24} /></button>
      </header>
      <p role="status">{t(show ? "cup.keepShown" : "cup.keepNote")}</p>
      {fit}
      <p data-testid="keep-count">{([null, ...KEEPS] as const).map((l) => `${t(`cup.level.${l ?? "none"}`)}: ${levels.filter((x) => x === l).length}`).join(", ")}</p>
      <ul>
        {v.list.map((q, i) => (
          <li key={q.k} data-level={q.level ?? undefined}>
            <span>{t("cup.keepQ", { n: i + 1 })}</span>
            <small>{t("cup.keepSecs", { n: q.secs })}{TIMES[q.points] && `  ${TIMES[q.points]}`}</small>
            <div role="radiogroup" aria-label={t("cup.keepQ", { n: i + 1 })}>
              {([null, ...KEEPS] as const).map((l) => (
                <label key={l ?? "none"}><input type="radio" name={`keep-${q.k}`} checked={q.level === l} onChange={() => onChange(levels.map((x, j) => (j === i ? l : x)))} /><span>{t(`cup.level.${l ?? "none"}`)}</span></label>
              ))}
            </div>
            {show && <div className={s.asks}><Rich text={q.prompt} /></div>}
          </li>
        ))}
      </ul>
    </div>
  );
}
