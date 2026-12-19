/** Motion levels: high | medium | low | off (prefers-reduced-motion already mapped to low by settings.ts). */
export type Level = "high" | "medium" | "low" | "off";
export const level = (): Level => (document.documentElement.dataset.motion as Level) || "high";
export const kOf = (l: Level) => ({ high: 1, medium: 0.85, low: 0, off: 0 })[l];
type Gsap = typeof import("gsap").gsap;
let g: Promise<Gsap> | null = null;
/** GSAP is host-only and loaded on first animation, so the lobby paints without it. */
export const loadGsap = (): Promise<Gsap> => (g ??= import("gsap").then((m) => m.gsap));

/** Intro "Loang màu" (about 2.1 s) + entrance. Returns the timeline; `onGo` fires at 1.35 K when the fills start. */
export function playIntro(gsap: Gsap, o: { stage: HTMLElement; root: HTMLElement; K: number }) {
  const { stage, root, K } = o;
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const qa = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
  const cn = q("[data-cn]")!, g = q("[data-gnum]")!, pools = qa("[data-pool]"), words = qa("[data-wi]"), tiles = qa("[data-tile]");
  const fills = tiles.map((t) => t.querySelector<HTMLElement>("[data-fill]")!);
  const hdParts = qa("[data-hd]");
  const outline = g.firstElementChild as HTMLElement, solid = g.lastElementChild as HTMLElement;
  const sc = stage.getBoundingClientRect().width / 1600;
  const cr = cn.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const tx = (cr.left - sr.left) / sc, ty = (cr.top - sr.top) / sc;
  const org = (i: number) => (i % 2 === 0 ? "100% 50%" : "0% 50%");
  const layer = q("[data-intro]")!;
  const tl = gsap.timeline({ onComplete: () => { gsap.set(layer, { autoAlpha: 0 }); } });
  gsap.set(layer, { autoAlpha: 1 });
  gsap.set(tiles, { transition: "none" }); // CSS transitions would fight the tween every frame
  gsap.set(cn, { autoAlpha: 0 });
  gsap.set(g, { x: (1600 - g.offsetWidth) / 2, y: (900 - g.offsetHeight) / 2, scale: 1, autoAlpha: 1 });
  gsap.set(outline, { autoAlpha: 0, scale: 0.9, transformOrigin: "50% 50%" });
  gsap.set(solid, { clipPath: "inset(100% 0% 0% 0%)" });
  gsap.set(pools, { scale: 0.2, autoAlpha: 0 });
  gsap.set(root.querySelector("[data-pools]"), { autoAlpha: 1 });
  tl.to(pools, { scale: 1, autoAlpha: 1, duration: 1.1 * K, ease: "power2.out", stagger: 0.08 * K })
    .to(outline, { autoAlpha: 1, scale: 1, duration: 0.5 * K, ease: "expo.out" }, 0.12 * K)
    .to(solid, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.75 * K, ease: "power3.inOut" }, 0.38 * K)
    .to(outline, { autoAlpha: 0, duration: 0.25 * K }, 1.1 * K)
    .to(g, { x: tx, y: ty, scale: 44 / 420, duration: 0.8 * K, ease: "expo.inOut" }, 1.25 * K)
    .set(cn, { autoAlpha: 1 }, 2.05 * K).set(g, { autoAlpha: 0 }, 2.05 * K)
    .to(root.querySelector("[data-pools]"), { autoAlpha: 0, duration: 0.7 * K, ease: "power2.inOut" }, 1.3 * K);
  const E = 1.35 * K;
  tl.from(hdParts, { autoAlpha: 0, y: -14, duration: 0.5 * K, ease: "power3.out", stagger: 0.04 * K }, E + 0.55 * K)
    .from(words, { autoAlpha: 0, filter: "blur(12px)", y: 18, duration: 0.7 * K, ease: "power3.out", stagger: { amount: Math.min(0.035 * words.length, 0.6) * K } }, E + 0.05 * K)
    .from(tiles, { autoAlpha: 0, scale: 0.96, duration: 0.45 * K, ease: "power3.out", stagger: 0.06 * K, clearProps: "opacity,visibility,transform,scale,transition" }, E + 0.3 * K)
    .fromTo(fills, { clipPath: (i: number) => `circle(0% at ${org(i)})` }, { clipPath: (i: number) => `circle(160% at ${org(i)})`, duration: 0.95 * K, ease: "expo.inOut", clearProps: "clipPath" }, E + 0.55 * K)
    .add(() => tiles.forEach((t) => t.setAttribute("data-lit", "")), E + 0.97 * K);
  return tl;
}

/** Reveal: wrong fills drain, correct pops (CSS), bars + counts. Called after hitstop. */
export function playReveal(gsap: Gsap, o: { stage: HTMLElement; root: HTMLElement; K: number; winIdx: Set<number>; shake: HTMLElement | null; high: boolean }) {
  const { root, K, winIdx } = o;
  const tiles = [...root.querySelectorAll<HTMLElement>("[data-tile]")];
  const wrong = tiles.filter((_, i) => !winIdx.has(i));
  const org = (t: HTMLElement) => (Number(t.dataset.i) % 2 === 0 ? "100% 50%" : "0% 50%");
  const bars = tiles.map((t) => t.querySelector<HTMLElement>("[data-bar] i")).filter(Boolean) as HTMLElement[];
  const ns = tiles.map((t) => t.querySelector<HTMLElement>("[data-n]")).filter(Boolean) as HTMLElement[];
  const meta = tiles.flatMap((t) => [t.querySelector("[data-bar]"), t.querySelector("[data-n]")]).filter(Boolean) as HTMLElement[];
  const tl = gsap.timeline();
  tl.fromTo(wrong.map((t) => t.querySelector("[data-fill]")), { clipPath: (_: number, el: HTMLElement) => `circle(160% at ${org(el.parentElement!)})` }, { clipPath: (_: number, el: HTMLElement) => `circle(0% at ${org(el.parentElement!)})`, duration: 0.8 * K, ease: "expo.inOut", clearProps: "clipPath" }, 0)
    .fromTo(meta, { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.25 * K }, 0.45 * K)
    .fromTo(bars, { scaleX: 0 }, { scaleX: (i: number, el: HTMLElement) => Number(getComputedStyle(el).getPropertyValue("--p")) || 0, duration: 0.8 * K, ease: "expo.out", stagger: 0.06 * K, clearProps: "transform" }, 0.5 * K);
  ns.forEach((n) => {
    const to = Number(n.dataset.n), v = { v: 0 };
    n.textContent = "0";
    tl.to(v, { v: to, duration: 0.8 * K, ease: "power3.out", onUpdate: () => { n.textContent = String(Math.round(v.v)); }, onComplete: () => { n.textContent = String(to); } }, 0.5 * K);
  });
  if (o.high && o.shake) shake(o.shake, 6);
  return tl;
}

/** Trauma-squared screen shake, 380 ms, level high only. */
export function shake(el: HTMLElement, a: number) {
  const t0 = performance.now(), D = 380, seed = Math.random() * 100;
  const nz = (x: number) => Math.sin(x * 1.7 + seed) * 0.6 + Math.sin(x * 3.1 + seed * 2) * 0.4;
  const f = (n: number) => {
    const p = (n - t0) / D;
    if (p >= 1) { el.style.transform = ""; return; }
    const m = a * (1 - p) ** 2;
    el.style.transform = `translate(${nz(n / 16) * m}px,${nz(n / 19 + 9) * m}px)`;
    requestAnimationFrame(f);
  };
  requestAnimationFrame(f);
}
