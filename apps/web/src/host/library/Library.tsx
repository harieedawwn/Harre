/**
 * "Thư viện câu hỏi" (docs/spec/library.md): every question of this browser, to tick and play.
 * The same screen picks questions for the editor (`onAdd`). Only the rows in sight are in the page.
 */
import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { fold, listed, roughMinutes, searchText, type Lib, type LibEntry } from "@harre/core/quiz/library.js";
import { t, type TextKey } from "../../text/t";
import { Icon } from "../../ui/Icon";
import { pickedItem, ticks, type LibraryItem } from "../home/library";
import { when } from "../home/when";
import { link } from "../shell/nav";
import { Ctl, Sec, Strip } from "../shell/Shell";
import { ChosenPane, QuestionPane } from "./Panes";
import { dropThumbs, TYPE, useThumb } from "./parts";
import { SaveSheet } from "./Save";
import { copyIn, copyOut, openLibrary, PickError, pickToKeep, pickToPlay, remove, restore, themeOf, type Made } from "./store";
import { Tex, warmTex } from "./Tex";
import s from "./library.module.css";

const WHY: Record<Made["missing"][number]["why"], TextKey> = { source: "lib.missSource", image: "lib.missImage", too_many: "lib.missMany" };
interface Props {
  busy?: boolean;
  onBack: () => void;
  onPlay?: (quiz: LibraryItem) => void;
  /** the editor: copies go into the quiz; returns what could not be copied */
  onAdd?: (list: LibEntry[]) => Promise<LibEntry[]>;
  max?: number;
}

const Row = memo(function Row({ e, i, all, top, on, open, title, onTick, onOpen }: { e: LibEntry; i: number; all: number; top: number; on: boolean; open: boolean; title: string; onTick: (k: string) => void; onOpen: (k: string) => void }) {
  const img = useThumb(e.q.image);
  return (
    <li className={s.row} style={{ transform: `translateY(${top}px)` }} aria-setsize={all} aria-posinset={i + 1} data-on={on || undefined} data-open={open || undefined} data-testid="lib-row">
      <label className={s.tick}><input type="checkbox" data-row={i} checked={on} onChange={() => onTick(e.k)} aria-label={t("lib.tick", { q: e.q.prompt })} /><span><Icon n="check" size={18} /></span></label>
      <button type="button" className={s.text} data-k={e.k} onClick={() => onOpen(e.k)}><span><Tex text={e.q.prompt} line /></span></button>
      {img ? <img src={img} alt="" decoding="async" /> : <i />}
      <p className={s.facts}><span>{t(TYPE[e.q.type])}</span><span>{title}</span><span>{e.played ? t("lib.played", { when: when(e.played) }) : t("lib.unplayed")}</span></p>
    </li>
  );
});

export function QuestionLibrary({ busy = false, onBack, onPlay, onAdd, max = 100 }: Props) {
  const [lib, setLib] = useState<Lib | null>(null);
  const [step, setStep] = useState<string>(t("lib.loading"));
  const [notes, setNotes] = useState<string[]>([]);
  const [msg, setMsg] = useState<{ text: string; undo?: string } | null>(null);
  const [sel, setSel] = useState<string[]>(() => (onPlay ? ticks.read() : []));
  const [query, setQuery] = useState(""), [quiz, setQuiz] = useState(""), [type, setType] = useState(""), [fresh, setFresh] = useState(false);
  const [amount, setAmount] = useState("10");
  const [pane, setPane] = useState<string | null>(null); // a key, or "chosen"
  const [shown, setShown] = useState(false);
  const [work, setWork] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [lost, setLost] = useState<{ missing: { e: LibEntry; why?: Made["missing"][number]["why"] }[]; go: { label: string; act: () => void } | null } | null>(null);
  const live = useRef(true);

  useEffect(() => {
    live.current = true;
    void openLibrary((done, all) => live.current && setStep(t("lib.loadingN", { done, all }))).then((o) => {
      if (!live.current) return;
      setLib(o.lib);
      setNotes([
        o.blocked && t("lib.blocked"),
        o.wiped !== null && (o.wiped ? t("lib.wipedMissing", { n: o.wiped }) : t("lib.wiped")),
        o.lost.length > 0 && t("lib.lost", { list: o.lost.join(", ") }),
        o.later > 0 && t("lib.later", { n: o.later }),
      ].filter((x): x is string => !!x));
    });
    return () => { live.current = false; dropThumbs(); };
  }, []);
  useEffect(() => { if (onPlay && lib) ticks.write(sel); }, [sel]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!msg) return;
    const id = setTimeout(() => setMsg(null), 9000);
    return () => clearTimeout(id);
  }, [msg]);

  // ---------- the list ----------
  const rows = useMemo(() => (lib ? listed(lib).map((e) => ({ e, text: searchText(e, lib.quizzes), title: lib.quizzes.get(e.src[0]?.quiz ?? "")?.title ?? "" })) : []), [lib]);
  useEffect(() => warmTex(rows.map((r) => r.e.q.prompt)), [rows]);
  const found = useMemo(() => {
    const words = fold(query).split(" ");
    return rows.filter((r) => (!quiz || r.e.src.some((x) => x.quiz === quiz)) && (!type || r.e.q.type === type) && (!fresh || !r.e.played) && words.every((w) => r.text.includes(w)));
  }, [rows, query, quiz, type, fresh]);
  const quizzes = useMemo(() => {
    const have = new Set(rows.flatMap((r) => r.e.src.map((x) => x.quiz)));
    return [...(lib?.quizzes.values() ?? [])].filter((z) => have.has(z.id)).sort((a, b) => a.title.localeCompare(b.title, "vi"));
  }, [rows, lib]);
  const byKey = useMemo(() => new Map(rows.map((r) => [r.e.k, r.e])), [rows]);
  const chosen = useMemo(() => sel.map((k) => byKey.get(k)).filter((e): e is LibEntry => !!e), [sel, byKey]);
  const on = useMemo(() => new Set(sel), [sel]);
  const full = chosen.length >= max;
  const tellMax = useCallback(() => setMsg({ text: t("lib.max", { n: max }) }), [max]);
  const tick = useCallback((k: string) => setSel((old) => (old.includes(k) ? old.filter((x) => x !== k) : [...old.filter((x) => byKey.has(x)), k].slice(0, max))), [byKey, max]);
  const press = useCallback((k: string) => { if (full && !on.has(k)) tellMax(); else tick(k); }, [full, on, tick, tellMax]);
  const addMany = (keys: string[]) => {
    const room = max - chosen.length;
    if (keys.length > room) tellMax();
    setSel([...chosen.map((e) => e.k), ...keys.slice(0, room)]);
  };
  const free = found.filter((r) => !on.has(r.e.k)).map((r) => r.e.k);
  const allOn = found.length > 0 && !free.length;
  const random = () => {
    const pool = [...free], n = Math.max(0, Math.min(pool.length, Math.floor(Number(amount)) || 0));
    for (let i = 0; i < n; i++) { const j = i + Math.floor(Math.random() * (pool.length - i)); [pool[i], pool[j]] = [pool[j]!, pool[i]!]; }
    addMany(pool.slice(0, n));
  };

  // only the rows in sight
  const scroller = useRef<HTMLDivElement>(null), list = useRef<HTMLOListElement>(null);
  const [win, setWin] = useState({ h: 64, from: 0, to: 24, a: 0, b: 12 });
  const measure = useCallback(() => {
    const a = scroller.current, b = list.current;
    if (!a || !b) return;
    const h = parseFloat(getComputedStyle(b).getPropertyValue("--row")) || 64;
    const top = a.getBoundingClientRect().top - b.getBoundingClientRect().top;
    const from = Math.max(0, Math.floor(top / h / 4) * 4 - 2), to = from + Math.ceil(a.clientHeight / h) + 8;
    const first = Math.max(from, Math.floor(top / h)), last = Math.min(to, first + Math.ceil(Math.min(a.clientHeight, a.clientHeight + top) / h) + 1);
    setWin((w) => (w.h === h && w.from === from && w.to === to && w.a === first && w.b === last ? w : { h, from, to, a: first, b: last }));
  }, []);
  useLayoutEffect(measure, [measure, lib, found.length, pane, notes.length]);
  useEffect(() => {
    const o = new ResizeObserver(measure);
    if (scroller.current) o.observe(scroller.current);
    return () => o.disconnect();
  }, [measure, lib]);
  // a new result shows the rows in sight at once; the spare ones around them follow after the paint
  const [calm, setCalm] = useState(found);
  useEffect(() => {
    if (calm === found) return;
    const id = setTimeout(() => setCalm(found), 120);
    return () => clearTimeout(id);
  }, [calm, found]);
  const from = calm === found ? win.from : win.a, to = calm === found ? win.to : win.b;
  const arrows = (e: React.KeyboardEvent) => {
    const at = (e.target as HTMLElement).dataset.row;
    if (at === undefined || (e.key !== "ArrowDown" && e.key !== "ArrowUp")) return;
    e.preventDefault();
    const i = Number(at) + (e.key === "ArrowDown" ? 1 : -1);
    const el = list.current?.querySelector<HTMLElement>(`[data-row="${i}"]`);
    el?.focus({ preventScroll: true });
    el?.closest("li")?.scrollIntoView({ block: "nearest" });
  };
  const openQ = useCallback((k: string) => setPane((p) => (p === k ? null : k)), []);
  const closePane = () => {
    const k = pane;
    setPane(null);
    requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-k="${k}"]`)?.focus({ preventScroll: true }));
  };

  // ---------- doing something with it ----------
  const errText = (e: unknown) => t(e instanceof PickError && e.code === "overloaded" ? "net.overloaded" : e instanceof PickError && e.code === "slow" ? "net.tooMany" : e instanceof PickError && e.code === "nothing_left" ? "lib.errNothing" : "lib.errMake");
  const failed = (e: unknown) => {
    const missing = (e as { missing?: Made["missing"] }).missing;
    if (missing?.length) setLost({ missing, go: null });
    setMsg({ text: errText(e) });
  };
  /** one quiz only: its own name; mixed: a plain one */
  const nameOf = (l: LibEntry[]) => { const ids = new Set(l.map((e) => e.src[0]?.quiz)); return (ids.size === 1 && lib?.quizzes.get([...ids][0] ?? "")?.title) || t("lib.pickedTitle"); };
  const play = async () => {
    setWork(t("lib.making"));
    try {
      const { item, missing } = await pickToPlay(chosen, nameOf(chosen), themeOf(chosen[0]!, lib!));
      if (!live.current) return;
      const act = () => onPlay!(pickedItem(item));
      if (missing.length) setLost({ missing, go: { label: t("lib.playRest", { n: item.n }), act } });
      else act();
    } catch (e) { failed(e); } finally { setWork(null); }
  };
  const add = async () => {
    setWork(t("lib.making"));
    try {
      const gone = await onAdd!(chosen);
      if (!live.current) return;
      if (gone.length) setLost({ missing: gone.map((e) => ({ e })), go: { label: t("lib.ok"), act: onBack } });
      else onBack();
    } catch (e) { failed(e); } finally { setWork(null); }
  };
  const save = async (title: string, theme: Parameters<typeof pickToKeep>[2]) => {
    try {
      const r = await pickToKeep(chosen, title, theme);
      setLib(r.lib);
      setSaving(false);
      if (r.missing.length) setLost({ missing: r.missing, go: null });
      setMsg({ text: t("lib.saved", { title }) });
      return null;
    } catch (e) { return errText(e); }
  };
  const del = async (k: string) => {
    setPane(null);
    setLib(await remove(k));
    setMsg({ text: t("lib.deleted"), undo: k });
  };
  const out = async () => {
    setWork(t("lib.loading"));
    try {
      const r = await copyOut((done, all) => setWork(t("lib.copying", { done, all })));
      const a = document.createElement("a"), d = new Date();
      a.href = URL.createObjectURL(r.file);
      a.download = `thu-vien-cau-hoi-${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}.zip`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
      setMsg({ text: r.missing ? t("lib.copiedMissing", { n: r.n, m: r.missing }) : t("lib.copied", { n: r.n }) });
    } catch { setMsg({ text: t("lib.errCopyOut") }); } finally { setWork(null); }
  };
  const load = async (f: File) => {
    setWork(t("lib.copyLoading"));
    try {
      const r = await copyIn(f);
      setLib(r.lib);
      setMsg({ text: r.bad ? t("lib.loadedBad", { n: r.added, m: r.bad }) : t("lib.loaded", { n: r.added }) });
    } catch { setMsg({ text: t("lib.errCopyIn") }); } finally { setWork(null); }
  };

  const paneEntry = pane && pane !== "chosen" ? byKey.get(pane) : undefined;
  const off = busy || !!work;
  const loadBtn = (
    <label className={s.btn} data-file data-disabled={off || undefined}>
      <input type="file" accept=".zip,application/zip" aria-label={t("lib.copyIn")} data-testid="lib-load" disabled={off} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void load(f); }} />
      {t("lib.copyIn")}
    </label>
  );
  return (
    <main className={s.lib} data-pane={paneEntry || pane === "chosen" ? "" : undefined} onKeyDown={(e) => { if (e.key === "Escape" && pane && !saving && !lost) { e.stopPropagation(); closePane(); } }}>
      <div ref={scroller} className={s.scroll} onScroll={measure}>
        <header className={s.top}>
          <button type="button" className={s.back} aria-label={t("editor.back")} onClick={onBack}><Icon n="back" size={24} /></button>
          <h1 className="x">{t("lib.title")}</h1>
          {lib && rows.length > 0 && !onAdd && <button type="button" className={s.btn} disabled={off} onClick={() => void out()}>{t("lib.copyOut")}</button>}
          {lib && !onAdd && loadBtn}
        </header>
        {notes.map((n) => <p key={n} className={s.note} role="status">{n}</p>)}
        {!lib && <p className={s.blank} role="status">{step}</p>}
        {lib && !rows.length && <div className={s.blank}><p>{t("lib.empty")}</p>{onPlay && <a className={s.white} {...link("/host?edit")}>{t("home.newQuiz")}</a>}</div>}
        {lib && rows.length > 0 && (
          <>
            <div className={s.find}>
              <label className={s.search}><Icon n="search" /><input type="search" aria-label={t("lib.search")} placeholder={t("lib.search")} value={query} onChange={(e) => setQuery(e.target.value)} /></label>
              <select aria-label={t("lib.filterQuiz")} value={quiz} onChange={(e) => setQuiz(e.target.value)}><option value="">{t("lib.allQuizzes")}</option>{quizzes.map((z) => <option key={z.id} value={z.id}>{z.title}</option>)}</select>
              <select aria-label={t("lib.filterType")} value={type} onChange={(e) => setType(e.target.value)}><option value="">{t("lib.allTypes")}</option>{Object.entries(TYPE).map(([k, v]) => <option key={k} value={k}>{t(v)}</option>)}</select>
              <button type="button" className={s.btn} aria-pressed={fresh} onClick={() => setFresh(!fresh)}>{t("lib.unplayed")}</button>
            </div>
            <div className={s.bulk}>
              <p role="status" data-testid="lib-count">{t("lib.count", { n: found.length })}</p>
              <button type="button" className={s.btn} disabled={!found.length || (full && !allOn)} onClick={() => (allOn ? setSel(sel.filter((k) => !found.some((r) => r.e.k === k))) : addMany(free))}>{t(allOn ? "lib.unselectAll" : "lib.selectAll")}</button>
              <span className={s.rnd}><button type="button" className={s.btn} disabled={!free.length || full} onClick={random}>{t("lib.random")}</button>
                <input type="number" inputMode="numeric" min={1} max={max} aria-label={t("lib.randomN")} value={amount} onChange={(e) => setAmount(e.target.value)} /></span>
            </div>
            {!found.length && <p className={s.blank}>{t("lib.none")}</p>}
            <ol ref={list} className={s.list} aria-label={t("lib.list")} style={{ height: found.length * win.h }} onKeyDown={arrows}>
              {found.slice(from, to).map((r, n) => {
                const i = from + n;
                return <Row key={r.e.k} e={r.e} i={i} all={found.length} top={i * win.h} on={on.has(r.e.k)} open={pane === r.e.k} title={r.title} onTick={press} onOpen={openQ} />;
              })}
            </ol>
          </>
        )}
      </div>
      {paneEntry && lib && <QuestionPane e={paneEntry} quizzes={lib.quizzes} shown={shown} onShown={setShown} ticked={on.has(paneEntry.k)} canTick={!full} onTick={() => press(paneEntry.k)} onDelete={() => void del(paneEntry.k)} onClose={closePane} />}
      {pane === "chosen" && <ChosenPane list={chosen} onOrder={setSel} onClose={closePane} />}
      {msg && (
        <div className={s.toast} role="status"><span>{msg.text}</span>
          {msg.undo && <button type="button" onClick={() => { const k = msg.undo!; setMsg(null); void restore(k).then(setLib); }}>{t("editor.undo")}</button>}
        </div>
      )}
      {saving && lib && chosen[0] && <SaveSheet title={nameOf(chosen)} theme={themeOf(chosen[0], lib)} onSave={save} onClose={() => setSaving(false)} />}
      {lost && <Lost {...lost} onClose={() => setLost(null)} />}
      {(chosen.length > 0 || work) && <Strip><span role="status" data-onerow data-testid="lib-bar">{work ?? t("lib.bar", { n: chosen.length, m: roughMinutes(chosen.map((e) => e.q)) })}</span></Strip>}
      {chosen.length > 0 && (
        <Ctl primary={onAdd ? { label: t("lib.addTo"), onClick: () => void add(), disabled: off, keys: false } : { label: t("lib.play"), onClick: () => void play(), disabled: off, keys: false }}>
          {!onAdd && <Sec onClick={() => setSaving(true)} disabled={off}>{t("lib.save")}</Sec>}
          <Sec onClick={() => (pane === "chosen" ? closePane() : setPane("chosen"))}>{t("lib.chosen")}</Sec>
        </Ctl>
      )}
    </main>
  );
}

/** Which questions could not come along, before anything starts. */
function Lost({ missing, go, onClose }: { missing: { e: LibEntry; why?: Made["missing"][number]["why"] }[]; go: { label: string; act: () => void } | null; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  return (
    <dialog ref={box} className={s.sheet} aria-label={t("lib.missing", { n: missing.length })} data-panel data-testid="lib-lost" onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <h2>{t("lib.missing", { n: missing.length })}</h2>
      <ul className={s.lost}>{missing.map((m) => <li key={m.e.k}><span><Tex text={m.e.q.prompt} line /></span><small>{t(WHY[m.why ?? "image"])}</small></li>)}</ul>
      <div className={s.foot}>
        {go && <button type="button" className={s.white} onClick={go.act}>{go.label}</button>}
        <button type="button" className={s.btn} onClick={onClose}>{t(go ? "editor.back" : "lib.ok")}</button>
      </div>
    </dialog>
  );
}
