import { createContext, useContext, useLayoutEffect, useRef } from "react";
import type { Mood } from "./look";

/** Eight ready pictures (public/3d/cut) for covers, posters and the pages before joining. People use their own look. */
export const LOOKS = ["king", "aodai", "bomber", "hanbok", "rock", "gam", "ninja", "uncle"] as const;
export type Look = (typeof LOOKS)[number];
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h ^ (h >>> 13)) >>> 0; };

/** player id → avatar code, so rows that only carry an id show the right person. Filled once per room view. */
export const Codes = createContext<ReadonlyMap<string, string>>(new Map());
export const Model = ({ look, className }: { look: Look; className?: string }) => <img className={className} src={`/3d/cut/${look}.webp`} width={840} height={1200} alt="" draggable={false} decoding="async" />;

let look: typeof import("./look") | undefined;
/** hair to waist with room for the tallest hat, in the 480 × 720 picture */
const BUST = { x: 30, y: 104, w: 420, h: 420 };
/** the whole figure without the empty margins of that picture: nothing any code wears is outside */
const FULL = { x: 56, y: 96, w: 392, h: 548 };
/** Someone's avatar. `bust` = square, hair to waist, for rows and lists; otherwise the whole figure (5:7), `small` when it is shown under 360 px. */
export function Avatar({ id, code, mood = "smile", bust, small, className }: { id?: string; code?: string; mood?: Mood; bust?: boolean; small?: boolean; className?: string }) {
  const codes = useContext(Codes);
  const c = code ?? codes.get(id ?? "") ?? "00000000";
  const el = useRef<HTMLCanvasElement>(null);
  const k = bust || small ? 2 : 1, r = bust ? BUST : FULL;
  useLayoutEffect(() => {
    let live = true;
    const show = (f: HTMLCanvasElement) => {
      const g = el.current?.getContext("2d");
      if (!live || !g) return;
      const { width: w, height: h } = g.canvas;
      g.clearRect(0, 0, w, h);
      g.drawImage(f, r.x / k, r.y / k, r.w / k, r.h / k, 0, 0, w, h);
      g.canvas.dataset.ready = c;
    };
    const have = look?.ready(c, mood, k);
    if (have) show(have);
    else void import("./look").then((m) => (look = m).figure(c, mood, k)).then(show, () => { /* offline: the place stays empty */ });
    return () => { live = false; };
  }, [c, mood, k, r]);
  return <canvas ref={el} className={className} width={r.w / k} height={r.h / k} aria-hidden="true" data-avatar={c} />;
}
