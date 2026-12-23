/**
 * The projector's ×2 ×3 ×4 moment, laid over whatever screen is there (that screen shows through, blurred and dark).
 * Parent: positioned, `container-type: size`. `at` = seconds since the step began. `<Aura>` is a separate layer, because it outlives this one.
 */
import { useEffect, useRef, useState } from "react";
import type { BoostX } from "@harre/core";
import { BoostTitle, boostClass, startAt } from "../../ui/BoostParts";
import s from "../../ui/boost.module.css";
import { level } from "../motion";
import type { BoostCard } from "./card";

export function Boost({ x, at }: { x: BoostX; at: number }) {
  const cv = useRef<HTMLCanvasElement>(null), veil = useRef<HTMLDivElement>(null);
  const [flat, setFlat] = useState(false);
  const [quiet] = useState(() => level() === "low" || level() === "off");
  const [from] = useState(at);
  useEffect(() => {
    let raf = 0, dead = false, card: BoostCard | null = null;
    const t0 = performance.now() - from * 1000;
    const size = () => card?.resize();
    import("./card").then(async (m) => {
      if (!cv.current) return;
      const c = await m.createCard(cv.current, x);
      if (dead) return c.dispose();
      card = c;
      if (quiet) return c.render(1.9);
      const frame = () => {
        const t = (performance.now() - t0) / 1000;
        c.render(Math.min(t, m.BOOST_SECS));
        if (veil.current) veil.current.style.opacity = String(m.pose(t).veil);
        if (t < m.BOOST_SECS) raf = requestAnimationFrame(frame);
      };
      frame();
    }).catch(() => { if (!dead) setFlat(true); });
    addEventListener("resize", size);
    return () => { dead = true; cancelAnimationFrame(raf); removeEventListener("resize", size); card?.dispose(); };
  }, [x, from, quiet]);
  return (
    <div className={`${boostClass(x)} ${quiet || flat ? s.quiet : ""}`} style={{ position: "absolute", inset: 0, ...startAt(from) }}>
      <div ref={veil} className={s.veil} />
      {flat ? <img className={s.still} src={`/3d/cut/x${x}.webp`} alt="" /> : <canvas ref={cv} className={s.card} />}
      <BoostTitle x={x} />
    </div>
  );
}
