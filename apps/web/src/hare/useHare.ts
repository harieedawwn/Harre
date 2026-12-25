/** Something lies below the end of a page (hare.ts). This is all the first load carries: it waits until somebody is at the end and goes on. */
import { useEffect, type RefObject } from "react";

const PULLS = ["wheel", "touchstart", "keydown"] as const;
export function useHare(page: RefObject<HTMLElement | null>, on = true) {
  useEffect(() => {
    const el = page.current;
    if (!el || !on) return;
    let gone = false, undo = () => {};
    const off = () => PULLS.forEach((k) => removeEventListener(k, go));
    const go = () => {
      if (el.scrollHeight - el.clientHeight - el.scrollTop > 200) return;
      off();
      import("./hare").then((m) => { if (!gone) undo = m.hare(el); }, () => {});
    };
    PULLS.forEach((k) => addEventListener(k, go, { passive: true }));
    return () => { gone = true; off(); undo(); };
  }, [page, on]);
}
