/**
 * What a served customer gets: the own drink, large. The straw goes in, hold to drink, the level sinks, done. Five pictures rendered
 * from the models lie on each other (tools/3d/tea/pics.mjs); the class gets no three.js for it.
 */
import { useEffect, useRef } from "react";
import type { Drink as Recipe } from "@harre/core/modes/tea/rules.js";
import { CREAM_COLORS, TEA_COLORS } from "../../three/tea/shape";
import { t } from "../../text/t";
import s from "./drink.module.css";

/** seconds of holding for the whole cup */
export const DRINK_S = 3.2;
/** the cover is gone after this part of it */
const COVER = 0.34;
/** where the ground and the line of the tea lie in the picture, and half the width there (parts of its height and width) */
const AT = { floor: 0.9335, tea: 0.5302, r0: 0.258, r1: 0.325, flat: 0.141 };
export default function Drink({ drink: d, onDone }: { drink: Recipe; onDone: () => void }) {
  const box = useRef<HTMLButtonElement>(null), tea = useRef<HTMLImageElement>(null), top = useRef<HTMLElement>(null), cover = useRef<HTMLImageElement>(null), cup = useRef<HTMLSpanElement>(null), hold = useRef(false), done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    let id = 0, last = performance.now(), left = 1, over = 0, lean = 0;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const f = (now: number) => {
      id = requestAnimationFrame(f);
      const dt = Math.min(0.05, (now - last) / 1000), sip = hold.current && left > 0; last = now;
      if (sip) left = Math.max(0, left - dt / DRINK_S);
      const low = 1 - left, c = Math.max(0, 1 - low / COVER), level = Math.max(0, 1 - Math.max(0, low - COVER * 0.35) / (1 - COVER * 0.35)), y = AT.floor + (AT.tea - AT.floor) * level, r = AT.r0 + (AT.r1 - AT.r0) * level;
      box.current!.dataset.left = left.toFixed(2);
      // the surface is round: what is left is cut along the front of an ellipse, and the ellipse lies on it in the colour of the tea
      const w = r * 100, h = r * AT.flat * 62.5;
      tea.current!.style.clipPath = level < 0.01 ? "inset(100% 0 0)" : `inset(${y * 100}% 0 0)`;
      Object.assign(top.current!.style, { left: `${50 - w}%`, width: `${w * 2}%`, top: `${y * 100 - h}%`, height: `${h * 2}%`, opacity: level < 0.02 ? "0" : "1" });
      // the cover sinks with it and gets thinner from below
      cover.current!.style.transform = `translateY(${(y - AT.tea) * 100}%) scale(${0.8 + 0.2 * (r / AT.r1)},${0.25 + 0.75 * c})`; cover.current!.style.opacity = String(Math.min(1, c * 6));
      lean += ((sip ? 1 : 0) - lean) * (1 - Math.exp(-14 * dt));
      cup.current!.style.transform = calm ? "" : `rotate(${-2.5 * lean}deg) scale(${1 - 0.012 * lean + (sip ? Math.sin(now / 65) * 0.004 : 0)},${1 + 0.008 * lean})`;
      if (left <= 0 && !over) { over = now; navigator.vibrate?.(20); }
      if (over && now - over > 700) { over = Infinity; done.current(); }
    };
    id = requestAnimationFrame(f);
    return () => cancelAnimationFrame(id);
  }, [d.tea, d.top, d.cov]);
  const on = () => { hold.current = true; }, off = () => { hold.current = false; }, pic = (n: string) => `/3d/tea/drink/${n}.webp`;
  return (
    <button ref={box} type="button" className={s.drink} data-testid="drink" aria-label={t("station.drink")} onContextMenu={(e) => e.preventDefault()}
      onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); on(); }} onPointerUp={off} onPointerCancel={off} onBlur={off} onKeyDown={(e) => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); on(); } }} onKeyUp={off}>
      <span className={s.up}><span ref={cup} className={s.cup}>
        <img ref={tea} src={pic(`t${d.tea}${d.top}`)} alt="" draggable={false} />
        <i ref={top} style={{ background: `radial-gradient(${TEA_COLORS[d.tea]![2]},${TEA_COLORS[d.tea]![1]})`, boxShadow: `0 0 0 1px color-mix(in srgb,${CREAM_COLORS[d.cov]} 40%,transparent)` }} />
        <img ref={cover} className={s.cover} src={pic(`c${d.cov}`)} alt="" draggable={false} />
        <img src={pic("cup")} alt="" draggable={false} />
        <img className={s.lid} src={pic("lid")} alt="" draggable={false} />
      </span></span>
    </button>
  );
}
