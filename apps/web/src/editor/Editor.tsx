/** Quiz editor: question list, the edited question, and the projector tile as the class will see it. */
import { lazy, Suspense, useEffect, useRef, useState, type ReactNode } from "react";
import { CHOICE_IDS, hasChoices, KEEPS, questionImages, questionMedia, resolveTheme, SONG_PROMPT, SONGS_MAX_BYTES, THEME_COLORS, TIMES, type Choice, type Keep, type Question, type Quiz, type QuizIssue, type Region } from "@harre/core";
import { newId, withIds } from "@harre/core/quiz/library.js";
import { importJsonText, importZip, issuesReport } from "@harre/core/quiz/import.js";
import { fetchSongs, MediaPack } from "../net/media";
import { t, type TextKey } from "../text/t";
import { Icon, type IconName } from "../ui/Icon";
import { compressImage, imagePath } from "../import/images";
import { markPlayed } from "../host/home/library";
import type { LibEntry } from "@harre/core/quiz/library.js";
import { enter } from "../host/room";
import { go, link, takeFile } from "../host/shell/nav";
import { Ctl, Sec, Shell } from "../host/shell/Shell";
import sh from "../host/shell/shell.module.css";
import { dropDraft, readDraft, writeDraft } from "./draft";
import { exportSaved, importSaved, listSaved, rememberSaved, saveQuiz } from "./store";
import type { Source } from "./song/SongCut";
import { ThemeTiles } from "./ThemeTiles";
import s from "./editor.module.css";

const Library = lazy(() => import("../host/library/Library").then((m) => ({ default: m.QuestionLibrary })));
const Preview = lazy(() => import("./Preview").then((m) => ({ default: m.Preview })));

/** waveforms and the encoder: only for who has a "Đoán nhạc" question open */
const SongCut = lazy(() => import("./song/SongCut"));

type Kind = Question["type"];
const SOUND = /\.(mp3|m4a|aac|wav|ogg|oga|opus|flac)$/i;
const isSound = (f: File) => f.type.startsWith("audio/") || SOUND.test(f.name);
/** a new quiz gets a colour of its own right away, so what the preview shows is what gets saved */
const blank = (): Quiz => ({ harre: 1, title: "", lang: "vi", theme: { color: THEME_COLORS[Math.floor(Math.random() * THEME_COLORS.length)]!, ground: "silk" }, questions: [newQ("choice", 1)] });
const mkChoices = (n: number): Choice[] => Array.from({ length: n }, (_, i) => ({ id: CHOICE_IDS[i]!, text: "", image: null, correct: i === 0 }));

function newQ(type: Kind, n: number): Question {
  const base = { qid: `q${n}`, id: newId(), prompt: "", image: null, timeMs: 20000, points: "standard" as const, explain: null };
  if (type === "choice" || type === "multi") return { ...base, type, choices: mkChoices(4) };
  if (type === "text") return { ...base, type, accept: [""], ignoreDiacritics: false };
  if (type === "order") return { ...base, type, items: ["", "", ""] };
  if (type === "pinpoint") return { ...base, type, regions: [] };
  if (type === "song") return { ...base, type, prompt: SONG_PROMPT, audio: null, choices: mkChoices(4) };
  return { ...base, type: "info", body: "", points: "none" };
}
function convert(q: Question, type: Kind): Question {
  const n = newQ(type, 1);
  const choices = hasChoices(q) ? q.choices : null;
  const out = { ...n, qid: q.qid, id: q.id, prompt: q.prompt, image: q.image, timeMs: q.timeMs, explain: q.explain, ...(q.keep && type === "choice" ? { keep: q.keep } : {}) } as Question;
  if (out.type === "order" && choices) out.items = [...choices.map((c) => c.text), "", "", ""].slice(0, Math.max(3, Math.min(6, choices.length)));
  if (type === "info") out.points = "none";
  else out.points = q.points === "none" ? "standard" : q.points;
  if (type === "song") { out.image = null; out.prompt ||= SONG_PROMPT; }
  else if (q.type === "song" && q.prompt === SONG_PROMPT) out.prompt = "";
  if (hasChoices(out) && choices) {
    out.choices = choices.map((c) => ({ ...c, ...(type === "song" ? { image: null } : {}) }));
    if (type !== "multi") out.choices.forEach((c, i) => (c.correct = c.correct && out.choices.findIndex((x) => x.correct) === i));
    if (type !== "multi" && !out.choices.some((c) => c.correct)) out.choices[0]!.correct = true;
  }
  return out;
}
const renumber = (qs: Question[]) => qs.map((q, i) => ({ ...q, qid: `q${i + 1}` }));

export function Editor({ quizId, copy: asCopy = false }: { quizId: string | null; copy?: boolean }) {
  const [quiz, setQuiz] = useState<Quiz>(blank);
  const [id, setId] = useState<string | null>(quizId);
  const [editKey, setEditKey] = useState<string | null>(null);
  const [images, setImages] = useState<Map<string, Blob>>(new Map());
  const uploaded = useRef(new Set<string>());
  const [issues, setIssues] = useState<QuizIssue[]>([]);
  /** questions of the file just opened whose pictures were not in it */
  const [lost, setLost] = useState<{ n: number; paths: string[] }[]>([]);
  const [status, setStatus] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState<string | null>(null);
  const [cur, setCur] = useState(0);
  const [menu, setMenu] = useState(false);
  const [drag, setDrag] = useState(false);
  const [undo, setUndo] = useState<{ text: string; back: (z: Quiz) => Quiz; images?: Map<string, Blob> } | null>(null);
  const [draftOn, setDraftOn] = useState(false);
  const [ready, setReady] = useState(!quizId);
  const draftKey = asCopy ? `copy:${quizId}` : (id ?? "new");
  /** the quiz as last loaded or saved: anything else is a draft */
  const clean = useRef<Quiz | null>(null);
  const loadedFrom = useRef<(() => void) | null>(null);

  // open: a file handed over from home, else the saved quiz (+ images from the media pack), then an unsaved draft on top
  useEffect(() => {
    let live = true;
    const file = takeFile();
    setEditKey(asCopy ? null : (listSaved().find((x) => x.id === quizId)?.editKey ?? null));
    if (asCopy) setId(null);
    void (async () => {
      let base: { quiz: Quiz; images: Map<string, Blob> } | null = null;
      if (quizId) {
        try {
          const r = await fetch(`/api/quiz/${quizId}`);
          if (!r.ok) throw new Error();
          const got = (await r.json()) as Quiz, z = { ...got, questions: withIds(got.questions) };
          const m = new Map<string, Blob>();
          const { hash } = (await (await fetch(`/api/quiz/${quizId}/media`)).json()) as { hash: string | null };
          if (hash) {
            const pack = new MediaPack(`/m/${quizId}/${hash}`);
            await pack.load();
            for (const it of pack.index()) m.set(it, pack.blob(it)!);
            for (const [p, b] of await fetchSongs(`/m/${quizId}/${hash}`, z.questions)) m.set(p, b);
          }
          base = { quiz: z, images: m };
        } catch {
          if (live) setStatus(t("editor.errLoad"));
        }
        if (!live) return;
        if (base) {
          if (!asCopy) for (const p of base.images.keys()) uploaded.current.add(p);
          setQuiz((clean.current = base.quiz));
          setImages(base.images);
        }
      }
      if (file) { setReady(true); return void importFile(file); }
      const d = await readDraft(asCopy ? `copy:${quizId}` : (quizId ?? "new"));
      if (!live) return;
      if (d) {
        setQuiz({ ...d.quiz, questions: withIds(d.quiz.questions) });
        setImages(d.images);
        setDraftOn(true);
        loadedFrom.current = () => { setQuiz((clean.current = base?.quiz ?? blank())); setImages(base?.images ?? new Map()); setCur(0); };
        setStatus(t("editor.draftRestored"));
      }
      setReady(true);
    })();
    return () => { live = false; };
  }, [quizId, asCopy]); // eslint-disable-line react-hooks/exhaustive-deps

  // autosave: every pause in typing writes a draft on this device
  useEffect(() => {
    if (!ready || busy) return;
    clean.current ??= quiz;
    if (quiz === clean.current) return;
    const tm = window.setTimeout(() => {
      const u = used(quiz);
      void writeDraft(draftKey, { quiz, images: new Map([...images].filter(([p]) => u.has(p))), at: Date.now() }).then((ok) => {
        if (ok) { setDraftOn(true); setStatus((x) => (x === null || x === t("editor.saved") || x === t("editor.draftRestored") ? t("editor.draftSaved") : x)); }
      });
    }, 500);
    return () => clearTimeout(tm);
  }, [quiz, images, draftKey, ready, busy]);
  const dropIt = () => { void dropDraft(draftKey); setDraftOn(false); setStatus(null); loadedFrom.current ? loadedFrom.current() : setQuiz((clean.current = blank())); loadedFrom.current = null; setCur(0); };

  useEffect(() => {
    if (!undo) return;
    const tm = window.setTimeout(() => setUndo(null), 9000);
    return () => clearTimeout(tm);
  }, [undo]);

  const setQ = (i: number, fn: (q: Question) => Question) => setQuiz((z) => ({ ...z, questions: z.questions.map((q, j) => (j === i ? fn(q) : q)) }));
  const patch = (i: number, p: Record<string, unknown>) => setQ(i, (q) => ({ ...q, ...p }) as Question);
  const move = (i: number, d: number) =>
    setQuiz((z) => {
      const qs = [...z.questions];
      const j = i + d;
      if (j < 0 || j >= qs.length) return z;
      [qs[i], qs[j]] = [qs[j]!, qs[i]!];
      return { ...z, questions: renumber(qs) };
    });
  const step = (i: number, d: number) => { move(i, d); setCur(i + d); };
  const del = (i: number) => {
    const gone = quiz.questions[i]!;
    setQuiz((z) => ({ ...z, questions: renumber(z.questions.filter((_, j) => j !== i)) }));
    setCur((c) => Math.max(0, c > i || c === quiz.questions.length - 1 ? c - 1 : c));
    setUndo({ text: t("editor.deleted", { n: i + 1 }), back: (z) => { const qs = [...z.questions]; qs.splice(i, 0, gone); setCur(Math.min(i, qs.length - 1)); return { ...z, questions: renumber(qs) }; } });
  };
  /** a removed choice, item, area or picture: undo puts the whole question back as it was */
  const drop = (i: number, fn: (q: Question) => Question) => {
    const was = quiz.questions[i]!;
    setQ(i, fn);
    setUndo({ text: t("editor.removed"), back: (z) => ({ ...z, questions: z.questions.map((q) => (q.qid === was.qid ? was : q)) }) });
  };
  const add = () => {
    setQuiz((z) => ({ ...z, questions: [...z.questions, newQ("choice", z.questions.length + 1)] }));
    setCur(quiz.questions.length);
  };

  const [lib, setLib] = useState(false);
  /** copies of library questions go in after the current one */
  const addFrom = async (list: LibEntry[]) => {
    const { fullPictures } = await import("../host/library/store");
    const { pics, missing } = await fullPictures(list);
    const ok = list.filter((e) => !missing.some((m) => m.k === e.k));
    const at = Math.min(cur, quiz.questions.length - 1) + 1;
    const blankOnly = quiz.questions.length === 1 && !quiz.questions[0]!.prompt.trim() && !quiz.questions[0]!.image; // the empty first question of a new quiz gives way
    setImages((m) => new Map([...m, ...pics]));
    setQuiz((z) => ({ ...z, questions: renumber([...(blankOnly ? [] : z.questions.slice(0, at)), ...ok.map((e) => ({ ...e.q, id: newId() })), ...(blankOnly ? [] : z.questions.slice(at))]) }));
    if (ok.length) setCur(blankOnly ? 0 : at);
    return missing;
  };
  const addImage = async (file: Blob): Promise<string | null> => {
    setStatus(t("editor.imageBusy"));
    try {
      const blob = await compressImage(file);
      const path = await imagePath(blob);
      setImages((m) => new Map(m).set(path, blob));
      setStatus(null);
      return path;
    } catch {
      setStatus(t("editor.errImage"));
      return null;
    }
  };

  /** sound files chosen here, by question id: the quiz keeps the cut alone */
  const [sources, setSources] = useState<ReadonlyMap<string, Source>>(new Map());
  const srcNow = useRef(sources);
  srcNow.current = sources;
  /** cuts that are not there yet: nothing is saved without them */
  const [cutting, setCutting] = useState(0);
  const takeSong = (q: Question, file: File) => setSources((m) => new Map(m).set(q.id!, { file, start: 0 }));
  const gotCut = (qid: string, src: Source, c: { path: string; blob: Blob; timeMs: number }) => {
    if (srcNow.current.get(qid) !== src) return; // another file has been chosen since
    setImages((m) => new Map(m).set(c.path, c.blob));
    setQuiz((z) => ({ ...z, questions: z.questions.map((q) => (q.id === qid && q.type === "song" ? { ...q, audio: c.path, timeMs: c.timeMs, start: undefined } : q)) }));
  };

  const importFile = async (f: File) => {
    setBusy(true);
    setStatus(t("editor.importing"));
    setIssues([]);
    setLost([]);
    try {
      const bytes = new Uint8Array(await f.arrayBuffer());
      const isZip = /\.zip$/i.test(f.name) || f.type.includes("zip") || (bytes[0] === 0x50 && bytes[1] === 0x4b); // "PK"
      const r = isZip ? importZip(bytes) : importJsonText(new TextDecoder().decode(bytes));
      if (!r.ok) return setIssues(r.issues), setStatus(null);
      const m = new Map<string, Blob>();
      const rename = new Map<string, string>(), broken = new Set<string>();
      for (const [p, bytes] of r.images) {
        const type = /\.png$/i.test(p) ? "image/png" : /\.jpe?g$/i.test(p) ? "image/jpeg" : /\.gif$/i.test(p) ? "image/gif" : /\.svg$/i.test(p) ? "image/svg+xml" : "image/webp";
        const blob = await compressImage(new Blob([bytes as BlobPart], { type })).catch(() => null);
        if (!blob) { broken.add(p); continue; } // the file is there but no picture: as good as missing
        const np = await imagePath(blob);
        rename.set(p, np);
        m.set(np, blob);
      }
      const fix = (p: string | null) => (p && rename.get(p)) || null;
      // songs come whole: each question gets its cut, one file is read once
      const cuts = new Map<string, { path: string; timeMs: number }>(), full = new Map<string, File>();
      for (const [p, bytes] of r.audio) {
        const mod = await import("./song/cut"), file = new File([bytes as BlobPart], p.split("/").pop()!), b = await mod.readSong(file).catch(() => null);
        if (!b) { broken.add(p); continue; }
        full.set(p, file);
        for (const q of r.quiz.questions) {
          if (q.type !== "song" || q.audio !== p) continue;
          const len = mod.fitLength(b, q.timeMs / 1000), c = await mod.cutSong(b, mod.fitStart(b, q.start ?? 0, len), len);
          m.set(c.path, c.blob);
          cuts.set(q.qid, { path: c.path, timeMs: len * 1000 });
        }
      }
      const questions = r.quiz.questions.map((q) => {
        const c = { ...q, image: fix(q.image), explain: q.explain ? { ...q.explain, image: fix(q.explain.image) } : null } as Question;
        if (c.type === "choice" || c.type === "multi") c.choices = c.choices.map((x) => ({ ...x, image: fix(x.image) }));
        if (c.type === "song") { const cut = cuts.get(q.qid); c.audio = cut?.path ?? null; c.timeMs = cut?.timeMs ?? c.timeMs; c.start = undefined; }
        return c;
      });
      const lack = new Map(r.missing.map((x) => [x.n, x.paths]));
      r.quiz.questions.forEach((q, k) => { const bad = questionMedia(q).filter((p) => broken.has(p)); if (bad.length) lack.set(k + 1, [...new Set([...(lack.get(k + 1) ?? []), ...bad])]); });
      setLost([...lack].sort((a, b) => a[0] - b[0]).map(([n, paths]) => ({ n, paths })));
      const old = quiz, oldImages = images;
      if (old.title || old.questions.some((q) => q.prompt)) setUndo({ text: t("editor.replaced"), back: () => old, images: oldImages });
      const made = withIds(questions);
      setQuiz({ ...r.quiz, theme: { ...old.theme, ...r.quiz.theme }, questions: made });
      // the whole songs are at hand in this visit: the windows can still be moved
      setSources(new Map(r.quiz.questions.flatMap((q, k) => {
        const file = q.type === "song" && q.audio ? full.get(q.audio) : undefined, cut = cuts.get(q.qid);
        return file && cut ? [[made[k]!.id!, { file, start: (q as { start?: number }).start ?? 0, cut: `${(q as { start?: number }).start ?? 0}|${cut.timeMs / 1000}` }]] : [];
      })));
      setImages(m);
      setCur(0);
      setGuide(null);
      uploaded.current = new Set();
      setId(null);
      setEditKey(null);
      setStatus(null);
    } catch {
      setIssues([{ path: f.name, code: "invalid", message: "could not read the file" }]);
      setStatus(null);
    } finally {
      setBusy(false);
    }
  };

  const used = (z: Quiz) => new Set(z.questions.flatMap(questionMedia));
  const doSave = async (): Promise<{ id: string; editKey: string } | null> => {
    const heavy = [...used(quiz)].reduce((n, p) => n + (p.startsWith("audio/") ? (images.get(p)?.size ?? 0) : 0), 0);
    if (heavy > SONGS_MAX_BYTES) return setStatus(t("editor.songsFull")), null;
    setBusy(true);
    setStatus(t("editor.saving"));
    setIssues([]);
    try {
      const u = used(quiz);
      const res = await saveQuiz({ quiz, id, editKey, images: new Map([...images].filter(([p]) => u.has(p))), uploaded: uploaded.current });
      if (!res.ok) {
        setIssues(res.issues ?? []);
        setStatus(t(res.error === "slow" ? "net.tooMany" : res.error === "songs_full" ? "editor.songsFull" : res.error === "too_many" ? "editor.filesFull" : "editor.errSave"));
        return null;
      }
      setId(res.id);
      setEditKey(res.editKey);
      rememberSaved({ id: res.id, editKey: res.editKey, title: quiz.title, n: quiz.questions.length, theme: quiz.theme ?? {} });
      // the library takes every question in by itself; it never holds up a save
      await import("../host/library/store").then((m) => m.noteSaved(res.id, quiz, images)).catch(() => {});
      clean.current = quiz;
      loadedFrom.current = null;
      void dropDraft(draftKey);
      void dropDraft(res.id);
      setDraftOn(false);
      history.replaceState(null, "", `/host?edit=${res.id}`);
      setStatus(t("editor.saved"));
      return res;
    } catch {
      setStatus(t("editor.errSave"));
      return null;
    } finally {
      setBusy(false);
    }
  };
  const play = async () => {
    const r = await doSave();
    if (!r) return;
    setStatus(t("editor.starting"));
    const res = await fetch("/api/rooms", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ quizId: r.id }) });
    if (!res.ok) return setStatus(t(res.status === 429 ? "net.tooMany" : "host.errCreate"));
    enter({ ...((await res.json()) as { code: string; hostKey: string }), quizId: r.id });
    markPlayed(r.id, "classic");
    go("/host");
  };
  const share = async () => {
    const r = await doSave();
    if (r) await copy(`${location.origin}/q/${r.id}`, t("editor.shareCopied"));
  };
  const duplicate = () => {
    setId(null);
    setEditKey(null);
    uploaded.current = new Set();
    history.replaceState(null, "", "/host?edit");
  };
  const openGuide = async () => {
    if (guide) return setGuide(null);
    setGuide((await import("../../../../docs/spec/ai-guide.md?raw")).default);
  };
  const guideFile = () => {
    const a = document.createElement("a"), url = URL.createObjectURL(new Blob([guide!], { type: "text/plain;charset=utf-8" }));
    a.href = url;
    a.download = "huong-dan-ra-de-harre.txt";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const [manual, setManual] = useState<string | null>(null);
  /** clipboard is blocked in some in-app browsers: then the text is shown to copy by hand */
  const copy = async (text: string, done: string = t("editor.copied")) => {
    try { await navigator.clipboard.writeText(text); setManual(null); setStatus(done); } catch { setManual(text); setStatus(t("editor.copyFailed")); }
  };
  const errText = (i: QuizIssue) => {
    const k = `quizErr.${i.code}` as TextKey;
    return `${t(k) ?? i.code}${i.code === "image_missing" ? ` (${i.message.split(": ").pop()})` : ""}`;
  };
  const urls = useRef(new Map<Blob, string>());
  useEffect(() => { const m = urls.current; return () => m.forEach((u) => URL.revokeObjectURL(u)); }, []);
  const urlOf = (p: string | null) => {
    const b = p ? images.get(p) : null;
    if (!b) return null;
    let u = urls.current.get(b);
    if (!u) urls.current.set(b, (u = URL.createObjectURL(b)));
    return u;
  };

  const i = Math.min(cur, quiz.questions.length - 1), q = quiz.questions[i]!;
  const theme = resolveTheme(quiz.theme, id ?? quizId ?? "");
  const noTitle = !quiz.title.trim(), notYet = busy || noTitle || cutting > 0;
  const onDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setDrag(false);
    const f = e.dataTransfer.files[0];
    if (!f) return;
    if (isSound(f)) {
      if (q.type === "song") return takeSong(q, f);
      const made = newQ("song", 1), empty = quiz.questions.length === 1 && !q.prompt.trim() && !q.image; // the empty first question of a new quiz gives way
      setQuiz((z) => ({ ...z, questions: renumber(empty ? [made] : [...z.questions.slice(0, i + 1), made, ...z.questions.slice(i + 1)]) }));
      setCur(empty ? 0 : i + 1);
      return takeSong(made, f);
    }
    if (!f.type.startsWith("image/")) return importFile(f);
    if (q.type === "song") return;
    const p = await addImage(f);
    if (p) patch(i, { image: p });
  };
  const files = ".json,.zip,application/json,application/zip";
  return (
    <Shell keys={false} menuOpen={menu} onMenu={setMenu} menuLabel={t("settings.menu")} strip={<span role="status" data-testid="status" className={s.status}>{status}</span>}
      menu={
        <div className={sh.rows} onClick={() => setMenu(false)}>
          <button type="button" onClick={() => go("/host")}><Icon n="back" />{t("editor.back")}</button>
          <button type="button" disabled={notYet} onClick={() => void share()}><Icon n="copy" />{t("editor.share")}</button>
          {id && <button type="button" onClick={duplicate}><Icon n="plus" />{t("editor.duplicate")}</button>}
          {draftOn && <button type="button" onClick={dropIt}><Icon n="trash" />{t("editor.draftDrop")}</button>}
          <button type="button" onClick={() => void copy(exportSaved())}><Icon n="exit" />{t("editor.exportList")}</button>
          <span onClick={(e) => e.stopPropagation()}>
            <FileButton icon="file" accept=".json" label={t("editor.importList")} onFile={async (f) => {
              setMenu(false);
              try { setStatus(t("editor.listImported", { n: importSaved(await f.text()) })); } catch { setStatus(t("editor.errLoad")); }
            }} />
          </span>
        </div>
      }>
      {lib && <Suspense fallback={null}><Library max={100 - quiz.questions.length} onBack={() => setLib(false)} onAdd={addFrom} /></Suspense>}
      {!lib && <main className={s.ed} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }} onDrop={(e) => void onDrop(e)}
        onKeyDown={(e) => { if ((e.ctrlKey || e.metaKey) && e.key === "s") { e.preventDefault(); if (!notYet) void doSave(); } }}>
        <header className={s.top}>
          <a className={s.back} aria-label={t("editor.back")} {...link("/host")}><Icon n="back" size={24} /></a>
          <h1 className={s.sr}>{t("editor.title")}</h1>
          <input className={s.title} aria-label={t("editor.quizTitle")} placeholder={t("editor.quizTitle")} value={quiz.title} maxLength={120} onChange={(e) => setQuiz({ ...quiz, title: e.target.value })} />
          <span className={s.tools}>
            <FileButton icon="file" accept={files} testId="file" disabled={busy} label={t("editor.importFile")} onFile={importFile} />
            <button type="button" className={s.btn} aria-expanded={!!guide} onClick={() => void openGuide()}>{t("editor.aiGuide")}</button>
          </span>
        </header>

        {guide && (
          <section className={s.guide} aria-label={t("editor.guideTitle")}>
            <ol>
              <li><b>1</b><span>{t("editor.guideStep1")}</span><button type="button" className={s.btn} onClick={guideFile}><Icon n="file" />{t("editor.aiGuideFile")}</button></li>
              <li><b>2</b><span>{t("editor.guideStep2")}</span></li>
              <li data-drop><b>3</b><span>{t("editor.guideStep3")}</span><FileButton icon="file" accept={files} label={t("editor.chooseFile")} onFile={importFile} /></li>
            </ol>
            <button type="button" className={s.ico} aria-label={t("editor.guideClose")} onClick={() => setGuide(null)}><Icon n="close" /></button>
          </section>
        )}
        {manual && <textarea className={s.manual} readOnly rows={5} value={manual} aria-label={t("editor.copyFailed")} onFocus={(e) => e.target.select()} />}
        {lost.length > 0 && (
          <section role="status" data-testid="lost" className={s.issues}>
            <p>{t("editor.lostTitle")}</p>
            <ul>{lost.map((x) => <li key={x.n}>{t("editor.lostItem", { n: x.n, files: x.paths.join(", ") })}</li>)}</ul>
            <button type="button" className={s.btn} onClick={() => setLost([])}><Icon n="close" />{t("editor.lostClose")}</button>
          </section>
        )}
        {issues.length > 0 && (
          <section role="alert" data-testid="issues" className={s.issues}>
            <p>{t("editor.importErrors")}</p>
            <ul>{issues.map((x, n) => <li key={n}>{t("editor.errorAtPath", { path: x.path || "(root)", message: errText(x) })}</li>)}</ul>
            <button type="button" className={s.btn} onClick={() => void copy(issuesReport(issues, errText))}><Icon n="copy" />{t("editor.copyReport")}</button>
          </section>
        )}

        <div className={s.cols}>
          <nav className={s.list} aria-label={t("editor.questionList")}>
            <ol>
              {quiz.questions.map((x, j) => (
                <li key={j}><button type="button" data-testid="qitem" aria-current={j === i || undefined} aria-label={`${t("editor.questionN", { n: j + 1 })}: ${x.prompt || t("editor.emptyPrompt")}`} onClick={() => setCur(j)}>
                  <b>{j + 1}</b><span data-empty={!x.prompt || undefined}>{x.prompt || t("editor.emptyPrompt")}</span>
                </button></li>
              ))}
            </ol>
            <button type="button" className={s.addQ} onClick={add}><Icon n="plus" /><span>{t("editor.addQuestion")}</span></button>
            <button type="button" className={s.addQ} data-quiet disabled={quiz.questions.length >= 100} onClick={() => setLib(true)}><Icon n="library" /><span>{t("lib.fromLibrary")}</span></button>
          </nav>
          <div className={s.side}>
            <Suspense fallback={<div className={s.preview} />}><Preview q={q} i={i} total={quiz.questions.length} title={quiz.title} theme={theme} img={urlOf} /></Suspense>
            <div className={s.look}>
              {q.type !== "info" && <Points value={q.points} onChange={(points) => patch(i, { points })} />}
              <ThemeTiles theme={theme} onChange={(th) => setQuiz((z) => ({ ...z, theme: th }))} />
            </div>
          </div>
          <QuestionForm key={i} i={i} q={q} n={quiz.questions.length} img={urlOf} onPatch={(p) => patch(i, p)} onType={(k) => setQ(i, (x) => convert(x, k))}
            onMove={(d) => step(i, d)} onDel={() => del(i)} onPick={addImage} setQ={(fn) => setQ(i, fn)} drop={(fn) => drop(i, fn)}
            song={q.type === "song" && (
              <Suspense fallback={null}>
                <SongCut key={q.id} source={sources.get(q.id!)} audio={(q.audio && images.get(q.audio)) || null} path={q.audio} ms={q.timeMs} onCut={(src, c) => gotCut(q.id!, src, c)} onBusy={(d) => setCutting((n) => n + d)}>
                  <FileButton icon="file" accept="audio/*,.mp3,.m4a,.wav,.ogg,.flac" testId="song-file" label={t(q.audio || sources.has(q.id!) ? "song.other" : "song.pick")} onFile={(f) => takeSong(q, f)} />
                </SongCut>
              </Suspense>
            )} />
        </div>
      </main>}
      {undo && !lib && (
        <div className={s.undo} role="status">
          <span>{undo.text}</span>
          <button type="button" onClick={() => { setQuiz(undo.back); if (undo.images) setImages(undo.images); setUndo(null); }}>{t("editor.undo")}</button>
        </div>
      )}
      {drag && <div className={s.dropping} onDragLeave={() => setDrag(false)} onDragOver={(e) => e.preventDefault()} onDrop={(e) => void onDrop(e)}><Icon n="file" size={40} />{t("editor.dropImage")}</div>}
      {!lib && <Ctl primary={{ label: t("editor.play"), onClick: () => void play(), disabled: notYet }}><Sec onClick={() => void doSave()} disabled={notYet}>{t("editor.save")}</Sec></Ctl>}
    </Shell>
  );
}

/** Our own file button: the native one speaks the browser's language. The input stays focusable. */
function FileButton({ label, accept, onFile, icon, testId, disabled, iconOnly }: { label: string; accept: string; onFile: (f: File) => void; icon: IconName; testId?: string; disabled?: boolean; iconOnly?: boolean }) {
  return (
    <label className={iconOnly ? s.ico : s.btn} data-file data-disabled={disabled || undefined}>
      <input type="file" accept={accept} aria-label={label} data-testid={testId} disabled={disabled} onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onFile(f); }} />
      <Icon n={icon} />{!iconOnly && label}
    </label>
  );
}

interface FormProps {
  i: number;
  n: number;
  q: Question;
  img: (p: string | null) => string | null;
  onPatch: (p: Record<string, unknown>) => void;
  setQ: (fn: (q: Question) => Question) => void;
  /** like setQ, for removals: offers undo */
  drop: (fn: (q: Question) => Question) => void;
  onType: (k: Kind) => void;
  onMove: (d: number) => void;
  onDel: () => void;
  onPick: (f: Blob) => Promise<string | null>;
  /** file and cut of a song question */
  song: ReactNode;
}
const KINDS: [Kind, TextKey][] = [["choice", "editor.typeChoice"], ["multi", "editor.typeMulti"], ["text", "editor.typeText"], ["order", "editor.typeOrder"], ["pinpoint", "editor.typePinpoint"], ["song", "editor.typeSong"], ["info", "editor.typeInfo"]];

function QuestionForm({ i, n, q, img, onPatch, setQ, drop, onType, onMove, onDel, onPick, song }: FormProps) {
  const choices = hasChoices(q) ? q.choices : null, one = q.type !== "multi";
  const setChoice = (j: number, p: Partial<Choice>) =>
    setQ((x) => {
      if (!hasChoices(x)) return x;
      return { ...x, choices: x.choices.map((c, k) => (k === j ? { ...c, ...p } : x.type !== "multi" && p.correct ? { ...c, correct: false } : c)) } as Question;
    });
  const pick = (cb: (path: string) => void) => (f: File) => void onPick(f).then((p) => p && cb(p));
  const src = img(q.image);
  return (
    <section className={s.form} aria-label={t("editor.questionN", { n: i + 1 })} data-testid="question">
      <div className={s.qhead}>
        <h2>{t("editor.questionN", { n: i + 1 })}</h2>
        <select aria-label={t("editor.type")} value={q.type} onChange={(e) => onType(e.target.value as Kind)}>
          {KINDS.map(([k, key]) => <option key={k} value={k}>{t(key)}</option>)}
        </select>
        <button type="button" className={s.ico} aria-label={t("editor.moveUp")} data-tip={t("editor.moveUp")} onClick={() => onMove(-1)} disabled={i === 0}><Icon n="up" /></button>
        <button type="button" className={s.ico} aria-label={t("editor.moveDown")} data-tip={t("editor.moveDown")} onClick={() => onMove(1)} disabled={i === n - 1}><Icon n="down" /></button>
        <button type="button" className={s.ico} aria-label={t("editor.delete")} data-tip={t("editor.delete")} onClick={onDel} disabled={n === 1}><Icon n="trash" /></button>
      </div>
      <label className={s.field}>{t("editor.prompt")}
        <textarea className={s.prompt} rows={2} maxLength={300} value={q.prompt} onChange={(e) => onPatch({ prompt: e.target.value })} />
      </label>
      {song || <div className={s.row}>
        <FileButton icon="image" accept="image/*" label={t("editor.pickImage")} onFile={pick((p) => onPatch({ image: p }))} />
        {src && <><img className={s.thumb} src={src} alt="" /><button type="button" className={s.btn} onClick={() => drop((x) => ({ ...x, image: null }))}>{t("editor.removeImage")}</button></>}
      </div>}
      {q.type === "info" && (
        <label className={s.field}>{t("editor.body")}
          <textarea rows={3} maxLength={600} value={q.body} onChange={(e) => onPatch({ body: e.target.value })} />
        </label>
      )}
      {choices && (
        <div className={s.opts}>
          {choices.map((c, j) => (
            <div key={j} className={s.opt} data-i={j} data-ok={c.correct || undefined}>
              <b aria-hidden="true">{"ABCDEF"[j]}</b>
              <input className={s.txt} value={c.text} maxLength={120} aria-label={t("editor.choice", { n: j + 1 })} placeholder={t("editor.choice", { n: j + 1 })} onChange={(e) => setChoice(j, { text: e.target.value })} />
              {c.image && img(c.image) && <button type="button" className={s.mini} aria-label={t("editor.removeImage")} data-tip={t("editor.removeImage")} onClick={() => drop((x) => (x.type === "choice" || x.type === "multi" ? { ...x, choices: x.choices.map((y, k) => (k === j ? { ...y, image: null } : y)) } : x))}><img src={img(c.image)!} alt="" /></button>}
              {q.type !== "song" && <FileButton iconOnly icon="image" accept="image/*" label={t("editor.choiceImage", { n: j + 1 })} onFile={pick((p) => setChoice(j, { image: p }))} />}
              {choices.length > 2 && (
                <button type="button" className={s.ico} aria-label={`${t("editor.delete")} ${"ABCDEF"[j]}`} onClick={() => drop((x) => (hasChoices(x) ? ({ ...x, choices: x.choices.filter((_, k) => k !== j).map((y, k) => ({ ...y, id: CHOICE_IDS[k]!, correct: x.type !== "multi" && !x.choices.some((z, k2) => k2 !== j && z.correct) ? k === 0 : y.correct })) } as Question) : x))}><Icon n="trash" /></button>
              )}
              <label className={s.ok}>
                <input type={one ? "radio" : "checkbox"} name={`c${i}`} checked={c.correct} onChange={(e) => setChoice(j, { correct: one ? true : e.target.checked })} aria-label={`${t("editor.correct")} ${"ABCDEF"[j]}`} />
                <span><Icon n="check" />{t("editor.correct")}</span>
              </label>
            </div>
          ))}
          {choices.length < 6 && (
            <button type="button" className={s.btn} onClick={() => setQ((x) => (hasChoices(x) ? ({ ...x, choices: [...x.choices, { id: CHOICE_IDS[x.choices.length]!, text: "", image: null, correct: false }] } as Question) : x))}><Icon n="plus" />{t("editor.addChoice")}</button>
          )}
        </div>
      )}
      {q.type === "order" && (
        <div className={s.opts}>
          <p className={s.note}>{t("editor.orderHint")}</p>
          {q.items.map((it, j) => (
            <div key={j} className={s.opt} data-num>
              <b aria-hidden="true">{j + 1}</b>
              <input className={s.txt} value={it} maxLength={120} aria-label={t("editor.orderItem", { n: j + 1 })} placeholder={t("editor.orderItem", { n: j + 1 })}
                onChange={(e) => setQ((x) => (x.type === "order" ? { ...x, items: x.items.map((y, k) => (k === j ? e.target.value : y)) } : x))} />
              {q.items.length > 3 && <button type="button" className={s.ico} aria-label={`${t("editor.delete")} ${j + 1}`} onClick={() => drop((x) => (x.type === "order" ? { ...x, items: x.items.filter((_, k) => k !== j) } : x))}><Icon n="trash" /></button>}
            </div>
          ))}
          {q.items.length < 6 && <button type="button" className={s.btn} onClick={() => setQ((x) => (x.type === "order" ? { ...x, items: [...x.items, ""] } : x))}><Icon n="plus" />{t("editor.addItem")}</button>}
        </div>
      )}
      {q.type === "pinpoint" && (
        src ? <RegionDraw src={src} regions={q.regions} onChange={(regions) => onPatch({ regions })} onRemove={(j) => drop((x) => (x.type === "pinpoint" ? { ...x, regions: x.regions.filter((_, k) => k !== j) } : x))} /> : <p className={s.note}>{t("editor.pinNeedImage")}</p>
      )}
      {q.type === "text" && (
        <>
          <label className={s.field}>{t("editor.accept")}
            <textarea rows={3} value={q.accept.join("\n")} onChange={(e) => onPatch({ accept: e.target.value.split("\n").slice(0, 10) })} />
          </label>
          <label className={sh.sw}>{t("editor.ignoreDiacritics")}<input type="checkbox" checked={q.ignoreDiacritics} onChange={(e) => onPatch({ ignoreDiacritics: e.target.checked })} /></label>
        </>
      )}
      {q.type !== "info" && q.type !== "song" && (
        <div className={s.field}>{t("editor.time")}<Seconds ms={q.timeMs} onChange={(timeMs) => onPatch({ timeMs })} /></div>
      )}
      {q.type === "choice" && (
        <label className={s.keep}><span>{t("editor.keep")}</span>
          <select data-testid="q-keep" data-none={!q.keep || undefined} value={q.keep ?? ""} onChange={(e) => onPatch({ keep: (e.target.value || undefined) as Keep | undefined })}>
            {(["", ...KEEPS] as const).map((k) => <option key={k} value={k}>{t(`cup.level.${k || "none"}`)}</option>)}
          </select>
        </label>
      )}
      <label className={s.field}>{t("editor.explain")}
        <textarea rows={2} maxLength={1500} value={q.explain?.text ?? ""} onChange={(e) => onPatch({ explain: e.target.value || q.explain?.image ? { text: e.target.value, image: q.explain?.image ?? null } : null })} />
      </label>
    </section>
  );
}

const POINTS: [Question["points"], TextKey, number?][] = [["standard", "editor.pointsStandard"], ["double", "editor.pointsDouble", 2], ["triple", "editor.pointsTriple", 3], ["quadruple", "editor.pointsQuadruple", 4], ["none", "editor.pointsNone"]];
/** What the question is worth, as the cards the class will see. */
function Points({ value, onChange }: { value: Question["points"]; onChange: (p: Question["points"]) => void }) {
  return (
    <div className={s.points} role="group" aria-label={t("editor.points")}>
      {POINTS.map(([k, key, x]) => (
        <button key={k} type="button" aria-pressed={value === k} aria-label={t(key)} data-tip={x ? t(key) : undefined} onClick={() => onChange(k)}>{x ? <img src={`/3d/cut/x${x}.webp`} alt="" /> : t(key)}</button>
      ))}
    </div>
  );
}

/** Only the lengths that have a track of their own. */
function Seconds({ ms, onChange }: { ms: number; onChange: (ms: number) => void }) {
  return (
    <div className={s.times} role="group" aria-label={t("editor.time")}>
      {TIMES.map((n) => <button key={n} type="button" aria-pressed={n * 1000 === ms} onClick={() => onChange(n * 1000)}>{n}</button>)}
    </div>
  );
}

/** Draw correct areas on the image by dragging (0–1 coordinates, so they survive any image size). */
function RegionDraw({ src, regions, onChange, onRemove }: { src: string; regions: Region[]; onChange: (r: Region[]) => void; onRemove: (j: number) => void }) {
  const box = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<Region | null>(null);
  const start = useRef<[number, number] | null>(null);
  const at = (e: React.PointerEvent): [number, number] => {
    const r = box.current!.getBoundingClientRect();
    const c = (v: number) => Math.min(1, Math.max(0, v));
    return [c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)];
  };
  const rect = (a: [number, number], b: [number, number]): Region => ({ x: Math.min(a[0], b[0]), y: Math.min(a[1], b[1]), w: Math.abs(a[0] - b[0]), h: Math.abs(a[1] - b[1]) });
  const pct = (n: number) => `${n * 100}%`;
  const show = (r: Region, k: string | number, dim = false) => (
    <b key={k} style={{ position: "absolute", left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h), borderRadius: 6, border: "3px solid var(--c2)", background: "color-mix(in oklch, var(--c2) 25%, transparent)", opacity: dim ? 0.6 : 1, boxSizing: "border-box" }} />
  );
  return (
    <div className={s.opts}>
      <p className={s.note}>{t("editor.regionHint")}</p>
      <div ref={box} data-testid="region-draw" style={{ position: "relative", display: "inline-block", lineHeight: 0, maxWidth: 560, borderRadius: 14, overflow: "hidden", justifySelf: "start", touchAction: "none", cursor: "crosshair", userSelect: "none" }}
        onPointerDown={(e) => { if (regions.length >= 10) return; e.currentTarget.setPointerCapture(e.pointerId); start.current = at(e); setDraft({ ...rect(start.current, start.current) }); }}
        onPointerMove={(e) => { if (start.current) setDraft(rect(start.current, at(e))); }}
        onPointerUp={(e) => {
          if (!start.current) return;
          const r = rect(start.current, at(e));
          start.current = null;
          setDraft(null);
          if (r.w > 0.01 && r.h > 0.01) onChange([...regions, r].map((x) => ({ x: round(x.x), y: round(x.y), w: round(x.w), h: round(x.h) })));
        }}
        onPointerCancel={() => { start.current = null; setDraft(null); }}>
        <img src={src} alt="" draggable={false} style={{ maxWidth: "100%", display: "block" }} />
        {regions.map((r, j) => show(r, j))}
        {draft && show(draft, "d", true)}
      </div>
      {regions.map((_, j) => (
        <div key={j} className={s.region}>
          <span>{t("editor.regionN", { n: j + 1 })}</span>
          <button type="button" className={s.ico} aria-label={`${t("editor.delete")} ${j + 1}`} onClick={() => onRemove(j)}><Icon n="trash" /></button>
        </div>
      ))}
    </div>
  );
}
const round = (n: number) => Math.round(n * 10000) / 10000;
