import { useEffect, useRef, useState, type ReactNode } from "react";
import { CHOICE_IDS, type Choice, type Question, type Quiz, type QuizIssue, type Region } from "@harre/core";
import { importJsonText, importZip, issuesReport } from "@harre/core/quiz/import.js";
import { MediaPack } from "../net/media";
import { t, type TextKey } from "../text/t";
import { Rich } from "../ui/Rich";
import { compressImage, imagePath } from "../import/images";
import "./editor.css";
import { exportSaved, importSaved, listSaved, rememberSaved, saveQuiz } from "./store";

type Kind = Question["type"];
const blank = (): Quiz => ({ harre: 1, title: "", lang: "vi", questions: [newQ("choice", 1)] });
const mkChoices = (n: number): Choice[] => Array.from({ length: n }, (_, i) => ({ id: CHOICE_IDS[i]!, text: "", image: null, correct: i === 0 }));

function newQ(type: Kind, n: number): Question {
  const base = { qid: `q${n}`, prompt: "", image: null, timeMs: 20000, points: "standard" as const, explain: null };
  if (type === "choice" || type === "multi") return { ...base, type, choices: mkChoices(4) };
  if (type === "text") return { ...base, type, accept: [""], ignoreDiacritics: false };
  if (type === "order") return { ...base, type, items: ["", "", ""] };
  if (type === "pinpoint") return { ...base, type, regions: [] };
  return { ...base, type: "info", body: "", points: "none" };
}
function convert(q: Question, type: Kind): Question {
  const n = newQ(type, 1);
  const choices = q.type === "choice" || q.type === "multi" ? q.choices : null;
  const out = { ...n, qid: q.qid, prompt: q.prompt, image: q.image, timeMs: q.timeMs, explain: q.explain } as Question;
  if (out.type === "order" && choices) out.items = [...choices.map((c) => c.text), "", "", ""].slice(0, Math.max(3, Math.min(6, choices.length)));
  if (type === "info") out.points = "none";
  else out.points = q.points === "none" ? "standard" : q.points;
  if ((out.type === "choice" || out.type === "multi") && choices) {
    out.choices = choices.map((c) => ({ ...c }));
    if (out.type === "choice") out.choices.forEach((c, i) => (c.correct = c.correct && out.choices.findIndex((x) => x.correct) === i));
    if (out.type === "choice" && !out.choices.some((c) => c.correct)) out.choices[0]!.correct = true;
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
  const [status, setStatus] = useState<ReactNode>(null);
  const [busy, setBusy] = useState(false);
  const [guide, setGuide] = useState<string | null>(null);
  const [saved, setSaved] = useState(listSaved);
  const fileRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLInputElement>(null);

  // load an existing quiz (+ its images from the media pack) when opened with ?edit=<id>
  useEffect(() => {
    if (!quizId) return;
    setEditKey(asCopy ? null : (listSaved().find((x) => x.id === quizId)?.editKey ?? null));
    if (asCopy) setId(null);
    void (async () => {
      const r = await fetch(`/api/quiz/${quizId}`);
      if (!r.ok) return setStatus(t("editor.errLoad"));
      const q = (await r.json()) as Quiz;
      setQuiz(q);
      const { hash } = (await (await fetch(`/api/quiz/${quizId}/media`)).json()) as { hash: string | null };
      if (hash) {
        const pack = new MediaPack(`/m/${quizId}/${hash}`);
        await pack.load();
        const m = new Map<string, Blob>();
        for (const it of pack.index()) m.set(it, pack.blob(it)!);
        if (!asCopy) for (const p of m.keys()) uploaded.current.add(p);
        setImages(m);
      }
    })();
  }, [quizId, asCopy]);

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
  const del = (i: number) => setQuiz((z) => (z.questions.length > 1 ? { ...z, questions: renumber(z.questions.filter((_, j) => j !== i)) } : z));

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

  const importFile = async (f: File) => {
    setBusy(true);
    setStatus(t("editor.importing"));
    setIssues([]);
    try {
      const isZip = /\.zip$/i.test(f.name) || f.type.includes("zip");
      const r = isZip ? importZip(new Uint8Array(await f.arrayBuffer())) : importJsonText(await f.text());
      if (!r.ok) return setIssues(r.issues), setStatus(null);
      const m = new Map<string, Blob>();
      const rename = new Map<string, string>();
      for (const [p, bytes] of r.images) {
        const type = /\.png$/i.test(p) ? "image/png" : /\.jpe?g$/i.test(p) ? "image/jpeg" : /\.gif$/i.test(p) ? "image/gif" : /\.svg$/i.test(p) ? "image/svg+xml" : "image/webp";
        const blob = await compressImage(new Blob([bytes as BlobPart], { type }));
        const np = await imagePath(blob);
        rename.set(p, np);
        m.set(np, blob);
      }
      const fix = (p: string | null) => (p ? (rename.get(p) ?? p) : p);
      const questions = r.quiz.questions.map((q) => {
        const c = { ...q, image: fix(q.image), explain: q.explain ? { ...q.explain, image: fix(q.explain.image) } : null } as Question;
        if (c.type === "choice" || c.type === "multi") c.choices = c.choices.map((x) => ({ ...x, image: fix(x.image) }));
        return c;
      });
      setQuiz({ ...r.quiz, questions });
      setImages(m);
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

  const used = (z: Quiz) => {
    const s = new Set<string>();
    for (const q of z.questions) {
      if (q.image) s.add(q.image);
      if (q.explain?.image) s.add(q.explain.image);
      if (q.type === "choice" || q.type === "multi") for (const c of q.choices) if (c.image) s.add(c.image);
    }
    return s;
  };
  const doSave = async (): Promise<{ id: string; editKey: string } | null> => {
    setBusy(true);
    setStatus(t("editor.saving"));
    setIssues([]);
    try {
      const u = used(quiz);
      const res = await saveQuiz({ quiz, id, editKey, images: new Map([...images].filter(([p]) => u.has(p))), uploaded: uploaded.current });
      if (!res.ok) {
        setIssues(res.issues ?? []);
        setStatus(t("editor.errSave"));
        return null;
      }
      setId(res.id);
      setEditKey(res.editKey);
      rememberSaved({ id: res.id, editKey: res.editKey, title: quiz.title });
      setSaved(listSaved());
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
    if (!res.ok) return setStatus(t("host.errCreate"));
    localStorage.setItem("harre.host.room", JSON.stringify(await res.json()));
    location.href = "/host";
  };
  const share = async () => {
    const r = await doSave();
    if (r) {
      await navigator.clipboard?.writeText(`${location.origin}/q/${r.id}`).catch(() => {});
      setStatus(t("editor.shareCopied"));
    }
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
  const copy = (text: string) => navigator.clipboard?.writeText(text).then(() => setStatus(t("editor.copied")), () => {});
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

  return (
    <main className="ed" style={{ maxWidth: 880, margin: "0 auto", padding: 16, display: "grid", gap: 16 }}>
      <header style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <h1 style={{ margin: 0, fontSize: 24, flex: "1 1 200px" }}>{t("editor.title")}</h1>
        <a href="/host">{t("editor.back")}</a>
        <button onClick={() => fileRef.current?.click()} disabled={busy}>{t("editor.upload")}</button>
        <input ref={fileRef} type="file" accept=".json,.zip,application/json,application/zip" hidden aria-label={t("editor.importFile")} data-testid="file" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void importFile(f); }} />
        <button onClick={() => void openGuide()}>{t("editor.aiGuide")}</button>
      </header>

      {guide && (
        <section aria-label={t("editor.guideTitle")}>
          <h2>{t("editor.guideTitle")}</h2>
          <textarea readOnly value={guide} rows={10} style={{ width: "100%" }} />
          <button onClick={() => void copy(guide)}>{t("editor.aiGuideCopy")}</button>
        </section>
      )}

      {issues.length > 0 && (
        <section role="alert" data-testid="issues">
          <p>{t("editor.importErrors")}</p>
          <ul>{issues.map((i, n) => <li key={n}>{t("editor.errorAtPath", { path: i.path || "(root)", message: errText(i) })}</li>)}</ul>
          <button onClick={() => void copy(issuesReport(issues, errText))}>{t("editor.copyReport")}</button>
        </section>
      )}

      <label style={{ display: "grid", gap: 4 }}>{t("editor.quizTitle")}
        <input value={quiz.title} maxLength={120} onChange={(e) => setQuiz({ ...quiz, title: e.target.value })} />
      </label>

      {quiz.questions.map((q, i) => (
        <QuestionCard key={i} i={i} q={q} n={quiz.questions.length} img={urlOf} onPatch={(p) => patch(i, p)} onType={(k) => setQ(i, (x) => convert(x, k))}
          onMove={(d) => move(i, d)} onDel={() => del(i)} onPick={addImage} setQ={(fn) => setQ(i, fn)} />
      ))}
      <button onClick={() => setQuiz((z) => ({ ...z, questions: [...z.questions, newQ("choice", z.questions.length + 1)] }))}>{t("editor.addQuestion")}</button>

      <footer style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <button onClick={() => void doSave()} disabled={busy || !quiz.title.trim()}>{t("editor.save")}</button>
        <button onClick={() => void play()} disabled={busy || !quiz.title.trim()}>{t("editor.play")}</button>
        <button onClick={() => void share()} disabled={busy || !quiz.title.trim()}>{t("editor.share")}</button>
        {id && <button onClick={duplicate}>{t("editor.duplicate")}</button>}
        <span role="status" data-testid="status">{status}</span>
      </footer>

      <section>
        <h2>{t("editor.myQuizzes")}</h2>
        {saved.length === 0 && <p>{t("editor.noQuizzes")}</p>}
        <ul>{saved.map((s) => <li key={s.id}><a href={`/host?edit=${s.id}`}>{s.title || s.id}</a></li>)}</ul>
        <button onClick={() => void copy(exportSaved())}>{t("editor.exportList")}</button>{" "}
        <button onClick={() => listRef.current?.click()}>{t("editor.importList")}</button>
        <input ref={listRef} type="file" accept=".json" hidden onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          try { setStatus(t("editor.listImported", { n: importSaved(await f.text()) })); setSaved(listSaved()); } catch { setStatus(t("editor.errLoad")); }
        }} />
      </section>
    </main>
  );
}

interface CardProps {
  i: number;
  n: number;
  q: Question;
  img: (p: string | null) => string | null;
  onPatch: (p: Record<string, unknown>) => void;
  setQ: (fn: (q: Question) => Question) => void;
  onType: (k: Kind) => void;
  onMove: (d: number) => void;
  onDel: () => void;
  onPick: (f: Blob) => Promise<string | null>;
}

function QuestionCard({ i, n, q, img, onPatch, setQ, onType, onMove, onDel, onPick }: CardProps) {
  const choices = q.type === "choice" || q.type === "multi" ? q.choices : null;
  const setChoice = (j: number, p: Partial<Choice>) =>
    setQ((x) => {
      if (x.type !== "choice" && x.type !== "multi") return x;
      return { ...x, choices: x.choices.map((c, k) => (k === j ? { ...c, ...p } : x.type === "choice" && p.correct ? { ...c, correct: false } : c)) };
    });
  const pick = (cb: (path: string) => void) => (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = "";
    if (f) void onPick(f).then((p) => p && cb(p));
  };
  const src = img(q.image);
  return (
    <section style={{ border: "1px solid var(--line)", borderRadius: 12, padding: 12, display: "grid", gap: 8 }} aria-label={t("editor.questionN", { n: i + 1 })} data-testid="question">
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <b style={{ flex: "1 1 120px" }}>{t("editor.questionN", { n: i + 1 })}</b>
        <select aria-label={t("editor.type")} value={q.type} onChange={(e) => onType(e.target.value as Kind)}>
          <option value="choice">{t("editor.typeChoice")}</option>
          <option value="multi">{t("editor.typeMulti")}</option>
          <option value="text">{t("editor.typeText")}</option>
          <option value="order">{t("editor.typeOrder")}</option>
          <option value="pinpoint">{t("editor.typePinpoint")}</option>
          <option value="info">{t("editor.typeInfo")}</option>
        </select>
        <button onClick={() => onMove(-1)} disabled={i === 0}>{t("editor.moveUp")}</button>
        <button onClick={() => onMove(1)} disabled={i === n - 1}>{t("editor.moveDown")}</button>
        <button onClick={onDel} disabled={n === 1}>{t("editor.delete")}</button>
      </div>
      <label style={{ display: "grid", gap: 4 }}>{t("editor.prompt")}
        <textarea rows={2} maxLength={300} value={q.prompt} onChange={(e) => onPatch({ prompt: e.target.value })} />
      </label>
      {q.prompt && <p aria-label={t("editor.preview")} style={{ margin: 0, color: "var(--muted)" }}><Rich text={q.prompt} /></p>}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <label>{t("editor.pickImage")} <input type="file" accept="image/*" onChange={pick((p) => onPatch({ image: p }))} /></label>
        {src && <><img src={src} alt="" style={{ height: 56 }} /><button onClick={() => onPatch({ image: null })}>{t("editor.removeImage")}</button></>}
      </div>
      {q.type === "info" && (
        <label style={{ display: "grid", gap: 4 }}>{t("editor.body")}
          <textarea rows={2} maxLength={600} value={q.body} onChange={(e) => onPatch({ body: e.target.value })} />
        </label>
      )}
      {choices && choices.map((c, j) => (
        <div key={j} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <input type={q.type === "choice" ? "radio" : "checkbox"} name={`c${i}`} checked={c.correct} onChange={(e) => setChoice(j, { correct: q.type === "choice" ? true : e.target.checked })} aria-label={`${t("editor.correct")} ${j + 1}`} />
          <input style={{ flex: "1 1 160px", width: "auto" }} value={c.text} maxLength={120} aria-label={t("editor.choice", { n: j + 1 })} placeholder={t("editor.choice", { n: j + 1 })} onChange={(e) => setChoice(j, { text: e.target.value })} />
          <input type="file" accept="image/*" aria-label={t("editor.pickImage")} onChange={pick((p) => setChoice(j, { image: p }))} />
          {c.image && img(c.image) && <img src={img(c.image)!} alt="" style={{ height: 40 }} />}
          {choices.length > 2 && (
            <button onClick={() => setQ((x) => (x.type === "choice" || x.type === "multi" ? { ...x, choices: x.choices.filter((_, k) => k !== j).map((y, k) => ({ ...y, id: CHOICE_IDS[k]!, correct: x.type === "choice" && !x.choices.some((z, k2) => k2 !== j && z.correct) ? k === 0 : y.correct })) } : x))}>{t("editor.delete")}</button>
          )}
        </div>
      ))}
      {choices && choices.length < 6 && (
        <button onClick={() => setQ((x) => (x.type === "choice" || x.type === "multi" ? { ...x, choices: [...x.choices, { id: CHOICE_IDS[x.choices.length]!, text: "", image: null, correct: false }] } : x))}>{t("editor.addChoice")}</button>
      )}
      {q.type === "order" && (
        <>
          <p style={{ margin: 0, color: "var(--muted)" }}>{t("editor.orderHint")}</p>
          {q.items.map((it, j) => (
            <div key={j} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <b>{j + 1}</b>
              <input style={{ flex: "1 1 160px", width: "auto" }} value={it} maxLength={120} aria-label={t("editor.orderItem", { n: j + 1 })} placeholder={t("editor.orderItem", { n: j + 1 })}
                onChange={(e) => setQ((x) => (x.type === "order" ? { ...x, items: x.items.map((y, k) => (k === j ? e.target.value : y)) } : x))} />
              {q.items.length > 3 && <button onClick={() => setQ((x) => (x.type === "order" ? { ...x, items: x.items.filter((_, k) => k !== j) } : x))}>{t("editor.delete")}</button>}
            </div>
          ))}
          {q.items.length < 6 && <button onClick={() => setQ((x) => (x.type === "order" ? { ...x, items: [...x.items, ""] } : x))}>{t("editor.addItem")}</button>}
        </>
      )}
      {q.type === "pinpoint" && (
        src ? <RegionDraw src={src} regions={q.regions} onChange={(regions) => onPatch({ regions })} /> : <p style={{ margin: 0, color: "var(--muted)" }}>{t("editor.pinNeedImage")}</p>
      )}
      {q.type === "text" && (
        <>
          <label style={{ display: "grid", gap: 4 }}>{t("editor.accept")}
            <textarea rows={3} value={q.accept.join("\n")} onChange={(e) => onPatch({ accept: e.target.value.split("\n").slice(0, 10) })} />
          </label>
          <label><input type="checkbox" checked={q.ignoreDiacritics} onChange={(e) => onPatch({ ignoreDiacritics: e.target.checked })} /> {t("editor.ignoreDiacritics")}</label>
        </>
      )}
      {q.type !== "info" && (
        <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
          <label>{t("editor.time")} <input type="number" min={5} max={240} value={q.timeMs / 1000} style={{ width: 70 }} onChange={(e) => onPatch({ timeMs: Math.min(240, Math.max(5, Number(e.target.value) || 20)) * 1000 })} /></label>
          <label>{t("editor.points")} <select value={q.points} onChange={(e) => onPatch({ points: e.target.value })}>
            <option value="standard">{t("editor.pointsStandard")}</option>
            <option value="double">{t("editor.pointsDouble")}</option>
            <option value="none">{t("editor.pointsNone")}</option>
          </select></label>
        </div>
      )}
      <label style={{ display: "grid", gap: 4 }}>{t("editor.explain")}
        <textarea rows={2} maxLength={1500} value={q.explain?.text ?? ""} onChange={(e) => onPatch({ explain: e.target.value || q.explain?.image ? { text: e.target.value, image: q.explain?.image ?? null } : null })} />
      </label>
    </section>
  );
}

/** Draw correct areas on the image by dragging (0–1 coordinates, so they survive any image size). */
function RegionDraw({ src, regions, onChange }: { src: string; regions: Region[]; onChange: (r: Region[]) => void }) {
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
    <b key={k} style={{ position: "absolute", left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h), border: "2px solid var(--c2)", background: "color-mix(in oklch, var(--c2) 25%, transparent)", opacity: dim ? 0.6 : 1, boxSizing: "border-box" }} />
  );
  return (
    <div style={{ display: "grid", gap: 6 }}>
      <p style={{ margin: 0, color: "var(--muted)" }}>{t("editor.regionHint")}</p>
      <div ref={box} data-testid="region-draw" style={{ position: "relative", display: "inline-block", lineHeight: 0, maxWidth: 560, touchAction: "none", cursor: "crosshair", userSelect: "none" }}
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
        <div key={j} style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span>{t("editor.regionN", { n: j + 1 })}</span>
          <button onClick={() => onChange(regions.filter((__, k) => k !== j))}>{t("editor.delete")}</button>
        </div>
      ))}
    </div>
  );
}
const round = (n: number) => Math.round(n * 10000) / 10000;
