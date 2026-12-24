import { useLayoutEffect, type RefObject } from "react";

/** Shrinks `el` font-size (px) from `base` until its content fits `limit()` high; returns the size used. */
export function fitText(el: HTMLElement, limit: number, base: number, min: number): number {
  const fits = (px: number) => {
    el.style.fontSize = `${px}px`;
    return el.scrollHeight <= limit + 1 && el.scrollWidth <= el.clientWidth + 1;
  };
  if (base <= min || fits(base)) return base;
  return largest(min, base, fits);
}
/** The biggest whole step below `hi` for which `fits` holds, `lo` when none does; asks seven times instead of hundreds, as every question costs a layout. Leaves the answer applied. */
export function largest(lo: number, hi: number, fits: (px: number) => boolean, step = 1): number {
  let a = 0, b = Math.ceil((hi - lo) / step), last = -1; // hi - b·step ≤ lo
  while (b - a > 1) {
    const m = (a + b) >> 1;
    last = m;
    if (fits(hi - m * step)) b = m;
    else a = m;
  }
  const size = Math.max(lo, hi - b * step);
  if (last !== b) fits(size);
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
    if (document.fonts?.status !== "loaded") void document.fonts?.ready.then(run); // asked after the first layout: that is what starts a font
    return () => mo.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
