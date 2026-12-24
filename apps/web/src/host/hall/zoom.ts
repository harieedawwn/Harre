/** The teacher looks closer: wheel or two fingers zoom where they point, a drag moves the picture, a double click shows everybody again. */
import { useEffect, useRef, type RefObject } from "react";
import { hallBus } from "./bus";

export const MAX_ZOOM = 5;
/** Calls `tap` only for a real click, not at the end of a drag. Returns the way to stop. */
export function gestures(el: HTMLElement, tap: (x: number, y: number) => void): () => void {
  const at = new Map<number, { x: number; y: number }>();
  let moved = 0;
  const wheel = (e: WheelEvent) => {
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1);
    hallBus.view?.zoom(e.clientX, e.clientY, Math.exp(-Math.max(-160, Math.min(160, px)) * (e.ctrlKey ? 0.008 : 0.0022)));
  };
  const down = (e: PointerEvent) => {
    if (e.button) return;
    if (!at.size) moved = 0;
    at.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const move = (e: PointerEvent) => {
    const p = at.get(e.pointerId);
    if (!p) return;
    const o = [...at].find(([id]) => id !== e.pointerId)?.[1], dx = e.clientX - p.x, dy = e.clientY - p.y;
    moved += Math.hypot(dx, dy);
    if (moved > 6 && !el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    if (o) {
      const was = Math.hypot(p.x - o.x, p.y - o.y), is = Math.hypot(e.clientX - o.x, e.clientY - o.y);
      if (was > 8) hallBus.view?.zoom((e.clientX + o.x) / 2, (e.clientY + o.y) / 2, is / was, true);
      hallBus.view?.pan(dx / 2, dy / 2);
    } else if (moved > 6) hallBus.view?.pan(dx, dy);
    at.set(e.pointerId, { x: e.clientX, y: e.clientY });
  };
  const up = (e: PointerEvent) => void at.delete(e.pointerId);
  const click = (e: MouseEvent) => { if (moved <= 6) tap(e.clientX, e.clientY); };
  const twice = () => { if (moved <= 6) hallBus.view?.reset(); };
  el.addEventListener("wheel", wheel, { passive: false });
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  el.addEventListener("click", click);
  el.addEventListener("dblclick", twice);
  return () => {
    el.removeEventListener("wheel", wheel);
    el.removeEventListener("pointerdown", down);
    el.removeEventListener("pointermove", move);
    el.removeEventListener("pointerup", up);
    el.removeEventListener("pointercancel", up);
    el.removeEventListener("click", click);
    el.removeEventListener("dblclick", twice);
  };
}
export function useZoom(ref: RefObject<HTMLElement | null>, tap: (x: number, y: number) => void, on: boolean) {
  const now = useRef(tap);
  now.current = tap; // a new view in the middle of a gesture must not end it
  useEffect(() => (on && ref.current ? gestures(ref.current, (x, y) => now.current(x, y)) : undefined), [ref, on]);
}
/** the buttons: around the middle of the picture */
export const zoomBy = (el: HTMLElement | null, k: number) => {
  const b = el?.getBoundingClientRect();
  if (b) hallBus.view?.zoom(b.left + b.width / 2, b.top + b.height / 2, k);
};
