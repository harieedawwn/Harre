/**
 * Pictures of the eight models (public/3d/cut, rendered by us). Until everyone has their own look (P17), a player's look
 * comes from the id, so the phone and the projector show the same person.
 */
export const LOOKS = ["king", "aodai", "bomber", "hanbok", "rock", "gam", "ninja", "uncle"] as const;
export type Look = (typeof LOOKS)[number];
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0; };
export const lookOf = (id: string): Look => LOOKS[hash(id) % LOOKS.length]!;

/** `bust` = hair to waist (square); otherwise head to knees (7:10). */
export function Avatar({ id, look = lookOf(id ?? ""), bust, className }: { id?: string; look?: Look; bust?: boolean; className?: string }) {
  return <img className={className} src={`/3d/cut/${look}${bust ? "-bust" : ""}.webp`} width={bust ? 480 : 840} height={bust ? 480 : 1200} alt="" draggable={false} decoding="async" data-look={look} />;
}
