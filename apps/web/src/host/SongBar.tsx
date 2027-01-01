/** The one bar of "Đoán nhạc": the song's own wave filling up while it is heard, going back softly in the silence between. No numbers (docs/spec/modes.md). */
import { useEffect, useMemo, useRef } from "react";
import type { HostView } from "@harre/core";
import { songPlace } from "@harre/core/quiz/song.js";
import { usePeaks, useReplay } from "./music/heard";
import s from "./host.module.css";

/** `now` = clock of the room; without it (preview of the editor) the bar stands */
export function SongBar({ v, now }: { v: HostView; now?: () => number }) {
  const q = v.question!, peaks = usePeaks(q.audio), replay = useReplay();
  const full = useRef<HTMLElement>(null), last = useRef(v.phase === "intro" ? 0 : v.phase === "reveal" ? 1 : 0.4);
  const d = useMemo(() => {
    const p = peaks ?? new Float32Array(60).fill(0.3), top = peaks ? Math.max(0.01, ...p) : 1, w = 120 / p.length;
    return [...p].map((x, i) => { const h = Math.max(5, (x / top) * 100); return `M${(i * w + w * 0.15).toFixed(2)} ${((100 - h) / 2).toFixed(1)}h${(w * 0.7).toFixed(2)}v${h.toFixed(1)}h-${(w * 0.7).toFixed(2)}z`; }).join("");
  }, [peaks]);
  const { phase, openAt, pausedAt } = v, heardAt = phase === "reveal" && replay.on ? replay.at : null;
  useEffect(() => {
    const put = (x: number) => { last.current = x; full.current!.style.clipPath = `inset(0 ${(1 - x) * 100}% 0 0)`; };
    const at = heardAt !== null ? () => songPlace(Math.min(performance.now() - heardAt, q.timeMs - 1), q.timeMs).bar : phase === "open" && now ? () => songPlace((pausedAt ?? now()) - openAt, q.timeMs).bar : null;
    if (!at) return put(phase === "intro" ? 0 : last.current); // ended: it stays where it was
    let id = 0;
    const step = () => { put(at()); if (pausedAt === null || heardAt !== null) id = requestAnimationFrame(step); };
    step();
    return () => cancelAnimationFrame(id);
  }, [phase, openAt, pausedAt, heardAt, now, q.timeMs]);
  const wave = <svg viewBox="0 0 120 100" preserveAspectRatio="none" aria-hidden="true"><path d={d} /></svg>;
  return <div className={s.songbar} data-song data-testid="song-bar">{wave}<b ref={full}>{wave}</b></div>;
}
