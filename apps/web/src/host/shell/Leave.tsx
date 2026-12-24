/** "Rời phòng": the same quiet button in the corner of every screen of a room. Asks once when people are in it. */
import { useEffect, useRef, useState } from "react";
import { t } from "../../text/t";
import { Icon } from "../../ui/Icon";
import s from "./shell.module.css";

export function Leave({ ask, onLeave }: { ask: boolean; onLeave: () => void }) {
  const [open, setOpen] = useState(false);
  const stay = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    stay.current?.focus({ preventScroll: true }); // Space, pressed to go on, must not close the room
    const esc = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [open]);
  return (
    <>
      <button type="button" className={s.leave} aria-expanded={ask ? open : undefined} aria-label={t("room.leave")} onClick={() => (ask ? setOpen(!open) : onLeave())}><Icon n="exit" size={22} /><span>{t("room.leave")}</span></button>
      {open && (
        <>
          <button type="button" className={s.away} aria-label={t("room.stay")} tabIndex={-1} onClick={() => setOpen(false)} />
          <div className={s.ask} data-panel role="alertdialog" aria-label={t("room.leaveAsk")}>
            <p>{t("room.leaveAsk")}</p>
            <button type="button" className={s.shut} onClick={() => { setOpen(false); onLeave(); }}>{t("end.close")}</button>
            <button ref={stay} type="button" className={s.sec} onClick={() => setOpen(false)}>{t("room.stay")}</button>
          </div>
        </>
      )}
    </>
  );
}
