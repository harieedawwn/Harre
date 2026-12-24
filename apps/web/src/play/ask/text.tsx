/** Text of a question on the phone. KaTeX comes only when a deck has a formula, and once it is there it draws in the same frame. */
import { useEffect, useLayoutEffect, useRef, useState } from "react";

type Render = (src: string) => string;
let render: Render | null = null;
let coming: Promise<void> | null = null;
const math = () => (coming ??= import("../../net/math").then((m) => void (render = m.renderRich), () => void (coming = null)));

export function T({ text, className }: { text: string; className?: string }) {
  const formula = text.includes("$");
  const [, redraw] = useState(0);
  useEffect(() => { if (formula && !render) void math().then(() => redraw(1)); }, [formula]);
  const box = useRef<HTMLSpanElement>(null);
  // a formula does not wrap: one that is wider than its place gets smaller letters
  useLayoutEffect(() => {
    const el = box.current, place = el?.parentElement;
    if (!el || !place) return;
    const fit = () => {
      el.style.fontSize = "";
      const cs = getComputedStyle(place), room = place.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
      const wide = Math.max(0, ...[...el.querySelectorAll<HTMLElement>(".katex-html,.katex")].map((k) => k.getBoundingClientRect().width));
      if (room > 0 && wide > room) el.style.fontSize = `${Math.max(0.5, (0.98 * room) / wide)}em`;
    };
    fit();
    void document.fonts?.ready.then(fit);
    const ro = new ResizeObserver(fit);
    ro.observe(place);
    return () => ro.disconnect();
  }, [text, formula && !!render]);
  if (formula && render) return <span ref={box} className={className} dangerouslySetInnerHTML={{ __html: render(text) }} />;
  return <span className={className} style={{ whiteSpace: "pre-line", ...(formula ? { opacity: 0 } : {}) }}>{text}</span>;
}

/** one picture through the worker, never the media pack ("images/x.webp" → <pack>/x.webp) */
export const picture = (pack: string | null, path: string | null) => (path?.startsWith("data:") ? path : pack && path?.startsWith("images/") ? `${pack}/${path.slice(7)}` : null);

const kept = new Map<string, HTMLImageElement>();
/** fetches what the next question will need while this one is on the screen */
export function ready(pack: string | null, texts: readonly string[], paths: readonly (string | null)[]) {
  if (texts.some((x) => x.includes("$"))) void math();
  for (const p of paths) {
    const src = picture(pack, p);
    if (!src || kept.has(src)) continue;
    const img = new Image();
    img.src = src;
    kept.set(src, img);
    if (kept.size > 12) kept.delete(kept.keys().next().value!); // old phones: a few decoded pictures at most
  }
}
