/** Frame of every host screen: the screen on top, one bar below (menu, room code, actions). The primary button is always the bottom-right one; Space and → press it. */
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../ui/Icon";
import { t } from "../../text/t";
import s from "./shell.module.css";

const Slot = createContext<HTMLElement | null>(null);
const StripSlot = createContext<HTMLElement | null>(null);
/** Text of the current screen beside the menu button. */
export function Strip({ children }: { children: ReactNode }) {
  const slot = useContext(StripSlot);
  return slot && createPortal(children, slot);
}

export interface Primary { label: string; onClick?: () => void; disabled?: boolean; /** submits this form instead of calling onClick */ form?: string; /** false where Space and → are for reading, not for starting something */ keys?: boolean }

/** Actions of the current screen, rendered into the bar. `children` = secondary buttons (class `s.sec` via <Sec>). */
export function Ctl({ primary, children }: { primary?: Primary | null; children?: ReactNode }) {
  const slot = useContext(Slot);
  if (!slot) return null;
  return createPortal(
    <>
      {primary && (
        <button className={s.pri} data-primary={primary.keys === false ? undefined : true} type={primary.form ? "submit" : "button"} form={primary.form} disabled={primary.disabled} onClick={primary.onClick}>{primary.label}</button>
      )}
      {children}
    </>,
    slot,
  );
}
export function Sec({ onClick, children, disabled }: { onClick: () => void; children: ReactNode; disabled?: boolean }) {
  return <button type="button" className={s.sec} onClick={onClick} disabled={disabled}>{children}</button>;
}

/** beside a primary button that does not work yet: how many phones are missing, or another reason */
export const Need = ({ n, teams, text }: { n?: number; teams?: boolean; text?: string }) => <span className={s.need} role="status">{text ?? (teams ? t("lobby.missingTeams") : t("lobby.missing", { n: n ?? 0 }))}</span>;

const typing = (e: HTMLElement) => e.matches("input:not([type=checkbox]):not([type=radio]),textarea,select,[contenteditable]");
let last = -1000;
function onKey(e: KeyboardEvent) {
  if ((e.key !== " " && e.key !== "ArrowRight") || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
  const el = e.target as HTMLElement;
  if (typing(el) || el.closest("[data-panel]")) return;
  if (e.key === " " ? el.matches("button,a,summary,input,label") : el.matches("input")) return; // Space presses the focused control itself
  const b = document.querySelector<HTMLButtonElement>("[data-primary]:not(:disabled)") ?? document.querySelector<HTMLButtonElement>("[data-ctl] button:not(:disabled)");
  if (!b) return;
  e.preventDefault();
  if (performance.now() - last < 350) return; // presentation remotes bounce
  last = performance.now();
  b.click();
}

export function Shell({ children, strip, leave, music, menu, menuOpen, onMenu, menuLabel, keys = true }: { children: ReactNode; strip?: ReactNode; /** the way out of a room, beside the menu */ leave?: ReactNode; /** the music button, beside the strip */ music?: ReactNode; menu?: ReactNode; menuOpen: boolean; onMenu: (open: boolean) => void; menuLabel: string; /** false where Space and → belong to the content (editor) */ keys?: boolean }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  const [side, setSide] = useState<HTMLElement | null>(null);
  useEffect(() => {
    if (!keys) return;
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [keys]);
  useEffect(() => {
    if (!menuOpen) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onMenu(false);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [menuOpen, onMenu]);
  return (
    <Slot.Provider value={slot}><StripSlot.Provider value={side}>
      <div className={s.app}>
        <div className={s.view}>{children}</div>
        <footer className={s.bar}>
          {menu && <button type="button" className={s.menuBtn} aria-expanded={menuOpen} aria-label={menuLabel} onClick={() => onMenu(!menuOpen)}><Icon n={menuOpen ? "close" : "menu"} size={24} /></button>}
          {leave}
          {music}
          <div ref={setSide} className={s.strip}>{strip}</div>
          <div ref={setSlot} className={s.acts} />
        </footer>
        {menuOpen && (
          <>
            <button type="button" className={s.scrim} aria-label={t("host.menuClose")} tabIndex={-1} onClick={() => onMenu(false)} />
            <div className={s.panel} data-panel role="dialog" aria-label={menuLabel}>{menu}</div>
          </>
        )}
      </div>
    </StripSlot.Provider></Slot.Provider>
  );
}
