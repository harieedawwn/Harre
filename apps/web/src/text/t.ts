import vi from "./vi.json";

type Dict = typeof vi;
export type TextKey = Exclude<keyof Dict, "_note">;

/** Typed lookup into vi.json with {placeholder} substitution. */
export function t(key: TextKey, vars?: Record<string, string | number>): string {
  const s: string = vi[key];
  return vars ? s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? "")) : s;
}
