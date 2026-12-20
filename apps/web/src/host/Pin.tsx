import { useEffect, useState } from "react";
import type { HostView } from "@harre/core";
import { t } from "../text/t";
import { packFor } from "../ui/QImage";
import s from "./host.module.css";

/** Projector side of `pinpoint`: the image, and at reveal the correct regions plus a heat of every tap. */
export function PinStage({ pack, path, reveal }: { pack: string | null; path: string | null; reveal: HostView["reveal"] }) {
  const [src, setSrc] = useState<string | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  useEffect(() => {
    const p = packFor(pack);
    if (!p || !path) return setSrc(null);
    let live = true;
    void p.load().then(() => live && setSrc(p.url_(path)));
    return () => {
      live = false;
      p.release();
    };
  }, [pack, path]);
  if (!src) return null;
  const pct = (n: number) => `${(n * 100).toFixed(3)}%`;
  return (
    <div className={s.pin}>
      <div className={s.pinframe}>
        <img
          className={s.pinimg}
          src={src}
          alt=""
          decoding="async"
          style={size ? { width: size.w, height: size.h } : undefined}
          onLoad={(e) => {
            // fill the projector area (up scale too), keeping the aspect so the 0–1 regions stay exact
            const { naturalWidth: w, naturalHeight: h } = e.currentTarget;
            const k = Math.min(1472 / w, 432 / h);
            setSize({ w: Math.round(w * k), h: Math.round(h * k) });
          }}
        />
        {reveal && (
          <>
            <div className={s.heat} data-testid="pin-heat">
              {reveal.taps.map(([x, y], i) => <i key={i} style={{ left: pct(x), top: pct(y) }} />)}
            </div>
            {reveal.regions.map((r, i) => (
              <b key={i} className={s.reg} data-testid="pin-region" style={{ left: pct(r.x), top: pct(r.y), width: pct(r.w), height: pct(r.h) }} />
            ))}
            <span className={s.pinn}>{t("q.revealCorrect")} ({reveal.correctCount}/{reveal.answered})</span>
          </>
        )}
      </div>
    </div>
  );
}
