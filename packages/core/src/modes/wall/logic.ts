/** Word-cloud counting (Vietnamese-aware). Layout is the host's job. */
import { cleanText } from "../../text-normalize.js";

const EDGE = /^[\p{P}\p{S}\s]+|[\p{P}\p{S}\s]+$/gu;

/** NFC, lowercase (vi), trim punctuation, collapse spaces. */
export function normalizeWord(s: string): string {
  return cleanText(s).toLocaleLowerCase("vi").replace(EDGE, "");
}

/** Posts of ≤ 3 words count whole; longer ones count each word of 3+ letters. Sorted by count desc, then alphabetical. */
export function wordCounts(texts: readonly string[]): { word: string; count: number }[] {
  const m = new Map<string, number>();
  const add = (w: string) => w && m.set(w, (m.get(w) ?? 0) + 1);
  for (const t of texts) {
    const n = normalizeWord(t);
    if (!n) continue;
    const words = n.split(" ");
    if (words.length <= 3) add(n);
    else for (const w of words) if ([...normalizeWord(w)].length >= 3) add(normalizeWord(w));
  }
  return [...m].map(([word, count]) => ({ word, count })).sort((a, b) => b.count - a.count || a.word.localeCompare(b.word, "vi"));
}
