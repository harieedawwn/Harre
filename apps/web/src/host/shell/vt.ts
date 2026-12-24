import { flushSync } from "react-dom";
import { level, weak } from "../motion";

let going: Promise<unknown> | null = null;
/** resolves when no transition is running; never waits longer than one takes */
export const quiet = (): Promise<void> => (going ? Promise.race([going, new Promise((r) => setTimeout(r, 1200))]).then(() => new Promise((r) => setTimeout(r, 50))) : Promise.resolve());

/** Runs a state change as a shared-element transition (elements with the same `view-transition-name` morph). `blur` = from one question to the next: the old screen goes out of focus, the new one comes into focus. On weak machines the same without blur. Plain change when motion is low/off or the browser can't. */
export function vt(fn: () => void, kind?: "blur") {
  const lv = level();
  if (!document.startViewTransition || lv === "low" || lv === "off" || document.hidden) return fn();
  const root = document.documentElement;
  if (kind) root.dataset.vt = weak() ? "soft" : kind;
  const tr = document.startViewTransition(() => flushSync(fn));
  tr.ready.catch(() => {}); // skipped by a newer transition: the change itself still happens
  const end = (going = tr.finished.catch(() => {}).then(() => { if (going === end) going = null; if (kind) delete root.dataset.vt; }));
}
