import { flushSync } from "react-dom";
import { level, weak } from "../motion";

/** Runs a state change as a shared-element transition (elements with the same `view-transition-name` morph). `blur` = from one question to the next: the old screen goes out of focus, the new one comes into focus. On weak machines the same without blur. Plain change when motion is low/off or the browser can't. */
export function vt(fn: () => void, kind?: "blur") {
  const lv = level();
  if (!document.startViewTransition || lv === "low" || lv === "off" || document.hidden) return fn();
  const root = document.documentElement;
  if (kind) root.dataset.vt = weak() ? "soft" : kind;
  const tr = document.startViewTransition(() => flushSync(fn));
  tr.ready.catch(() => {}); // skipped by a newer transition: the change itself still happens
  tr.finished.catch(() => {}).then(() => { if (kind) delete root.dataset.vt; });
}
