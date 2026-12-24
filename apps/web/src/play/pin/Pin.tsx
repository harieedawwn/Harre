import { useState, type CSSProperties } from "react";
import { t } from "../../text/t";
import s from "./pin.module.css";

/** Phone side of `pinpoint`: the one question type where the phone shows the image (a single request, not the media pack). */
export function PinPad({ src, off, locked, mine, onSubmit }: { src: string | null; off: boolean; locked: boolean; mine: string | null; onSubmit: (value: string) => void }) {
  const [pt, setPt] = useState<[number, number] | null>(null);
  /** width : height of the picture, once it is there */
  const [ratio, setRatio] = useState(0);
  const shown = locked && mine ? (mine.split(",").map(Number) as [number, number]) : pt;
  const tap = (e: React.PointerEvent<HTMLImageElement>) => {
    if (off || locked) return;
    const r = e.currentTarget.getBoundingClientRect();
    const c = (v: number) => Math.min(1, Math.max(0, v));
    setPt([c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]);
  };
  return (
    <>
      <div className={s.wrap}>
        {src ? (
          <div className={s.frame} style={{ "--r": ratio || 1 } as CSSProperties}>
            <img className={s.img} src={src} alt="" decoding="async" draggable={false} onLoad={(e) => setRatio(e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)} onPointerDown={tap} data-testid="pin-img" />
            {shown && ratio > 0 && <i className={s.mark} data-testid="pin-mark" style={{ left: `${shown[0] * 100}%`, top: `${shown[1] * 100}%` }} />}
          </div>
        ) : (
          <p className={s.hint}>{t("q.pinNoImage")}</p>
        )}
      </div>
      {!locked && (
        <button className={s.btn} data-confirm disabled={off || !pt} onClick={() => pt && onSubmit(`${pt[0].toFixed(4)},${pt[1].toFixed(4)}`)}>
          {t("q.pinSubmit")}
        </button>
      )}
    </>
  );
}
