/**
 * The hare below the end of a page. Pulling on past the end moves the page a little against a light magnet; it springs back unless the pull is
 * quick: three pushes of a wheel, one brisk swipe, Page Down a few times. Then the page glides down to the box. Upward nothing holds.
 * Only a pull that begins at the end counts, so scrolling there, however fast, opens nothing.
 */
import w from "../text/hare.json";
import s from "./hare.module.css";

/** a pull adds up and fades within so many ms; this much opens. A push of a wheel is about 100 */
const FADE = 500, OPEN = 190;
/** ms without a turn of the wheel after which the next one is a new pull (a trackpad runs on without a gap) */
const GAP = 200;
/** a swipe: px, and px/ms over its last moments */
const FAR = 60, FAST = 0.55;
const GLIDE = 700;
/** how far the page gives way, px */
const give = (pull: number) => 38 * (1 - Math.exp(-pull / 130));

function card(): HTMLElement {
  const box = document.createElement("div"), row = (k: "class" | "order" | "family" | "genus" | "speed" | "vi") => `<tr><th scope="row">${w[k]}</th><td>${k === "genus" ? `<i>${w["genus.v"]}</i>` : w[`${k}.v`]}</td></tr>`;
  box.className = s.below!;
  box.innerHTML = `<aside class="${s.box}" data-testid="hare" aria-label="${w.title}"><h2>${w.title}</h2><figure><img src="/hare/hare.webp" alt="" width="440" height="617"><figcaption>${w.caption} <i>${w.latin}</i></figcaption></figure><table><tbody>${(["class", "order", "family", "genus", "speed", "vi"] as const).map(row).join("")}</tbody></table><small>${w.photo}</small></aside>`;
  return box;
}

export function hare(page: HTMLElement): () => void {
  let pull = 0, at = 0, frame = 0, box: HTMLElement | null = null, end = 0, gliding = 0;
  const bottom = () => page.scrollHeight - page.clientHeight, atEnd = () => bottom() - page.scrollTop < 2;
  const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches || /low|off/.test(document.documentElement.dataset.motion ?? "");
  /** everything on the page but its ground gives way together */
  const shift = (px: number) => { for (const c of page.children) if (c !== box) (c as HTMLElement).style.translate = px > 0.2 ? `0 ${(-px).toFixed(1)}px` : ""; };
  const faded = (now: number) => pull * Math.exp((at - now) / FADE);

  const back = () => {
    cancelAnimationFrame(frame);
    const step = () => {
      const p = faded(performance.now());
      shift(give(p));
      if (p > 0.5) frame = requestAnimationFrame(step);
      else pull = 0;
    };
    frame = requestAnimationFrame(step);
  };
  const add = (n: number) => {
    const now = performance.now();
    pull = faded(now) + n;
    at = now;
    if (pull >= OPEN) open(give(pull));
    else back();
  };
  function open(px: number) {
    cancelAnimationFrame(frame);
    pull = 0;
    end = bottom();
    box = card();
    box.style.top = `${page.scrollHeight}px`;
    page.append(box);
    shift(0);
    page.scrollTop = end + px; // where the pull has brought it
    const from = page.scrollTop, start = performance.now();
    // the whole box where there is room for it, else from its title on
    const own = box.firstElementChild as HTMLElement, to = Math.min(bottom(), box.offsetTop + own.offsetTop - Math.max(6, (page.clientHeight - own.offsetHeight) / 2));
    if (calm()) return void (page.scrollTop = to);
    const glide = (now: number) => {
      const k = Math.min(1, Math.max(0, now - start) / GLIDE);
      page.scrollTop = from + (to - from) * (1 - (1 - k) ** 4);
      gliding = k < 1 ? requestAnimationFrame(glide) : 0;
    };
    gliding = requestAnimationFrame(glide);
  }
  const letGo = () => { cancelAnimationFrame(gliding); gliding = 0; };
  const close = () => { letGo(); box?.remove(); box = null; };

  // ---------- wheel and trackpad
  let last = -1e9, own = false;
  const wheel = (e: WheelEvent) => {
    const now = e.timeStamp, fresh = now - last > GAP;
    last = now;
    if (e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    if (e.deltaY < 0) { own = false; pull = 0; return letGo(); }
    if (box) return;
    if (fresh) own = atEnd();
    if (own && atEnd()) add(Math.min(120, e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 100 : 1)));
  };
  // ---------- finger
  let y0 = 0, held = false, way: [number, number][] = [];
  const down = (e: TouchEvent) => {
    letGo();
    held = !box && e.touches.length === 1 && page.contains(e.target as Node) && atEnd();
    y0 = e.touches[0]!.clientY;
    way = [[e.timeStamp, y0]];
  };
  const move = (e: TouchEvent) => {
    if (!held) return;
    if (e.touches.length > 1) return up();
    const y = e.touches[0]!.clientY;
    way.push([e.timeStamp, y]);
    while (way.length > 2 && e.timeStamp - way[0]![0] > 90) way.shift();
    cancelAnimationFrame(frame);
    shift(give(Math.max(0, y0 - y) * 0.8));
  };
  function up(e?: TouchEvent) {
    if (!held) return;
    held = false;
    const [t0, a] = way[0]!, [t1, b] = way.at(-1)!, far = Math.max(0, y0 - b) * 0.8;
    // a finger that rests before it leaves does not swipe
    if (e?.type === "touchend" && y0 - b > FAR && e.timeStamp - t1 < 60 && (a - b) / Math.max(1, t1 - t0) > FAST) return open(give(far));
    pull = Math.min(OPEN - 1, far);
    at = performance.now();
    back();
  }
  // ---------- keys
  const key = (e: KeyboardEvent) => {
    if (e.key === "PageDown" && !e.repeat && !box && atEnd()) add(100);
    else if (/^(PageUp|Home|ArrowUp)$/.test(e.key)) letGo();
  };
  // back up past the end: it was never there
  const scroll = () => { if (box && !gliding && page.scrollTop <= end + 1) close(); };
  const size = () => { if (!box) return; const was = page.scrollTop - end; box.style.top = "0"; end = bottom(); box.style.top = `${page.scrollHeight}px`; page.scrollTop = end + was; };

  const list: [EventTarget, string, (e: never) => void][] = [[window, "wheel", wheel], [window, "touchstart", down], [window, "touchmove", move], [window, "touchend", up], [window, "touchcancel", up], [window, "keydown", key], [page, "scroll", scroll], [window, "resize", size]];
  for (const [t, k, f] of list) t.addEventListener(k, f as EventListener, { passive: true });
  return () => {
    for (const [t, k, f] of list) t.removeEventListener(k, f as EventListener);
    cancelAnimationFrame(frame);
    shift(0);
    close();
  };
}
