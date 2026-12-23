/**
 * Avatar code (docs/spec/art-kit.md): 8 base-36 characters `body skin hair hairColor outfit hat face back`.
 * Cosmetic and public. No imports, so phones can use it without pulling in zod.
 */
export const AVATAR_SLOTS = [
  { id: "body", n: 2 },
  { id: "skin", n: 5 },
  { id: "hair", n: 20 },
  { id: "hairColor", n: 8 },
  { id: "outfit", n: 36 },
  { id: "hat", n: 20 },
  { id: "face", n: 10 },
  { id: "back", n: 12 },
] as const;
export type AvatarSlot = (typeof AVATAR_SLOTS)[number]["id"];
export type AvatarParts = Record<AvatarSlot, number>;
export const DEFAULT_AVATAR = "00000000";

/** Any string → a valid code: unknown or out-of-range characters become 0. */
export function cleanAvatar(code: string): string {
  return AVATAR_SLOTS.map(({ n }, i) => {
    const v = parseInt(code[i] ?? "0", 36);
    return v < n ? v.toString(36) : "0";
  }).join("");
}
export function parseAvatar(code: string): AvatarParts {
  const c = cleanAvatar(code);
  return Object.fromEntries(AVATAR_SLOTS.map(({ id }, i) => [id, parseInt(c[i]!, 36)])) as AvatarParts;
}
export function formatAvatar(p: AvatarParts): string {
  return cleanAvatar(AVATAR_SLOTS.map(({ id }) => p[id].toString(36)).join(""));
}

/** Sets that match: everyday school and street (outfits 0–5) and Vietnamese (6–17). `body` left out = either. */
const SETS: { outfit: number; body?: number; hat: number[]; face: number[]; back: number[] }[] = [
  { outfit: 0, hat: [0, 0, 6], face: [0, 0, 1, 2], back: [1, 2] },
  { outfit: 1, body: 1, hat: [0, 0, 11], face: [0, 0, 1], back: [1, 2, 3] },
  { outfit: 2, hat: [0, 6, 7], face: [0, 6], back: [0, 1] },
  { outfit: 3, hat: [0, 8, 10], face: [0, 1, 2], back: [0, 1, 10] },
  { outfit: 4, hat: [0, 6, 7], face: [0, 3], back: [0, 1, 7] },
  { outfit: 5, hat: [0, 4, 9], face: [0, 1, 8], back: [0, 2, 3] },
  { outfit: 6, body: 1, hat: [0, 1], face: [0, 1], back: [0, 3] },
  { outfit: 7, hat: [2], face: [0], back: [0, 4] },
  { outfit: 8, hat: [0, 0, 2], face: [0, 1], back: [0, 3, 4] },
  { outfit: 9, hat: [1, 5], face: [0], back: [0, 6] },
  { outfit: 10, body: 1, hat: [0, 1], face: [0], back: [0, 6] },
  { outfit: 11, hat: [0, 1], face: [0, 2], back: [0, 3, 10] },
  { outfit: 12, body: 0, hat: [0, 4], face: [0, 3, 9], back: [0] },
  { outfit: 13, hat: [3], face: [3, 5], back: [0, 3] },
  { outfit: 14, hat: [0, 1, 3], face: [0], back: [0, 1] },
  { outfit: 15, hat: [3], face: [0, 5], back: [1] },
  { outfit: 16, hat: [0, 6, 1], face: [0, 3], back: [0, 1] },
  { outfit: 17, hat: [0, 5], face: [0], back: [0, 6] },
];

/** Random valid code: 70 % matching everyday and Vietnamese sets, 30 % anything goes. `rnd` in [0, 1). */
export function randomAvatar(rnd: () => number): string {
  const int = (n: number) => Math.min(n - 1, Math.floor(rnd() * n));
  const pick = (a: readonly number[]) => a[int(a.length)]!;
  if (rnd() >= 0.7) return AVATAR_SLOTS.map(({ n }) => int(n).toString(36)).join("");
  const set = SETS[int(SETS.length)]!;
  const body = set.body ?? int(2);
  return formatAvatar({
    body,
    skin: int(5),
    hair: body * 10 + int(10), // 0–9 short cuts, 10–19 long ones
    hairColor: pick([0, 0, 0, 1, 1, 2]),
    outfit: set.outfit,
    hat: pick(set.hat),
    face: pick(set.face),
    back: pick(set.back),
  });
}
