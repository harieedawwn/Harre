/** /host?library: every quiz of this browser as a cover. Search, press one and choose the mode; edit, delete with undo. */
import { useMemo, useState } from "react";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import { go, link } from "../shell/nav";
import { Ctl, Sec } from "../shell/Shell";
import { Cover } from "./Cover";
import { facts, sampleItem } from "./Home";
import type { LibraryItem } from "./library";
import { QuizMenu, useQuizzes } from "./quizzes";
import s from "./home.module.css";

/** letters without marks: "dia ly" finds "Địa lý" */
const plain = (x: string) => x.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/gi, "d").toLowerCase().trim();

export function Sets({ busy, onOpen }: { busy: boolean; onOpen: (x: LibraryItem) => void }) {
  const [find, setFind] = useState(""), [on, setOn] = useState("");
  const { items, drop, toast } = useQuizzes();
  const words = plain(find).split(/\s+/), list = useMemo(() => [...items, sampleItem()].filter((x) => { const n = plain(x.title); return words.every((w) => n.includes(w)); }), [items, find]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <main className={s.home}>
      <header className={s.top}>
        <h1 className="x">{t("sets.title")}</h1>
        <label className={`${s.join} ${s.find}`}><Icon n="search" size={22} /><input type="search" aria-label={t("sets.search")} placeholder={t("sets.search")} value={find} onChange={(e) => setFind(e.target.value)} /></label>
        <a className={s.btn} {...link("/host?edit")}>{t("home.newQuiz")}</a>
      </header>
      {list.length ? (
        <ul className={s.sets} data-testid="sets">
          {list.map((x) => {
            const key = x.id || "sample";
            return (
              <li key={key} style={on === key ? { viewTransitionName: "scene" } : undefined}>
                <div className={s.card}>
                  <Cover id={key} theme={x.theme}><h3 className="x">{x.title}</h3><p>{facts(x)}</p></Cover>
                  <button type="button" className={s.hit} disabled={busy} onPointerDown={() => setOn(key)} onClick={() => { setOn(key); onOpen(x); }} aria-label={`${t("home.play")} ${x.title}`} />
                  {x.id && <QuizMenu x={x} busy={busy} onPlay={() => { setOn(key); onOpen(x); }} onDelete={() => drop(x)} />}
                </div>
              </li>
            );
          })}
        </ul>
      ) : <p className={s.none}>{t("sets.none")}</p>}
      {toast}
      <Ctl><Sec onClick={() => go("/host")}>{t("editor.back")}</Sec></Ctl>
    </main>
  );
}
