import { useLayoutEffect, type RefObject } from "react";

/** Shrinks `el` font-size (px) from `base` until its content fits `limit()` high; returns the size used. */
export function fitText(el: HTMLElement, limit: number, base: number, min: number): number {
  let size = base;
  el.style.fontSize = `${size}px`;
  while (size > min && (el.scrollHeight > limit + 1 || el.scrollWidth > el.clientWidth + 1)) {
    size -= 1;
    el.style.fontSize = `${size}px`;
  }
  return size;
}

/** Runs `fn` after layout, whenever fonts load or the subtree changes (KaTeX arrives later). */
export function useRefit(root: RefObject<HTMLElement | null>, fn: () => void, deps: unknown[]) {
  useLayoutEffect(() => {
    const el = root.current;
    if (!el) return;
    let busy = false;
    const run = () => {
      if (busy || !root.current) return; // fonts can finish after the screen has gone
      busy = true;
      fn();
      busy = false;
    };
    run();
    const mo = new MutationObserver(run);
    el.querySelectorAll("[data-fit]").forEach((n) => mo.observe(n, { childList: true, subtree: true, characterData: true }));
    void document.fonts?.ready.then(run);
    return () => mo.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
