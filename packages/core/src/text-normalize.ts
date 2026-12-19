/** Vietnamese-aware text normalisation shared by quiz parsing, names and type-answer matching. */

/** NFC, trim, collapse whitespace. */
export function cleanText(s: string): string {
  return s.normalize("NFC").replace(/\s+/g, " ").trim();
}

/** Remove Vietnamese diacritics (also đ/Đ, which NFD does not decompose). */
export function stripDiacritics(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").normalize("NFC");
}

/** Normalise a typed answer for comparison: NFC, lowercase, trim, collapse spaces, strip trailing punctuation. */
export function normalizeAnswer(s: string, ignoreDiacritics = false): string {
  let out = cleanText(s).toLowerCase().replace(/[\s.,;:!?…"'”“’)\]]+$/u, "").replace(/^["'“‘(\[]+/u, "").trim();
  if (ignoreDiacritics) out = stripDiacritics(out);
  return out;
}

export function answerMatches(given: string, accept: readonly string[], ignoreDiacritics = false): boolean {
  const g = normalizeAnswer(given, ignoreDiacritics);
  if (!g) return false;
  return accept.some((a) => normalizeAnswer(a, ignoreDiacritics) === g);
}

// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2064\ufeff]/g;

export const NAME_MAX = 20;

/** Player name: NFC, strip control/bidi chars, collapse spaces, max 20 code points. Returns "" if empty. */
export function cleanName(raw: string): string {
  const s = cleanText(raw.replace(CONTROL, " "));
  return [...s].slice(0, NAME_MAX).join("").trim();
}

/** Make `name` unique among `taken` by appending " 2", " 3", … (still within NAME_MAX). */
export function uniqueName(name: string, taken: Iterable<string>): string {
  const set = new Set([...taken].map((t) => t.toLocaleLowerCase("vi")));
  if (!set.has(name.toLocaleLowerCase("vi"))) return name;
  for (let i = 2; ; i++) {
    const suffix = ` ${i}`;
    const base = [...name].slice(0, NAME_MAX - suffix.length).join("").trimEnd();
    const cand = base + suffix;
    if (!set.has(cand.toLocaleLowerCase("vi"))) return cand;
  }
}
