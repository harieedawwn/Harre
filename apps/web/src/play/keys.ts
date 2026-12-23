import { useEffect } from "react";

/** Laptop players: 1–6 or A–F press the pads, Enter sends where there is a send button. Works on whatever pads are on screen. */
export function usePadKeys() {
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      const el = document.activeElement as HTMLElement | null;
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey || el?.matches("input,textarea,select")) return;
      if (e.key === "Enter") {
        const send = document.querySelector<HTMLButtonElement>("[data-confirm]:enabled");
        if (!send || (el?.matches("button") && !el.matches("[data-pad],[data-confirm]"))) return;
        e.preventDefault();
        return send.click();
      }
      const i = /^[1-6]$/.test(e.key) ? Number(e.key) - 1 : /^[a-f]$/i.test(e.key) ? e.key.toLowerCase().charCodeAt(0) - 97 : -1;
      const pad = i < 0 ? null : document.querySelectorAll<HTMLButtonElement>("[data-pad]")[i];
      if (pad && !pad.disabled) pad.click();
    };
    addEventListener("keydown", on);
    return () => removeEventListener("keydown", on);
  }, []);
}
