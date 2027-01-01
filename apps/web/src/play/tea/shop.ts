/** What the phone knows of the shop: what the hand does is there at once, and gone again when the room refuses it. */
import { safeName } from "@harre/core/modes/tea/rules.js";
import { t } from "../../text/t";

/** the name on the sign; "#7" is one of the safe list */
export function signOf(name: string | null): string {
  const k = name === null ? null : safeName(name);
  return k === null ? (name ?? "") : t(`tea.safe.${k as 0}`);
}
/** 25.000 */
export const dong = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ".");
export const mmss = (ms: number) => { const s = Math.max(0, Math.ceil(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
