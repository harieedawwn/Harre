/** "Đoán nhạc" (docs/spec/quiz-format.md "song"): a cut of a song is heard twice. The times live here, so that room, bar and sound agree. */
import type { Question, Quiz, SongQuestion } from "./schema.js";

export const SONG_PROMPT = "Đây là bài hát gì?";
/** silence between the two times, in which the bar goes back */
export const SONG_GAP_MS = 2000;
/** silence before the gong */
export const SONG_END_MS = 500;
/** ended early: the music goes out in this time, then SONG_END_MS of silence */
export const SONG_FADE_MS = 400;
export const SONG_TAIL_MS = SONG_FADE_MS + SONG_END_MS;

/** one cut of 30 s at 128 kbit/s is 480 KB */
export const SONG_MAX_BYTES = 600 * 1024;
/** all songs of one quiz */
export const SONGS_MAX_BYTES = 24 * 1024 * 1024;

/** How long a question can be answered. The time of a song question is the length of its cut, which is heard twice. */
export const answerMs = (q: { type: string; timeMs: number }): number => (q.type === "song" ? 2 * q.timeMs + SONG_GAP_MS + SONG_END_MS : q.timeMs);

export interface SongPlace {
  /** ms into the cut that is heard now, or null in the silences */
  heard: number | null;
  /** how full the bar is, 0–1 */
  bar: number;
}
/** Where a song question stands `at` ms after its first note; `len` = length of the cut. */
export function songPlace(at: number, len: number): SongPlace {
  if (at < 0) return { heard: null, bar: 0 };
  if (at < len) return { heard: at, bar: at / len };
  const back = at - len;
  if (back < SONG_GAP_MS) {
    const x = back / SONG_GAP_MS; // in and out softly, there when the music is
    return { heard: null, bar: 1 - x * x * (3 - 2 * x) };
  }
  const again = back - SONG_GAP_MS;
  return again < len ? { heard: again, bar: again / len } : { heard: null, bar: 1 };
}

/** "1:23,4": minutes, seconds, tenths; hundredths only when there are any */
export function formatStart(secs: number): string {
  const c = Math.max(0, Math.round(secs * 100)), rest = c % 6000, f = rest % 100;
  return `${Math.floor(c / 6000)}:${String(Math.floor(rest / 100)).padStart(2, "0")},${f % 10 ? String(f).padStart(2, "0") : f / 10}`;
}
/** what a person types: "1:23,4", "1:23.45", "83", "83,4"; null when it is no time */
export function parseStart(text: string): number | null {
  const m = /^\s*(?:(\d{1,3}):)?(\d{1,4})(?:[.,](\d{1,3}))?\s*$/.exec(text);
  if (!m || (m[1] !== undefined && Number(m[2]) >= 60)) return null;
  return Number(m[1] ?? 0) * 60 + Number(m[2]) + Number(`0.${m[3] ?? 0}`);
}

export const isSong = (q: Question): q is SongQuestion => q.type === "song";

/** place in the quiz and question, for the modes that cannot play them */
export type LeftSongs = [number, Question][];
export function withoutSongs(quiz: Quiz): { quiz: Quiz; songs: LeftSongs } {
  const songs = quiz.questions.flatMap((q, i): LeftSongs => (isSong(q) ? [[i, q]] : []));
  return { quiz: songs.length ? { ...quiz, questions: quiz.questions.filter((q) => !isSong(q)) } : quiz, songs };
}
/** the whole quiz again, for the next game in the same room */
export function withSongs(quiz: Quiz, songs: LeftSongs | undefined): Quiz {
  if (!songs?.length) return quiz;
  const questions = [...quiz.questions];
  for (const [i, q] of songs) questions.splice(i, 0, q);
  return { ...quiz, questions };
}
