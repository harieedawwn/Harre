import { useRef, useState } from "react";
import { t } from "../../text/t";
import s from "./pin.module.css";

/** Phone side of `pinpoint`: the one question type where the phone shows the image (a single request, not the media pack). */
export function PinPad({ src, off, locked, mine, onSubmit }: { src: string | null; off: boolean; locked: boolean; mine: string | null; onSubmit: (value: string) => void }) {
  const img = useRef<HTMLImageElement>(null);
  const [pt, setPt] = useState<[number, number] | null>(null);
  const [ready, setReady] = useState(false);
  const shown = locked && mine ? (mine.split(",").map(Number) as [number, number]) : pt;
  const tap = (e: React.PointerEvent<HTMLImageElement>) => {
    if (off || locked) return;
    const r = e.currentTarget.getBoundingClientRect();
    const c = (v: number) => Math.min(1, Math.max(0, v));
    setPt([c((e.clientX - r.left) / r.width), c((e.clientY - r.top) / r.height)]);
  };
  const el = img.current;
  return (
    <>
      {!locked && <p className={s.hint}>{t("q.pinHint")}</p>}
      <div className={s.wrap}>
        {src ? (
          <img ref={img} className={s.img} src={src} alt="" decoding="async" draggable={false} onLoad={() => setReady(true)} onPointerDown={tap} data-testid="pin-img" />
        ) : (
          <p className={s.hint}>{t("q.pinNoImage")}</p>
        )}
        {shown && ready && el && (
          <i className={s.mark} data-testid="pin-mark" style={{ left: el.offsetLeft + shown[0] * el.offsetWidth, top: el.offsetTop + shown[1] * el.offsetHeight }} />
        )}
      </div>
      {!locked && (
        <button className={s.btn} disabled={off || !pt} onClick={() => pt && onSubmit(`${pt[0].toFixed(4)},${pt[1].toFixed(4)}`)}>
          {t("q.pinSubmit")}
        </button>
      )}
    </>
  );
}
