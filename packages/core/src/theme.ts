/** A quiz's own colour and backdrop (docs/DESIGN.md "Palette"). Both optional in the file; the values live in CSS (ui/tokens.css). */
export const THEME_COLORS = ["ink", "sea", "emerald", "moss", "bronze", "brick", "wine", "plum"] as const;
export const THEME_GROUNDS = ["silk", "blocks", "class", "hill", "track"] as const;
export type ThemeColor = (typeof THEME_COLORS)[number];
export type ThemeGround = (typeof THEME_GROUNDS)[number];
/** as written in a quiz */
export interface QuizTheme {
  color?: ThemeColor;
  ground?: ThemeGround;
}
/** as shown on a screen */
export interface Theme {
  color: ThemeColor;
  ground: ThemeGround;
}

/** Missing or unknown colour: always the same one for this quiz id; missing or unknown ground: silk. */
export function resolveTheme(theme: { color?: string; ground?: string } | null | undefined, id: string): Theme {
  const color = THEME_COLORS.find((c) => c === theme?.color);
  const ground = THEME_GROUNDS.find((g) => g === theme?.ground);
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619) >>> 0;
  return { color: color ?? THEME_COLORS[(h >>> 7) % THEME_COLORS.length]!, ground: ground ?? "silk" };
}
