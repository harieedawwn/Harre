/**
 * What happens on the tree. The page has already drawn the result; a timeline shows how it came about and can be cut off at any moment:
 * then the result simply stands there. `data-hold` keeps a state from being seen before its moment (cup.module.css).
 */
import { HUSH_MS, type CupPlace } from "@harre/core";
import { kOf, level, loadGsap } from "../motion";
import { keyOf, nextOf, type Plan, type Spot } from "./layout";

export type Kind = "still" | "draw" | "advance" | "next";
interface Scene { root: HTMLElement; world: HTMLElement; plan: Plan; old: Plan | null; at: CupPlace; rounds: number; winner: 0 | 1 | null; late: boolean }

/** how much faster than written the timeline after a duel runs */
const paceOf = (late: boolean) => (late ? 0.72 : 1) / kOf(level());
/** the loser is struck out at STRIKE (the line takes 0.4 s, whatever the pace), then nothing moves for HUSH_MS, then the winner sets out at GO + this (s of the timeline) */
const STRIKE = 0.5, GO = 0.98;
const hush = (late: boolean) => STRIKE + (0.4 + HUSH_MS / 1000) * paceOf(late) - GO;
/** ms after a duel at which the winner lands in the next place (sound: `beatsOf`) */
export const landAt = (late: boolean) => (kOf(level()) ? ((1.9 + hush(late)) / paceOf(late)) * 1000 : 200);
/** ms after a duel at which the whole tree is in view again and nothing moves any more */
export const restAt = (late: boolean) => (kOf(level()) ? ((3.5 + hush(late)) / paceOf(late)) * 1000 : 2500);

/** where the portraits of the line stood when the lobby went away */
let line: { at: number; rects: Map<string, DOMRect> } | null = null;
export function keepLine(box: HTMLElement | null) {
  const rects = new Map<string, DOMRect>();
  box?.querySelectorAll<HTMLElement>("[data-line]").forEach((el) => rects.set(el.dataset.line!, el.firstElementChild!.getBoundingClientRect()));
  line = rects.size ? { at: performance.now(), rects } : null;
}

const q = <T extends Element = HTMLElement>(el: Element, sel: string) => el.querySelector<T>(sel);
const mid = (x: Spot) => [x.x + x.f / 2, x.y + x.f / 2] as const;
/** a point on a line of straight pieces, `p` from 0 to 1 */
function along(pts: readonly (readonly [number, number])[], p: number): readonly [number, number] {
  const len = pts.slice(1).map((b, i) => Math.hypot(b[0] - pts[i]![0], b[1] - pts[i]![1])), all = len.reduce((a, b) => a + b, 0);
  let d = p * all;
  for (let i = 0; i < len.length; i++) {
    if (d <= len[i]! || i === len.length - 1) { const k = len[i] ? Math.min(1, d / len[i]!) : 1, a = pts[i]!, b = pts[i + 1]!; return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; }
    d -= len[i]!;
  }
  return pts.at(-1)!;
}

export function play(kind: Kind, o: Scene): (() => void) | undefined {
  const k = kOf(level());
  if (!k) return;
  const { root, world, plan } = o;
  let tl: gsap.core.Timeline | null = null, dead = false;
  const card = (key: string) => q(world, `[data-spot="${key}"] [data-card]`), name = (key: string) => q(world, `[data-spot="${key}"] [data-name]`), words = q(root, "[data-line]");
  // before the first frame: nothing of the end may show
  root.dataset.hold = kind;
  void loadGsap().then((gsap) => {
    if (dead) return;
    const t = (tl = gsap.timeline({ onComplete: () => { delete root.dataset.hold; } }));
    const lift = (at: number) => { t.call(() => { delete root.dataset.hold; }, [], at); if (words) t.from(words, { opacity: 0, y: 18, duration: 0.45, ease: "power3.out", clearProps: "opacity,transform" }, at); };
    const start = kind === "draw" ? draw : kind === "advance" ? advance : next;
    start();
    t.timeScale(kind === "advance" ? paceOf(o.late) : 1 / k);

    /** the portraits fly from the line of the lobby to their places, then the lines run towards the middle */
    function draw() {
      const w = world.getBoundingClientRect(), z = w.width / world.offsetWidth || 1, from = line && performance.now() - line.at < 3000 ? line.rects : new Map<string, DOMRect>();
      const here = [...plan.spots.values()].filter((x) => x.who && card(x.key)), step = Math.min(0.09, 0.9 / here.length);
      here.forEach((x, i) => {
        const a = from.get(x.who!.id), [cx, cy] = mid(x), el = card(x.key)!, at = 0.15 + i * step;
        if (a) t.fromTo(el, { x: (a.left + a.width / 2 - w.left) / z - cx, y: (a.top + a.height / 2 - w.top) / z - cy, scale: a.width / z / x.f, zIndex: 6 }, { x: 0, y: 0, scale: 1, duration: 0.8, ease: "power3.inOut", clearProps: "all" }, at);
        else t.from(el, { opacity: 0, scale: 0.9, duration: 0.5, ease: "power3.out", clearProps: "all" }, at);
        if (name(x.key)) t.from(name(x.key), { opacity: 0, duration: 0.3, clearProps: "opacity" }, at + 0.7);
      });
      const cols = Math.max(1, o.rounds), each = Math.min(0.5, 1.3 / cols);
      plan.ways.forEach((x) => {
        const el = q<SVGPathElement>(world, `[data-way="${x.key}"]`)!, r = Number(x.key.split(".")[0]), len = el.getTotalLength();
        t.fromTo(el, { strokeDasharray: len, strokeDashoffset: len }, { strokeDashoffset: 0, duration: each, ease: "power2.inOut", clearProps: "all" }, 1.15 + r * each * 0.85);
      });
      lift(2.75);
    }

    /** close to the pair: one is struck out, a moment in which nothing moves, the other goes on along the line and lands */
    function advance() {
      const h = hush(o.late);
      const w = o.winner!, side = w ? "b" : "a", keyW = keyOf(o.at, side, o.rounds), to = nextOf(o.at, o.rounds), a = plan.spots.get(keyW)!, b = to ? plan.spots.get(to) : undefined, el = to ? card(to) : null;
      const near = [a, plan.spots.get(keyOf(o.at, w ? "a" : "b", o.rounds))!, ...(b && el ? [b] : [])];
      const W = world.offsetWidth, H = world.offsetHeight;
      const x0 = Math.min(...near.map((x) => Math.min(x.x, x.name.x))), x1 = Math.max(...near.map((x) => Math.max(x.x + x.f, x.name.x + x.name.w))), y0 = Math.min(...near.map((x) => x.y)), y1 = Math.max(...near.map((x) => Math.max(x.y + x.f, x.name.y + Math.min(x.name.h, x.name.lines.length * x.name.px * 1.2))));
      const z = Math.max(1, Math.min(2.6, (W * 0.8) / (x1 - x0), (H * 0.82) / (y1 - y0)));
      t.set(world, { transformOrigin: "0 0", scale: z, x: W / 2 - (z * (x0 + x1)) / 2, y: H / 2 - (z * (y0 + y1)) / 2 }, 0);
      root.dataset.near = "";
      if (to) q(world, `[data-spot="${to}"]`)!.dataset.goal = "";
      t.call(() => { delete root.dataset.near; }, [], 2.5 + h);
      const third = o.at.r === o.rounds - 2 ? q(world, `[data-spot="3${o.at.i ? "b" : "a"}"]`) : null;
      if (third) t.from([...third.querySelectorAll("[data-card],[data-name]")], { opacity: 0, duration: 0.5, clearProps: "opacity" }, 2.5 + h);
      t.call(() => { root.dataset.hold = "gone"; }, [], STRIKE);
      if (b && el) {
        const way = q<SVGPathElement>(world, `[data-won="${keyW}"]`), pts = [mid(a), ...plan.ways.find((x) => x.key === keyW)!.pts, mid(b)] as const, [bx, by] = mid(b), go = { p: 0 };
        const pos = () => { const [x, y] = along(pts, go.p); gsap.set(el, { x: x - bx, y: y - by }); };
        t.set(el, { x: mid(a)[0] - bx, y: mid(a)[1] - by, scale: a.f / b.f, zIndex: 6 }, 0);
        if (way) t.fromTo(way, { strokeDasharray: 1, strokeDashoffset: 1 }, { strokeDashoffset: 0, duration: 0.78, ease: "power2.inOut", clearProps: "all" }, GO + 0.02 + h);
        t.to(go, { p: 1, duration: 0.72, ease: "power2.inOut", onUpdate: pos }, GO + h);
        // it grows only when it has left the two
        t.to(el, { scale: 1.14, duration: 0.3, ease: "power2.inOut" }, 1.4 + h);
        // it falls into its place: the only bounce
        t.to(el, { scale: 1, duration: 0.2, ease: "power3.in", clearProps: "all" }, 1.7 + h);
        const spot = q(world, `[data-spot="${to}"]`)!;
        t.fromTo(spot, { y: 7 / z }, { y: 0, duration: 0.42, ease: "back.out(4)", clearProps: "transform" }, 1.9 + h);
        if (name(to!)) t.from(name(to!), { opacity: 0, duration: 0.25, clearProps: "opacity" }, 1.95 + h);
      }
      t.to(world, { scale: 1, x: 0, y: 0, duration: 0.95, ease: "power3.inOut", clearProps: "all" }, 2.55 + h);
    }

    /** the columns give room to the new round, then the next two are lifted and named */
    function next() {
      let at = 0.1;
      const old = o.old;
      const moved = old ? [...plan.spots.values()].filter((x) => { const y = old.spots.get(x.key); return y && Math.abs(y.x - x.x) + Math.abs(y.y - x.y) + Math.abs(y.f - x.f) > 1; }) : [];
      if (moved.length) {
        at = 0.85;
        for (const x of moved) {
          const y = old!.spots.get(x.key)!, el = q(world, `[data-spot="${x.key}"]`);
          if (el) t.from(el, { x: mid(y)[0] - mid(x)[0], y: mid(y)[1] - mid(x)[1], scale: y.f / x.f, duration: 0.8, ease: "power3.inOut", clearProps: "transform" }, 0);
        }
        const p = { k: 0 }, d = (a: Plan["ways"][number], b: Plan["ways"][number]) => `M${b.pts.map((c, i) => c.map((n, j) => a.pts[i]![j]! + (n - a.pts[i]![j]!) * p.k).join(" ")).join("L")}`;
        const both = plan.ways.map((b, i) => ({ a: old!.ways[i]!, b, els: world.querySelectorAll(`[data-way="${b.key}"],[data-won="${b.key}"]`) }));
        const put = () => both.forEach(({ a, b, els }) => els.forEach((e) => e.setAttribute("d", d(a, b))));
        put();
        t.to(p, { k: 1, duration: 0.8, ease: "power3.inOut", onUpdate: put }, 0);
      }
      lift(at);
    }
  }, () => { delete root.dataset.hold; });
  return () => {
    dead = true;
    tl?.progress(1).kill();
    delete root.dataset.hold;
    delete root.dataset.near;
    q(world, "[data-goal]")?.removeAttribute("data-goal");
  };
}
