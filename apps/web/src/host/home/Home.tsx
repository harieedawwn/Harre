/** Home: code field, the quizzes and the class tools. "Chơi" → mode → lobby; a tool opens its lobby at once. */
import { useEffect, useRef, useState, type ReactNode } from "react";
import { t } from "../../text/t";
import { useHare } from "../../hare/useHare";
import { CHOICE, type ModeId } from "../modes";
import { go, link } from "../shell/nav";
import { Ctl, Sec } from "../shell/Shell";
import { Cover, ModePic } from "./Cover";
import { lastMode, type LibraryItem } from "./library";
import { onPage, Posters, usePage } from "./Posters";
import { QuizMenu, useQuizzes } from "./quizzes";
import { when } from "./when";
import s from "./home.module.css";

const SAMPLE_N = 8;
/** the built-in quiz; its theme is the one in core's sample-vi.json */
export const sampleItem = (): LibraryItem => ({ id: "", title: t("home.sample"), n: SAMPLE_N, theme: { color: "bronze", ground: "class" }, mode: lastMode("") });
export const facts = (x: LibraryItem) => [x.n !== undefined && t("home.questionCount", { n: x.n }), x.at && t("home.lastPlayed", { when: when(x.at) })].filter(Boolean).join(", ");
/** the first five covers make the shelf, the rest follow in rows */
const SHELF = 5;

export function Library({ quizzes: { items, drop }, onOpen, busy, edit = true }: { quizzes: ReturnType<typeof useQuizzes>; onOpen: (x: LibraryItem) => void; busy: boolean; edit?: boolean }) {
  const [on, setOn] = useState("");
  const all = [...items, sampleItem()];
  const open = (x: LibraryItem) => { setOn(x.id || "sample"); onOpen(x); };
  const card = (x: LibraryItem, big: boolean) => (
    <li key={x.id || "sample"} className={s.card} data-big={big || undefined} style={on === (x.id || "sample") ? { viewTransitionName: "scene" } : undefined}>
      <Cover id={x.id || "sample"} theme={x.theme} two={big}>
        <h3 className="x">{x.title}</h3>
        <p>{facts(x)}</p>
      </Cover>
      <button type="button" data-primary={big || undefined} className={big ? s.btn : s.hit} disabled={busy} onPointerDown={() => setOn(x.id || "sample")} onClick={() => open(x)} aria-label={`${t("home.play")} ${x.title}`}>{big && t("home.play")}</button>
      {x.id && edit && big && <a className={s.btn2} {...link(`/host?edit=${x.id}`)} aria-label={`${t("editor.edit")} ${x.title}`}>{t("editor.edit")}</a>}
      {x.id && edit && <QuizMenu x={x} busy={busy} onPlay={() => open(x)} onDelete={() => drop(x)} />}
    </li>
  );
  return (
    <>
      <ul className={s.shelf} data-n={Math.min(all.length, SHELF)}>{all.slice(0, SHELF).map((x, i) => card(x, i === 0))}</ul>
      {all.length > SHELF && <ul className={s.more}>{all.slice(SHELF).map((x) => card(x, false))}</ul>}
    </>
  );
}

/** Joining is the same as opening an invite link: the player page takes over. */
export function JoinField() {
  const [code, setCode] = useState("");
  const [bad, setBad] = useState(false);
  return (
    <form className={s.join} data-bad={bad || undefined} onSubmit={(e) => {
      e.preventDefault();
      const c = code.replace(/\D/g, "");
      if (c.length !== 6) return setBad(true);
      location.href = `/#${c}`;
      if (location.pathname === "/") location.reload(); // only the hash changed: load the player page
    }}>
      <input aria-label={t("join.codeLabel")} placeholder={t("join.codeLabel")} inputMode="numeric" autoComplete="off" maxLength={12} value={code} onChange={(e) => { setCode(e.target.value); setBad(false); }} aria-invalid={bad || undefined} data-testid="home-code" />
      <button type="submit">{t("home.join")}</button>
    </form>
  );
}

const Tools = ({ busy, onTool }: { busy: boolean; onTool: (id: ModeId) => void }) => (
    <ul className={s.tools}>
      {CHOICE.filter((m) => m.group === "tool").map((m) => (
        <li key={m.id}><button type="button" disabled={busy} aria-label={t(`mode.${m.id}.name`)} onClick={() => onTool(m.id)}><ModePic id={m.id} /><span className="x">{t(`mode.${m.id}.name`)}</span><small>{t(`mode.${m.id}.desc`)}</small></button></li>
      ))}
    </ul>
);

/** A room of this browser still runs: go back into it or close it. */
export function OpenRoom({ code, busy, onBack, onEnd }: { code: string; busy: boolean; onBack: () => void; onEnd: () => void }) {
  return (
    <section className={s.openRoom} data-testid="open-room">
      <p>{t("room.open", { code: `${code.slice(0, 3)} ${code.slice(3)}` })}</p>
      <button type="button" className={s.btn} disabled={busy} onClick={onBack}>{t("room.back")}</button>
      <button type="button" className={s.btn2} disabled={busy} onClick={onEnd}>{t("end.close")}</button>
    </section>
  );
}

export function Home({ busy, err, onQuiz, onTool, top }: { /** a line above everything else */ top?: ReactNode; busy: boolean; err: string | null; onQuiz: (x: LibraryItem) => void; onTool: (id: ModeId) => void }) {
  const file = useRef<HTMLInputElement>(null), page = useRef<HTMLElement>(null);
  useHare(page);
  const quizzes = useQuizzes();
  return (
    <main ref={page} className={s.home} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { const f = e.dataTransfer.files[0]; if (f) e.preventDefault(), go("/host?edit", f); }}>
      {top}
      <header className={s.top}>
        <h1 className="x">{t("app.name")}</h1>
        <JoinField />
        <a className={s.btn2} {...link("/host?library")}>{t("sets.title")}</a>
        <a className={s.btn} {...link("/host?edit")}>{t("home.newQuiz")}</a>
      </header>
      {err && <p role="alert" className={s.err}>{t(err as "net.overloaded")}</p>}
      <input ref={file} type="file" accept=".json,.zip,application/json,application/zip" hidden data-testid="home-file" onChange={(e) => { const f = e.target.files?.[0]; if (f) go("/host?edit", f); }} />
      <section aria-label={t("home.quizzes")}><Library quizzes={quizzes} onOpen={onQuiz} busy={busy} /></section>
      <section aria-label={t("home.tools")}>
        <Tools busy={busy} onTool={onTool} />
      </section>
      {quizzes.toast}
      <Ctl><Sec onClick={() => file.current?.click()}>{t("home.import")}</Sec></Ctl>
    </main>
  );
}

/** Mode chooser of a new room. A poster opens the lobby at once; the bar's button takes the marked one. */
export function Chooser({ quiz, busy, err, onBack, onMode }: { quiz: LibraryItem; busy: boolean; err: string | null; onBack: () => void; onMode: (id: ModeId) => void }) {
  const [page, setPage] = usePage();
  /** the marked one is always in sight: this quiz's last mode if it is on the page, else the first */
  const mine = (p: number) => { const list = onPage(p); return (list.find((m) => m.id === quiz.mode) ?? list[0]!).id; };
  const [on, setOn] = useState<ModeId>(() => mine(page));
  const mark = useRef<HTMLButtonElement>(null);
  useEffect(() => mark.current?.focus({ preventScroll: true }), [page]);
  return (
    <main className={`gr ${s.chooser}`} style={{ viewTransitionName: "scene" }}>
      <div className={s.what}><h1 className="x">{t("home.chooseMode")}</h1><p aria-live="polite">{t(`mode.${on}.desc`)}</p></div>
      {err && <p role="alert" className={s.err}>{t(err as "net.overloaded")}</p>}
      <Posters page={page} onPage={(p) => { setPage(p); setOn(mine(p)); }} card={(m) => (
        <button ref={on === m.id ? mark : undefined} type="button" data-on={on === m.id || undefined} disabled={busy} onPointerEnter={(e) => e.pointerType === "mouse" && setOn(m.id)} onFocus={() => setOn(m.id)} onClick={() => { setOn(m.id); onMode(m.id); }}>
          <ModePic id={m.id} /><b className="x">{t(`mode.${m.id}.name`)}</b>
        </button>
      )} />
      <Ctl primary={{ label: busy ? t("host.creating") : t("host.create"), onClick: () => onMode(on), disabled: busy }}><Sec onClick={onBack}>{t("editor.back")}</Sec></Ctl>
    </main>
  );
}

/** "Another quiz" from the end of a game. */
export function QuizPicker({ busy, onBack, onPick }: { busy: boolean; onBack: () => void; onPick: (x: LibraryItem) => void }) {
  const quizzes = useQuizzes();
  return (
    <main className={s.home}>
      <header className={s.top}><h1 className="x">{t("home.pickQuiz")}</h1></header>
      <section><Library quizzes={quizzes} onOpen={onPick} busy={busy} edit={false} /></section>
      <Ctl><Sec onClick={onBack}>{t("editor.back")}</Sec></Ctl>
    </main>
  );
}

/** "Chơi gì tiếp?", between any two games: the quiz is the disc that is in, the modes and the class tools play it. Nothing starts by itself. */
export function NextUp({ quiz, busy, onBack, onChange, onMode }: { quiz: LibraryItem; busy: boolean; onBack: () => void; onChange: () => void; onMode: (id: ModeId) => void }) {
  const [page, setPage] = usePage();
  return (
    <main className={s.home}>
      <header className={s.top}><h1 className="x">{t("hall.next")}</h1></header>
      <section className={`${s.card} ${s.disc}`} data-testid="disc" aria-label={t("home.quizzes")}>
        <Cover id={quiz.id || "sample"} theme={quiz.theme} two>
          <h3 className="x">{quiz.title}</h3>
          <p>{quiz.n !== undefined && t("home.questionCount", { n: quiz.n })}</p>
        </Cover>
        <button type="button" className={s.btn} disabled={busy} onClick={onChange}>{t("next.change")}</button>
      </section>
      <Posters page={page} onPage={setPage} className={s.console} card={(m) => <button type="button" disabled={busy} onClick={() => onMode(m.id)}><ModePic id={m.id} /><b className="x">{t(`mode.${m.id}.name`)}</b></button>} />
      <section aria-label={t("home.tools")}><Tools busy={busy} onTool={onMode} /></section>
      <Ctl><Sec onClick={onBack}>{t("editor.back")}</Sec></Ctl>
    </main>
  );
}
