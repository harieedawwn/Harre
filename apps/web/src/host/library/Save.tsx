/** "Lưu thành bộ": a name, a colour and a ground. */
import { useEffect, useRef, useState } from "react";
import type { Theme } from "@harre/core";
import { ThemeTiles } from "../../editor/ThemeTiles";
import { t } from "../../text/t";
import type { Picked } from "../home/library";
import { keepPicked } from "./store";
import s from "./library.module.css";

export function SaveSheet({ title: first, theme: look, onSave, onClose }: { title: string; theme: Theme; /** null = done, else what went wrong */ onSave: (title: string, theme: Theme) => Promise<string | null>; onClose: () => void }) {
  const box = useRef<HTMLDialogElement>(null);
  const [title, setTitle] = useState(first), [theme, setTheme] = useState(look), [busy, setBusy] = useState(false), [err, setErr] = useState<string | null>(null);
  useEffect(() => { box.current?.showModal(); }, []);
  return (
    <dialog ref={box} className={s.sheet} aria-label={t("lib.save")} data-panel onCancel={(e) => { e.preventDefault(); if (!busy) onClose(); }}>
      <form onSubmit={(e) => {
        e.preventDefault();
        if (!title.trim() || busy) return;
        setBusy(true);
        void onSave(title.trim(), theme).then((x) => { setErr(x); setBusy(false); });
      }}>
        <h2>{t("lib.save")}</h2>
        <label className={s.name}>{t("lib.quizName")}<input value={title} maxLength={120} autoFocus onFocus={(e) => e.target.select()} onChange={(e) => setTitle(e.target.value)} /></label>
        <ThemeTiles theme={theme} onChange={setTheme} />
        {err && <p role="alert" className={s.err}>{err}</p>}
        <div className={s.foot}>
          <button type="submit" className={s.white} disabled={busy || !title.trim()}>{busy ? t("lib.making") : t("lib.saveNow")}</button>
          <button type="button" className={s.btn} disabled={busy} onClick={onClose}>{t("lib.close")}</button>
        </div>
      </form>
    </dialog>
  );
}

/** the same after a game with a selection */
export function KeepSheet({ item, onClose }: { item: Picked; onClose: (done: boolean) => void }) {
  return <SaveSheet title={item.title} theme={item.theme} onClose={() => onClose(false)}
    onSave={(title, theme) => keepPicked(item, title, theme).then(() => { onClose(true); return null; }, () => t("editor.errSave"))} />;
}
