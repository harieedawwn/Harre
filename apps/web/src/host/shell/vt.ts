import { flushSync } from "react-dom";
import { level } from "../motion";

/** Runs a state change as a shared-element transition (elements with the same `view-transition-name` morph). Plain change when motion is low/off or the browser can't. */
export function vt(fn: () => void) {
  const lv = level();
  if (!document.startViewTransition || lv === "low" || lv === "off" || document.hidden) return fn();
  const tr = document.startViewTransition(() => flushSync(fn));
  tr.ready.catch(() => {}); // skipped by a newer transition: the change itself still happens
  tr.finished.catch(() => {});
}
