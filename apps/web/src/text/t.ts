import phone from "virtual:vi-phone";
import type vi from "./vi.json";

type Dict = typeof vi;
export type TextKey = Exclude<keyof Dict, "_note">;
const dict: Record<string, string> = { ...phone };
export const addTexts = (more: Record<string, string>) => void Object.assign(dict, more);

/** Typed lookup into vi.json with {placeholder} substitution. */
export function t(key: TextKey, vars?: Record<string, string | number>): string {
  const s = dict[key];
  if (s === undefined) { console.error(`no text for ${key} here (apps/web/texts.ts)`); return ""; }
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : s;
}
