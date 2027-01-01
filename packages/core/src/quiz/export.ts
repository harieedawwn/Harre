import type { Question, Quiz } from "./schema.js";

const strip = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null && v !== undefined));

/** One normalised question → the file format. */
export function questionToInput(q: Question): Record<string, unknown> {
  const base: Record<string, unknown> = strip({
    id: q.id,
    type: q.type,
    prompt: q.prompt,
    image: q.image,
    timeSec: q.type === "info" ? undefined : Math.round(q.timeMs / 1000),
    points: q.type === "info" ? undefined : q.points,
    explain: q.explain ? strip({ text: q.explain.text, image: q.explain.image }) : undefined,
    keep: q.keep,
  });
  if (q.type === "song") Object.assign(base, strip({ audio: q.audio, start: q.start }));
  if (q.type === "choice" || q.type === "multi" || q.type === "song")
    base.choices = q.choices.map((c) => strip({ text: c.text || undefined, image: c.image, correct: c.correct || undefined }));
  else if (q.type === "text") Object.assign(base, strip({ accept: q.accept, ignoreDiacritics: q.ignoreDiacritics || undefined }));
  else if (q.type === "info") base.body = q.body;
  else if (q.type === "order") base.items = q.items;
  else if (q.type === "pinpoint") base.regions = q.regions.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h }));
  return base;
}

/** Normalised Quiz → the file format (quiz.json). Re-importing it gives the same quiz. */
export function quizToInput(quiz: Quiz): Record<string, unknown> {
  return { harre: 1, title: quiz.title, lang: "vi", ...(quiz.theme ? { theme: quiz.theme } : {}), questions: quiz.questions.map(questionToInput) };
}
