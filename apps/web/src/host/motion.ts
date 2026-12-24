/** Motion levels: high | medium | low | off (prefers-reduced-motion already mapped to low by settings.ts). */
export type Level = "high" | "medium" | "low" | "off";
export const level = (): Level => (document.documentElement.dataset.motion as Level) || "high";
export type SlowMode = "auto" | "on" | "off";
const SLOW = "harre.slow";
const kept = () => { try { return localStorage.getItem(SLOW); } catch { return null; } };
/** A weak machine ("Máy yếu" in the settings): no blur over the whole screen, 3D at a lower resolution, no small crowd effects. Auto = few cores, little memory, or it was seen drawing 3D below 25 fps. */
export const weak = (): boolean => {
  const mode = document.documentElement.dataset.slow as SlowMode | undefined;
  if (mode === "on" || mode === "off") return mode === "on";
  if (kept() === "1") return true;
  const n = navigator as Navigator & { deviceMemory?: number };
  return (n.hardwareConcurrency || 8) <= 4 || (n.deviceMemory ?? 8) <= 4;
};
/** what the 3D stage found out: counts from the next screen on */
export const learnSlow = () => { try { localStorage.setItem(SLOW, "1"); } catch { /* no storage */ } };
export const forgetSlow = () => { try { localStorage.removeItem(SLOW); } catch { /* no storage */ } };
export const kOf = (l: Level) => ({ high: 1, medium: 0.85, low: 0, off: 0 })[l];
type Gsap = typeof import("gsap").gsap;
let g: Promise<Gsap> | null = null;
/** GSAP is host-only and loaded on first animation, so the lobby paints without it. */
export const loadGsap = (): Promise<Gsap> => (g ??= import("gsap").then((m) => {
  if (new URLSearchParams(location.search).has("gl")) (window as unknown as { gsap: Gsap }).gsap = m.gsap; // tools/slow.mjs asks it what is moving
  return m.gsap;
}));

/** colour spreads from the letter block */
const ORG = "0% 50%";

/** Intro "Loang màu" (about 2.1 s) + entrance. Returns the timeline; `onGo` fires at 1.35 K when the fills start. */
export function playIntro(gsap: Gsap, o: { stage: HTMLElement; root: HTMLElement; K: number }) {
  const { stage, root, K } = o;
  const q = <T extends Element = HTMLElement>(sel: string) => root.querySelector<T>(sel);
  const qa = (sel: string) => [...root.querySelectorAll<HTMLElement>(sel)];
  const cn = q("[data-cn]")!, g = q("[data-gnum]")!, words = qa("[data-wi]"), tiles = qa("[data-tile]");
  const fills = tiles.map((t) => t.querySelector<HTMLElement>("[data-fill]")!);
  const outline = g.firstElementChild as HTMLElement, solid = g.lastElementChild as HTMLElement;
  const W = stage.offsetWidth, H = stage.offsetHeight, big = Math.min(1, W / 1100); // canvas size differs per screen (Stage fluid)
  const sc = stage.getBoundingClientRect().width / W;
  const cr = cn.getBoundingClientRect(), sr = stage.getBoundingClientRect();
  const tx = (cr.left - sr.left) / sc, ty = (cr.top - sr.top) / sc;
  const layer = q("[data-intro]")!;
  const tl = gsap.timeline({ onComplete: () => { gsap.set(layer, { autoAlpha: 0 }); } });
  gsap.set(layer, { autoAlpha: 1 });
  gsap.set(tiles, { transition: "none" }); // CSS transitions would fight the tween every frame
  gsap.set(cn, { autoAlpha: 0 });
  gsap.set(g, { x: (W - g.offsetWidth * big) / 2, y: (H - g.offsetHeight * big) / 2, scale: big, autoAlpha: 1 });
  gsap.set(outline, { autoAlpha: 0, scale: 0.9, transformOrigin: "50% 50%" });
  gsap.set(solid, { clipPath: "inset(100% 0% 0% 0%)" });
  tl.to(outline, { autoAlpha: 1, scale: 1, duration: 0.5 * K, ease: "expo.out" }, 0.12 * K)
    .to(solid, { clipPath: "inset(0% 0% 0% 0%)", duration: 0.75 * K, ease: "power3.inOut" }, 0.38 * K)
    .to(outline, { autoAlpha: 0, duration: 0.25 * K }, 1.1 * K)
    .to(g, { x: tx, y: ty, scale: parseFloat(getComputedStyle(cn).fontSize) / 420, duration: 0.8 * K, ease: "expo.inOut" }, 1.25 * K)
    .set(cn, { autoAlpha: 1 }, 2.05 * K).set(g, { autoAlpha: 0 }, 2.05 * K);
  const E = 1.35 * K;
  // ground and header come with the transition between the screens
  tl.from(words, { autoAlpha: 0, ...(weak() ? {} : { filter: "blur(12px)" }), y: 18, duration: 0.7 * K, ease: "power3.out", stagger: { amount: Math.min(0.035 * words.length, 0.6) * K } }, E + 0.05 * K)
    .from(tiles, { autoAlpha: 0, scale: 0.96, duration: 0.45 * K, ease: "power3.out", stagger: 0.06 * K, clearProps: "opacity,visibility,transform,scale,transition" }, E + 0.3 * K)
    .fromTo(fills, { clipPath: `circle(0% at ${ORG})` }, { clipPath: `circle(160% at ${ORG})`, duration: 0.95 * K, ease: "expo.inOut", clearProps: "clipPath" }, E + 0.55 * K)
    .add(() => tiles.forEach((t) => t.setAttribute("data-lit", "")), E + 0.97 * K);
  return tl;
}

/** Reveal: wrong fills drain, correct pops (CSS), bars + counts. Called after hitstop. */
export function playReveal(gsap: Gsap, o: { stage: HTMLElement; root: HTMLElement; K: number; winIdx: Set<number>; shake: HTMLElement | null; high: boolean }) {
  const { root, K, winIdx } = o;
  const tiles = [...root.querySelectorAll<HTMLElement>("[data-tile]")];
  const wrong = tiles.filter((_, i) => !winIdx.has(i));
  const bars = tiles.map((t) => t.querySelector<HTMLElement>("[data-bar] i")).filter(Boolean) as HTMLElement[];
  const ns = tiles.map((t) => t.querySelector<HTMLElement>("[data-n]")).filter(Boolean) as HTMLElement[];
  const meta = tiles.flatMap((t) => [t.querySelector("[data-bar]"), t.querySelector("[data-n]")]).filter(Boolean) as HTMLElement[];
  const tl = gsap.timeline();
  tl.fromTo(wrong.map((t) => t.querySelector("[data-fill]")), { clipPath: `circle(160% at ${ORG})` }, { clipPath: `circle(0% at ${ORG})`, duration: 0.8 * K, ease: "expo.inOut", clearProps: "clipPath" }, 0)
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

/** Rows start in last question's order, scores roll up, then rows glide to their new places. `prev[i]` = old index of row i. */
export function playBoard(gsap: Gsap, list: HTMLElement, prev: number[], gains: number[], K: number, at: number) {
  const rows = [...list.querySelectorAll<HTMLElement>("[data-row]")];
  const pitch = rows.length > 1 ? rows[1]!.offsetTop - rows[0]!.offsetTop : 0;
  const tl = gsap.timeline({ delay: at });
  rows.forEach((r, i) => {
    const y = ((prev[i] ?? i) - i) * pitch, n = r.querySelector<HTMLElement>("[data-score]"), bar = r.querySelector("[data-len]"), up = r.querySelector("[data-gain]");
    tl.fromTo(r, { autoAlpha: 0, y: y + 26 }, { autoAlpha: 1, y, duration: 0.45 * K, ease: "power3.out" }, 0.05 * K * (prev[i] ?? i));
    if (n) {
      const to = Number(n.dataset.score), v = { v: to - (gains[i] ?? 0) };
      n.textContent = String(v.v);
      tl.to(v, { v: to, duration: 0.8 * K, ease: "power3.out", onUpdate: () => { n.textContent = String(Math.round(v.v)); } }, 0.6 * K);
    }
    if (bar) tl.from(bar, { scaleX: 0, duration: 0.9 * K, ease: "expo.out" }, 0.45 * K);
    if (up) tl.from(up, { autoAlpha: 0, x: -10, duration: 0.35 * K, ease: "power3.out" }, 0.7 * K);
    tl.to(r, { y: 0, duration: 0.7 * K, ease: "power3.inOut", clearProps: "transform" }, 1.5 * K);
  });
  return tl;
}

/** A moment between questions: said big in the middle of the stage, then it takes its place in the header. Returns the seconds until the board may start. */
export function playMoment(gsap: Gsap, el: HTMLElement, stage: HTMLElement, K: number): number {
  const W = stage.offsetWidth, H = stage.offsetHeight;
  const x = (W - el.offsetWidth) / 2 - el.offsetLeft, y = (H - el.offsetHeight) / 2 - el.offsetTop - 20;
  const scale = Math.min(1.9, (W - 80) / el.offsetWidth);
  gsap.timeline()
    .set(el, { x, y, scale, zIndex: 5 })
    .fromTo(el.children, { autoAlpha: 0, y: 24 }, { autoAlpha: 1, y: 0, duration: 0.5 * K, ease: "power3.out", stagger: 0.12 * K })
    .to(el, { x: 0, y: 0, scale: 1, duration: 0.7 * K, ease: "expo.inOut", clearProps: "transform,zIndex" }, 1.7 * K);
  return 2.1 * K;
}

/** Paper confetti for the podium, once, level high only: falls behind the names and is removed. */
export function confetti(gsap: Gsap, box: HTMLElement) {
  const W = box.offsetWidth, H = box.offsetHeight;
  for (let i = 0; i < 70; i++) {
    const p = document.createElement("i");
    p.style.cssText = `position:absolute;left:0;top:0;width:${10 + (i % 3) * 5}px;height:${16 + (i % 4) * 4}px;border-radius:3px;background:var(--c${(i % 4) + 1})`;
    box.append(p);
    const x = Math.random() * W;
    gsap.fromTo(p, { x, y: -40, rotation: Math.random() * 360 }, { x: x + (Math.random() - 0.5) * 260, y: H + 40, rotation: `+=${360 + Math.random() * 500}`, rotationX: 540, duration: 2.6 + Math.random() * 1.8, delay: Math.random() * 0.9, ease: "power1.in", onComplete: () => p.remove() });
  }
}
