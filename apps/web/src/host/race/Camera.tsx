/** "Góc quay": the shots of the race or the tug and their keys. 1–6 a shot, ← → somebody else, 0 the director again. Only where there is a camera (3D). */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { t, type TextKey } from "../../text/t";
import sh from "../shell/shell.module.css";
import { cam } from "./shots";
import s from "./race.module.css";

export function Camera() {
  useSyncExternalStore((f) => cam.on(f), () => cam.version);
  const [open, setOpen] = useState(false), box = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    cam.auto();
    // before the shell hears it: there → is the primary button
    const key = (e: KeyboardEvent) => {
      if (!cam.on3D || e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement).closest?.("input,textarea,select,[data-panel]")) return;
      const n = /^[0-6]$/.test(e.key) ? Number(e.key) : -1;
      if (n === 0) cam.auto();
      else if (n > 0) cam.set(cam.of.list[n - 1]!, cam.focus);
      else if (e.key === "ArrowRight") cam.step(1);
      else if (e.key === "ArrowLeft") cam.step(-1);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    addEventListener("keydown", key, true);
    return () => { removeEventListener("keydown", key, true); cam.auto(); };
  }, []);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !box.current?.contains(e.target as Node)) setOpen(false); };
    addEventListener("pointerdown", away);
    addEventListener("keydown", away);
    return () => { removeEventListener("pointerdown", away); removeEventListener("keydown", away); };
  }, [open]);
  if (!cam.on3D) return null;
  const auto = !cam.hand && !cam.focus, tug = cam.of.id === "tug";
  return (
    <span ref={box} className={s.cam}>
      <button type="button" className={sh.sec} aria-expanded={open} data-testid="race-camera" onClick={() => setOpen(!open)}>{t("race.camera")}</button>
      {open && (
        <span className={s.shots} role="group" aria-label={t("race.camera")}>
          <button type="button" aria-pressed={auto} onClick={() => cam.auto()}><kbd>0</kbd>{t("race.auto")}</button>
          {cam.of.list.map((x, i) => <button key={x} type="button" aria-pressed={!auto && cam.shot === x} onClick={() => cam.set(x, cam.focus)}><kbd>{i + 1}</kbd>{t(tug ? `tug.shot.${x}` as TextKey : `race.shot.${x}` as TextKey)}</button>)}
          <span className={s.follow}><button type="button" onClick={() => cam.step(-1)}><kbd>←</kbd>{t(tug ? "tug.before" : "race.before")}</button><button type="button" onClick={() => cam.step(1)}><kbd>→</kbd>{t(tug ? "tug.after" : "race.after")}</button></span>
        </span>
      )}
    </span>
  );
}
