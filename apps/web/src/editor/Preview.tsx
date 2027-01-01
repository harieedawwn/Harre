/** The edited question exactly as the projector shows it (same component, same canvas), scaled into a small frame. */
import type { HostView, Question, Theme } from "@harre/core";
import { CHOICE_IDS, hasChoices } from "@harre/core";
import { t } from "../text/t";
import { Question as Projector } from "../host/Question";
import s from "./editor.module.css";

export function Preview({ q, i, total, title, theme, img }: { q: Question; i: number; total: number; title: string; theme: Theme; img: (p: string | null) => string | null }) {
  const choices =
    hasChoices(q) ? q.choices.map((c) => ({ id: c.id, text: c.text, image: img(c.image) }))
    : q.type === "order" ? q.items.map((text, k) => ({ id: CHOICE_IDS[k]!, text, image: null }))
    : [];
  const v = {
    role: "host", phase: "open", code: "", title, theme, boost: null, nextBoost: null, pack: null, qi: i, total, reveal: null, players: [],
    question: { qid: q.qid, type: q.type, prompt: q.prompt || t("editor.prompt"), body: q.type === "info" ? q.body : undefined, media: img(q.image), timeMs: q.timeMs, points: q.points, choices, ...(q.type === "song" ? { audio: q.audio } : {}) },
  } as unknown as HostView;
  return (
    <figure className={s.preview} data-color={theme.color} data-ground={theme.ground} aria-label={t("editor.preview")}>
      <div inert><Projector key={q.qid + q.type} v={v} left={Math.round(q.timeMs / 1000)} answered={0} connected={0} scale={1} /></div>
    </figure>
  );
}
