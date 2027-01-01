/**
 * Harre quiz format v1 (docs/spec/quiz-format.md).
 * parseQuiz() is forgiving on input (trim, shorthand, aliases) and precise on errors:
 * each issue = { path: "questions[3].choices", code: "choices_count" }. The UI maps `code` to a vi.json key
 * ("quizErr.<code>"); `message` is English, for logs only.
 */
import { z } from "zod";
import { nearTime } from "./times.js";
import { toKeep, type Keep } from "./keep.js";
import { SONG_PROMPT } from "./song.js";
import { cleanText } from "../text-normalize.js";
import { THEME_COLORS, THEME_GROUNDS, type QuizTheme } from "../theme.js";

export const LIMITS = {
  title: 120,
  prompt: 300,
  choiceText: 120,
  explain: 1500,
  body: 600,
  acceptItem: 80,
  acceptCount: 10,
  orderMin: 3,
  orderMax: 6,
  orderItem: 120,
  regionsMax: 10,
  questions: 100,
  /** what a file may say; the question gets the nearest of TIMES */
  timeSecMin: 5,
  timeSecMax: 240,
} as const;

const POINTS = ["standard", "double", "triple", "quadruple", "none"] as const;
export type PointsMode = (typeof POINTS)[number];

const str = (max: number, code: string) =>
  z.string({ error: "not_text" }).min(1, { error: "empty" }).max(max, { error: code });

const timeSec = z
  .number({ error: "time_invalid" })
  .int({ error: "time_invalid" })
  .min(LIMITS.timeSecMin, { error: "time_range" })
  .max(LIMITS.timeSecMax, { error: "time_range" });

const imagePath = z.string({ error: "image_invalid" }).min(1, { error: "image_invalid" }).max(200, { error: "image_invalid" });

const explain = z.object({
  text: z.string({ error: "not_text" }).max(LIMITS.explain, { error: "explain_long" }).default(""),
  image: imagePath.nullable().optional(),
});

const common = {
  /** stable name of the question inside its quiz (the library follows it); anything else in this field is ignored */
  id: z.string().regex(/^[\w-]{1,40}$/).optional().catch(undefined),
  prompt: str(LIMITS.prompt, "prompt_long"),
  image: imagePath.nullable().optional(),
  timeSec: timeSec.optional(),
  points: z.enum(POINTS, { error: "points_invalid" }).optional(),
  explain: explain.nullable().optional(),
  /** the round of the duels it is kept for; an unknown word is no mark */
  keep: z.unknown().optional().transform(toKeep),
};

const choiceItem = z
  .object({
    text: z.string({ error: "not_text" }).max(LIMITS.choiceText, { error: "choice_long" }).default(""),
    image: imagePath.nullable().optional(),
    correct: z.boolean({ error: "correct_invalid" }).default(false),
  })
  .refine((c) => c.text.length > 0 || !!c.image, { error: "choice_empty" });

const choices = z.array(choiceItem, { error: "choices_missing" }).min(2, { error: "choices_count" }).max(6, { error: "choices_count" });

const choiceQ = z
  .object({ type: z.literal("choice"), ...common, choices })
  .refine((q) => q.choices.filter((c) => c.correct).length === 1, { error: "choice_one_correct", path: ["choices"] });

const multiQ = z
  .object({ type: z.literal("multi"), ...common, choices })
  .refine((q) => q.choices.some((c) => c.correct), { error: "multi_min_correct", path: ["choices"] });

const textQ = z.object({
  type: z.literal("text"),
  ...common,
  accept: z
    .array(str(LIMITS.acceptItem, "accept_long"), { error: "accept_missing" })
    .min(1, { error: "accept_count" })
    .max(LIMITS.acceptCount, { error: "accept_count" }),
  ignoreDiacritics: z.boolean().optional(),
});

const infoQ = z.object({
  type: z.literal("info"),
  ...common,
  body: z.string({ error: "not_text" }).max(LIMITS.body, { error: "body_long" }).default(""),
});

const orderQ = z.object({
  type: z.literal("order"),
  ...common,
  /** in the correct order; the projector shows them shuffled with letters */
  items: z
    .array(str(LIMITS.orderItem, "choice_long"), { error: "items_missing" })
    .min(LIMITS.orderMin, { error: "items_count" })
    .max(LIMITS.orderMax, { error: "items_count" }),
});

const unit = z.number({ error: "region_invalid" }).min(0, { error: "region_invalid" }).max(1, { error: "region_invalid" });
const region = z
  .object({ x: unit, y: unit, w: unit.refine((n) => n > 0, { error: "region_invalid" }), h: unit.refine((n) => n > 0, { error: "region_invalid" }) })
  .refine((r) => r.x + r.w <= 1.0001 && r.y + r.h <= 1.0001, { error: "region_invalid" });

const pinpointQ = z
  .object({
    type: z.literal("pinpoint"),
    ...common,
    regions: z
      .array(region, { error: "regions_missing" })
      .min(1, { error: "regions_count" })
      .max(LIMITS.regionsMax, { error: "regions_count" }),
  })
  .refine((q) => !!q.image, { error: "pinpoint_image", path: ["image"] });

/** names of songs: text only. `timeSec` is the length of the cut */
const songQ = z
  .object({
    type: z.literal("song"),
    ...common,
    audio: z.string({ error: "song_audio" }).min(1, { error: "song_audio" }).max(200, { error: "song_audio" }),
    /** seconds into the file of a zip; the editor cuts there and drops it */
    start: z.number({ error: "song_start" }).min(0, { error: "song_start" }).max(36_000, { error: "song_start" }).default(0),
    choices: z
      .array(z.object({ text: str(LIMITS.choiceText, "choice_long"), correct: z.boolean({ error: "correct_invalid" }).default(false) }), { error: "choices_missing" })
      .min(2, { error: "choices_count" })
      .max(6, { error: "choices_count" }),
  })
  .refine((q) => q.choices.filter((c) => c.correct).length === 1, { error: "choice_one_correct", path: ["choices"] });

const question = z.discriminatedUnion("type", [choiceQ, multiQ, textQ, infoQ, orderQ, pinpointQ, songQ], { error: "type_invalid" });

const quizInput = z.object({
  harre: z.literal(1, { error: "version_invalid" }),
  title: str(LIMITS.title, "title_long"),
  lang: z.literal("vi", { error: "lang_invalid" }).default("vi"),
  defaults: z
    .object({ timeSec: timeSec.default(20), points: z.enum(POINTS, { error: "points_invalid" }).default("standard") })
    .default({ timeSec: 20, points: "standard" }),
  /** a colour or ground this version doesn't know is dropped, never an error */
  theme: z
    .object({ color: z.enum(THEME_COLORS).optional().catch(undefined), ground: z.enum(THEME_GROUNDS).optional().catch(undefined) })
    .optional()
    .catch(undefined),
  questions: z.array(question, { error: "questions_missing" }).min(1, { error: "questions_count" }).max(LIMITS.questions, { error: "questions_count" }),
});

// ---------- normalised output ----------
export interface Explain {
  text: string;
  image: string | null;
}
interface QBase {
  /** position in this quiz: q1, q2, … */
  qid: string;
  /** stays with the question when it moves or changes; missing in older files */
  id?: string;
  prompt: string;
  image: string | null;
  timeMs: number;
  points: PointsMode;
  explain: Explain | null;
  /** duels only: not before this round, or only when it is a tie */
  keep?: Keep;
}
export interface Choice {
  id: string;
  text: string;
  image: string | null;
  correct: boolean;
}
export interface ChoiceQuestion extends QBase {
  type: "choice" | "multi";
  choices: Choice[];
}
export interface TextQuestion extends QBase {
  type: "text";
  accept: string[];
  ignoreDiacritics: boolean;
}
export interface InfoQuestion extends QBase {
  type: "info";
  body: string;
}
export interface OrderQuestion extends QBase {
  type: "order";
  /** correct order */
  items: string[];
  /** display position → item index. Set per room at init (shuffle); absent = default shuffle from qid. */
  shown?: number[];
}
export interface Region {
  x: number;
  y: number;
  w: number;
  h: number;
}
export interface PinpointQuestion extends QBase {
  type: "pinpoint";
  regions: Region[];
}
/** Guess the song: `timeMs` is the length of the cut, heard twice (quiz/song.ts) */
export interface SongQuestion extends QBase {
  type: "song";
  /** the cut; null = its file was not in the zip, or none is chosen yet */
  audio: string | null;
  /** only between a zip and the editor that cuts: seconds into the whole file */
  start?: number;
  choices: Choice[];
}
export type Question = ChoiceQuestion | TextQuestion | InfoQuestion | OrderQuestion | PinpointQuestion | SongQuestion;
/** letters with an answer behind each of them */
export const hasChoices = (q: Question): q is ChoiceQuestion | SongQuestion => q.type === "choice" || q.type === "multi" || q.type === "song";
export interface Quiz {
  harre: 1;
  title: string;
  lang: "vi";
  /** only what the author chose; screens use resolveTheme() */
  theme?: QuizTheme;
  questions: Question[];
  /** Set by the Worker when a room is created from a saved quiz with images: "/m/<id>/<hash>". Never part of the file format. */
  pack?: string | null;
}

export interface QuizIssue {
  path: string;
  code: string;
  message: string;
}
export type ParseResult = { ok: true; quiz: Quiz } | { ok: false; issues: QuizIssue[] };

export const CHOICE_IDS = ["a", "b", "c", "d", "e", "f"] as const;

/** Recursively trim strings (NFC + collapse spaces on one line; keep \n in multi-line fields). */
function trimDeep(v: unknown): unknown {
  if (typeof v === "string") return v.normalize("NFC").split("\n").map((l) => l.replace(/[ \t]+/g, " ").trim()).join("\n").trim();
  if (Array.isArray(v)) return v.map(trimDeep);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, trimDeep(x)]));
  return v;
}

function digits(v: unknown): unknown {
  return typeof v === "string" && /^\d{1,4}$/.test(v) ? Number(v) : v;
}

/** Apply shorthand: answers→choices, "answer": "B" | 1 | [0,2] | "text", string choices, timeSec as digits. */
function expandShorthand(raw: unknown, issues: QuizIssue[]): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return raw;
  const quiz = { ...(raw as Record<string, unknown>) };
  if (typeof quiz.harre === "string") quiz.harre = digits(quiz.harre);
  if (quiz.defaults && typeof quiz.defaults === "object") {
    const d = { ...(quiz.defaults as Record<string, unknown>) };
    d.timeSec = digits(d.timeSec);
    quiz.defaults = d;
  }
  if (!Array.isArray(quiz.questions)) return quiz;
  quiz.questions = quiz.questions.map((q0, i) => {
    if (!q0 || typeof q0 !== "object" || Array.isArray(q0)) return q0;
    const q = { ...(q0 as Record<string, unknown>) };
    if (q.choices === undefined && q.answers !== undefined) q.choices = q.answers;
    delete q.answers;
    if (q.timeSec !== undefined) q.timeSec = digits(q.timeSec);
    if (q.type === "song") {
      if (q.prompt === undefined || q.prompt === "") q.prompt = SONG_PROMPT;
      if (typeof q.start === "string" && /^\d{1,5}([.,]\d+)?$/.test(q.start)) q.start = Number(q.start.replace(",", "."));
    }
    if (typeof q.explain === "string") q.explain = { text: q.explain };
    if (Array.isArray(q.choices)) q.choices = q.choices.map((c) => (typeof c === "string" ? { text: c } : c));
    if (q.type === "text" && typeof q.accept === "string") q.accept = [q.accept];
    if (q.type === "text" && q.accept === undefined && q.answer !== undefined) {
      q.accept = Array.isArray(q.answer) ? q.answer.map(String) : [String(q.answer)];
      delete q.answer;
    }
    if (q.answer !== undefined && Array.isArray(q.choices)) {
      const list = q.choices as Record<string, unknown>[];
      const idx = (a: unknown): number => {
        if (typeof a === "number" && Number.isInteger(a)) return a;
        if (typeof a === "string") {
          const s = a.trim();
          if (/^[A-Fa-f]$/.test(s)) return s.toUpperCase().charCodeAt(0) - 65;
          if (/^\d$/.test(s)) return Number(s);
          return list.findIndex((c) => typeof c?.text === "string" && cleanText(c.text) === cleanText(s));
        }
        return -1;
      };
      const wanted = (Array.isArray(q.answer) ? q.answer : [q.answer]).map(idx);
      if (wanted.some((n) => n < 0 || n >= list.length)) {
        issues.push({ path: `questions[${i}].answer`, code: "answer_invalid", message: "answer does not point at a choice" });
      } else {
        q.choices = list.map((c, j) => (c && typeof c === "object" ? { ...c, correct: wanted.includes(j) } : c));
      }
      delete q.answer;
    }
    return q;
  });
  return quiz;
}

export function formatPath(path: readonly PropertyKey[]): string {
  let out = "";
  for (const p of path) out += typeof p === "number" ? `[${p}]` : out ? `.${String(p)}` : String(p);
  return out;
}

const ENGLISH: Record<string, string> = {
  choices_count: "needs 2–6 choices",
  choice_one_correct: "exactly one choice must be correct",
  multi_min_correct: "at least one choice must be correct",
  items_count: "needs 3–6 items",
  regions_count: "needs 1–10 regions",
  region_invalid: "region must be inside the image (0–1)",
  pinpoint_image: "pinpoint needs an image",
  song_audio: "song needs an audio file",
  song_start: "start must be seconds, 0 or more",
  image_missing: "image file not found in the upload",
  empty: "must not be empty",
};

export interface ParseOptions {
  /** Paths of files present in the upload (zip). When given, every image reference must be in it. */
  files?: ReadonlySet<string>;
}

export function parseQuiz(raw: unknown, opts: ParseOptions = {}): ParseResult {
  const issues: QuizIssue[] = [];
  const input = expandShorthand(trimDeep(raw), issues);
  const res = quizInput.safeParse(input);
  if (!res.success) {
    for (const iss of res.error.issues) {
      const path = formatPath(iss.path);
      const code = /^[a-z_]+$/.test(iss.message) ? iss.message : "invalid";
      issues.push({ path, code, message: ENGLISH[code] ?? iss.message });
    }
  }
  if (issues.length || !res.success) return { ok: false, issues };
  const d = res.data;
  const ids = new Set<string>();
  const questions: Question[] = d.questions.map((q, i) => {
    const id = q.id && !ids.has(q.id) ? q.id : undefined;
    if (id) ids.add(id);
    const base: QBase = {
      qid: `q${i + 1}`,
      ...(id ? { id } : {}),
      prompt: q.prompt,
      image: q.image ?? null,
      timeMs: nearTime(q.timeSec ?? d.defaults.timeSec) * 1000,
      points: q.type === "info" ? "none" : (q.points ?? d.defaults.points),
      explain: q.explain && (q.explain.text || q.explain.image) ? { text: q.explain.text, image: q.explain.image ?? null } : null,
      ...(q.keep && q.type !== "info" ? { keep: q.keep } : {}),
    };
    switch (q.type) {
      case "choice":
      case "multi":
        return {
          ...base,
          type: q.type,
          choices: q.choices.map((c, j) => ({ id: CHOICE_IDS[j]!, text: c.text, image: c.image ?? null, correct: c.correct })),
        };
      case "text":
        return { ...base, type: "text", accept: q.accept, ignoreDiacritics: q.ignoreDiacritics ?? false };
      case "info":
        return { ...base, type: "info", body: q.body };
      case "order":
        return { ...base, type: "order", items: q.items };
      case "pinpoint":
        return { ...base, type: "pinpoint", regions: q.regions.map((r) => ({ x: r.x, y: r.y, w: r.w, h: r.h })) };
      case "song":
        return { ...base, type: "song", image: null, audio: q.audio, ...(q.start ? { start: q.start } : {}), choices: q.choices.map((c, j) => ({ id: CHOICE_IDS[j]!, text: c.text, image: null, correct: c.correct })) };
    }
  });
  const theme: QuizTheme = { ...(d.theme?.color ? { color: d.theme.color } : {}), ...(d.theme?.ground ? { ground: d.theme.ground } : {}) };
  const quiz: Quiz = { harre: 1, title: d.title, lang: "vi", ...(Object.keys(theme).length ? { theme } : {}), questions };
  if (opts.files) {
    for (const [path, img] of imageRefs(quiz)) {
      if (!opts.files.has(img)) issues.push({ path, code: "image_missing", message: `${ENGLISH.image_missing}: ${img}` });
    }
    if (issues.length) return { ok: false, issues };
  }
  return { ok: true, quiz };
}

/** Paths of every picture of one question. */
export function questionImages(q: Question): string[] {
  return imageRefs({ questions: [q] }).map(([, p]) => p);
}

/** Every file of one question: pictures and the cut of a song. */
export function questionMedia(q: Question): string[] {
  return [...questionImages(q), ...(q.type === "song" && q.audio ? [q.audio] : [])];
}

/** All image references with their JSON path. */
export function imageRefs(quiz: Pick<Quiz, "questions">): [string, string][] {
  const out: [string, string][] = [];
  quiz.questions.forEach((q, i) => {
    if (q.image) out.push([`questions[${i}].image`, q.image]);
    if (q.explain?.image) out.push([`questions[${i}].explain.image`, q.explain.image]);
    if (q.type === "choice" || q.type === "multi")
      q.choices.forEach((c, j) => c.image && out.push([`questions[${i}].choices[${j}].image`, c.image]));
  });
  return out;
}
