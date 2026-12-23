/** Home: the quiz library and the class tools. Pick a quiz → pick a mode → lobby (two clicks); a tool opens its lobby at once. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import { MODES, type ModeId } from "../modes";
import { go, link } from "../shell/nav";
import { Ctl, Sec } from "../shell/Shell";
import { Cover } from "./Cover";
import { fillCounts, library, type LibraryItem } from "./library";
import s from "./home.module.css";

const SAMPLE_N = 8;
export const sampleItem = (): LibraryItem => ({ id: "", title: t("home.sample"), n: SAMPLE_N });
const when = (at: number) => new Intl.DateTimeFormat("vi-VN", { day: "numeric", month: "numeric" }).format(at);
export const quizCover = (id: string) => `quiz:${id || "sample"}`;

export function Library({ picked, onPick, onOpen, busy, edit = true }: { picked: string; onPick: (x: LibraryItem) => void; onOpen: (x: LibraryItem) => void; busy: boolean; edit?: boolean }) {
  const [items, setItems] = useState(library);
  useEffect(() => { void fillCounts(items).then((ok) => ok && setItems(library())); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <ul className={s.grid}>
      {[...items, sampleItem()].map((x) => (
        <li key={x.id || "sample"} className={s.card} data-on={picked === x.id || undefined}>
          <button type="button" className={s.open} disabled={busy} onFocus={() => onPick(x)} onClick={() => { onPick(x); onOpen(x); }} aria-label={`${t("home.play")} ${x.title}`}>
            <span className={s.pic} style={picked === x.id ? { viewTransitionName: "cover" } : undefined}><Cover id={quizCover(x.id)} /></span>
            <span className={s.ttl}>{x.title}</span>
          </button>
          <span className={s.meta}>
            <span>{x.n !== undefined && t("home.questionCount", { n: x.n })}{x.at && <span className={s.when}>{t("home.lastPlayed")} {when(x.at)}</span>}</span>
            {x.id && edit && <a className={s.edit} {...link(`/host?edit=${x.id}`)} aria-label={`${t("editor.edit")} ${x.title}`}>{t("editor.edit")}</a>}
          </span>
        </li>
      ))}
    </ul>
  );
}

export function Home({ busy, err, onQuiz, onTool, onSel }: { onSel: (title: string) => void; busy: boolean; err: string | null; onQuiz: (x: LibraryItem) => void; onTool: (id: ModeId) => void }) {
  const [sel, setSel] = useState<LibraryItem>(() => library()[0] ?? sampleItem());
  const file = useRef<HTMLInputElement>(null);
  const empty = library().length === 0;
  useEffect(() => onSel(sel.title), [sel.title]); // eslint-disable-line react-hooks/exhaustive-deps -- the bar names what its button acts on
  const actions = (
    <span className={s.acts}>
      <button type="button" className={s.act} onClick={() => file.current?.click()}><Icon n="file" />{t("home.import")}</button>
      <a className={s.act} data-strong {...link("/host?edit")}><Icon n="plus" />{t("home.newQuiz")}</a>
    </span>
  );
  return (
    <main className={s.home}>
      <header className={s.top}>
        <img src="/icon.svg" alt="" width="44" height="44" />
        <h1>{t("app.name")}</h1>
        <a className={s.join} href="/">{t("home.joinWithCode")}</a>
      </header>
      {err && <p role="alert" className={s.err}>{t(err as "net.overloaded")}</p>}
      <input ref={file} type="file" accept=".json,.zip,application/json,application/zip" hidden data-testid="home-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) go("/host?edit", f); }} />
      <section>
        <div className={s.head}><h2>{t("home.quizzes")}</h2>{!empty && actions}</div>
        {empty && <div className={s.empty}><p>{t("home.empty")}</p>{actions}</div>}
        <Library picked={sel.id} onPick={setSel} onOpen={onQuiz} busy={busy} />
      </section>
      <section>
        <div className={s.head}><h2>{t("home.tools")}</h2></div>
        <ul className={s.tools}>
          {MODES.filter((m) => m.group === "tool").map((m) => (
            <li key={m.id}><button type="button" className={s.mode} disabled={busy} onClick={() => onTool(m.id)}>
              <span className={s.pic}><Cover id={m.id} /></span>
              <span className={s.name}>{t(`mode.${m.id}.name`)}</span><span className={s.desc}>{t(`mode.${m.id}.desc`)}</span>
            </button></li>
          ))}
        </ul>
      </section>
      <Ctl primary={{ label: t("home.chooseMode"), onClick: () => onQuiz(sel), disabled: busy }} />
    </main>
  );
}

/** Mode chooser; also opened from the end of a game ("another mode"). The quiz cover morphs from its card. */
export function Chooser({ quiz, busy, err, onBack, onMode }: { quiz: LibraryItem; busy: boolean; err: string | null; onBack: () => void; onMode: (id: ModeId) => void }) {
  const first = useRef<HTMLButtonElement>(null);
  const list = MODES.filter((m) => m.group === "quiz");
  const [on, setOn] = useState<ModeId>("classic");
  useEffect(() => first.current?.focus({ preventScroll: true }), []);
  return (
    <main className={s.home}>
      <header className={s.quizHead}>
        <span className={s.quizPic} style={{ viewTransitionName: "cover" }}><Cover id={quizCover(quiz.id)} /></span>
        <div><h1>{quiz.title}</h1>{quiz.n !== undefined && <p>{t("home.questionCount", { n: quiz.n })}</p>}</div>
      </header>
      {err && <p role="alert" className={s.err}>{t(err as "net.overloaded")}</p>}
      <section>
        <div className={s.head}><h2>{t("home.chooseMode")}</h2></div>
        <ul className={s.modes} data-n={list.length}>
          {list.map((m, i) => (
            <li key={m.id}><button ref={i ? undefined : first} type="button" className={s.mode} data-on={on === m.id || undefined} disabled={busy} onFocus={() => setOn(m.id)} onClick={() => { setOn(m.id); onMode(m.id); }}>
              <span className={s.pic} style={on === m.id ? { viewTransitionName: "scene" } : undefined}><Cover id={m.id} /></span>
              <span className={s.name}>{t(`mode.${m.id}.name`)}</span><span className={s.desc}>{t(`mode.${m.id}.desc`)}</span>
            </button></li>
          ))}
        </ul>
      </section>
      <Ctl primary={{ label: busy ? t("host.creating") : t("host.create"), onClick: () => onMode(on), disabled: busy }}><Sec onClick={onBack}>{t("editor.back")}</Sec></Ctl>
    </main>
  );
}

/** "Another quiz" from the end of a game. */
export function QuizPicker({ busy, onBack, onPick }: { busy: boolean; onBack: () => void; onPick: (x: LibraryItem) => void }) {
  const [sel, setSel] = useState<LibraryItem>(() => library()[0] ?? sampleItem());
  return (
    <main className={s.home}>
      <section>
        <div className={s.head}><h1>{t("home.pickQuiz")}</h1></div>
        <Library picked={sel.id} onPick={setSel} onOpen={onPick} busy={busy} edit={false} />
      </section>
      <Ctl primary={{ label: t("home.play"), onClick: () => onPick(sel), disabled: busy }}><Sec onClick={onBack}>{t("editor.back")}</Sec></Ctl>
    </main>
  );
}
