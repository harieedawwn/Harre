/** The edited question exactly as the projector shows it (same component, same canvas), scaled into a small frame. */
import type { HostView, Question } from "@harre/core";
import { CHOICE_IDS } from "@harre/core";
import { t } from "../text/t";
import { Question as Projector } from "../host/Question";
import s from "./editor.module.css";

export function Preview({ q, i, total, title, img }: { q: Question; i: number; total: number; title: string; img: (p: string | null) => string | null }) {
  const choices =
    q.type === "choice" || q.type === "multi" ? q.choices.map((c) => ({ id: c.id, text: c.text, image: img(c.image) }))
    : q.type === "order" ? q.items.map((text, k) => ({ id: CHOICE_IDS[k]!, text, image: null }))
    : [];
  const v = {
    role: "host", phase: "open", code: "", title, pack: null, qi: i, total, reveal: null, players: [],
    question: { qid: q.qid, type: q.type, prompt: q.prompt || t("editor.prompt"), body: q.type === "info" ? q.body : undefined, media: img(q.image), timeMs: q.timeMs, choices },
  } as unknown as HostView;
  return (
    <figure className={s.preview} aria-label={t("editor.preview")}>
      <div inert><Projector key={q.qid + q.type} v={v} left={Math.round(q.timeMs / 1000)} frac={1} answered={0} connected={0} scale={1} /></div>
    </figure>
  );
}
