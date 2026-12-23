/** Bracket as columns for drawing, plus the texts that belong to a round. */
import type { CupHostView, CupMatch } from "@harre/core";
import { t } from "../../text/t";

export const roundName = (size: number) => (size <= 2 ? t("cup.final") : size === 4 ? t("cup.semi") : size === 8 ? t("cup.quarter") : t("cup.roundOf", { n: size }));

export interface BracketCol { size: number; matches: (CupMatch | null)[]; live: boolean }
/**
 * Rounds to draw, first to last; future rounds hold empty matches. Rounds that are long over are dropped, so the
 * names grow as the bracket gets smaller: the round just finished stays until the next one has been played.
 */
export function bracketCols(v: CupHostView): BracketCol[] {
  const n = v.rounds.length;
  const first = v.stage === "over" ? Math.max(0, n - 3) : v.asked === 0 ? Math.max(0, n - 2) : n - 1;
  const cols: BracketCol[] = v.rounds.slice(first).map((r, i) => ({ size: r.size, matches: r.matches, live: v.stage === "round" && first + i === n - 1 }));
  for (let size = (v.rounds[n - 1]?.size ?? 2) / 2; size >= 2; size /= 2) cols.push({ size, matches: Array.from({ length: size / 2 }, () => null), live: false });
  return cols;
}

/**
 * Ever shorter forms of a name: "Nguyễn Thị Thuỳ Dương", "N. Thị Thuỳ Dương", … "N. T. T. Dương", "Dương". Initials come
 * from the front, because a class calls people by the last word; the number that tells two namesakes apart stays.
 */
export function nameSteps(name: string): string[] {
  const w = name.split(" ");
  const tail = w.length > 2 && /^\d+$/.test(w[w.length - 1]!) ? 2 : 1;
  const out = [name];
  for (let i = 0; i < w.length - tail; i++) out.push([...w.slice(0, i + 1).map((x) => `${[...x][0]}.`), ...w.slice(i + 1)].join(" "));
  return [...out, w.slice(-tail).join(" ")];
}
/** Puts the longest form that fits into every `[data-name]` element (its full name is the attribute's value). */
export function fitNames(root: HTMLElement) {
  root.querySelectorAll<HTMLElement>("[data-name]").forEach((el) => {
    for (const x of nameSteps(el.dataset.name!)) {
      el.textContent = x;
      if (el.scrollWidth <= el.clientWidth) break;
    }
  });
}
