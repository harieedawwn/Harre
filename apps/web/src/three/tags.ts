/** Name tags: DOM labels that follow 3D points, keep clear of each other and stay readable with 45 players. */
import * as THREE from "three";

interface Tag {
  el: HTMLElement;
  at: THREE.Vector3;
  on: boolean;
  shown: boolean;
  w: number;
  h: number;
  /** offset found by the layout, eased */
  dx: number;
  dy: number;
  tx: number;
  ty: number;
  sx: number;
  sy: number;
  fixed: boolean;
}

export class Tags {
  private tags = new Map<string, Tag>();
  private wait = 0;
  private v = new THREE.Vector3();
  /** boxes on screen that names should leave free if they can (faces): centre, half sizes; `of` = whose own it is */
  avoid: { x: number; y: number; w: number; h: number; of: string }[] = [];
  constructor(readonly root: HTMLElement) {}

  /** `fixed` labels (spot numbers) never move; the others make room for them */
  add(id: string, text: string, cls: string, fixed = false): HTMLElement {
    let t = this.tags.get(id);
    if (!t) {
      const el = document.createElement("div");
      this.root.append(el);
      t = { el, at: new THREE.Vector3(), on: true, shown: true, w: 0, h: 0, dx: 0, dy: 0, tx: 0, ty: 0, sx: 0, sy: 0, fixed };
      this.tags.set(id, t);
    }
    if (t.el.textContent !== text || t.el.className !== cls) {
      t.el.textContent = text;
      t.el.className = cls;
      t.w = 0;
    }
    return t.el;
  }
  get = (id: string) => this.tags.get(id)?.el;
  has = (id: string) => this.tags.has(id);
  at(id: string, x: number, y: number, z: number) {
    this.tags.get(id)?.at.set(x, y, z);
  }
  show(id: string, on: boolean) {
    const t = this.tags.get(id);
    if (t) t.on = on;
  }
  /** starts unseen, without a fade */
  hide(id: string) {
    const t = this.tags.get(id);
    if (!t) return;
    t.on = t.shown = false;
    t.el.style.opacity = "0";
  }
  remove(id: string) {
    this.tags.get(id)?.el.remove();
    this.tags.delete(id);
  }
  /** text sizes changed (resize) */
  remeasure() {
    for (const t of this.tags.values()) t.w = 0;
    this.wait = 0;
  }

  update(dt: number, cam: THREE.PerspectiveCamera, w: number, h: number, left = 0) {
    const list = [...this.tags.values()];
    for (const t of list) {
      if (!t.w) {
        t.w = t.el.offsetWidth;
        t.h = t.el.offsetHeight;
      }
      this.v.copy(t.at).project(cam);
      t.sx = (this.v.x * 0.5 + 0.5) * w;
      t.sy = (0.5 - this.v.y * 0.5) * h;
      const vis = t.on && this.v.z < 1 && t.sx > left && t.sx < w && t.sy > 0 && t.sy < h;
      if (vis !== t.shown) {
        t.shown = vis;
        t.el.style.opacity = vis ? "1" : "0";
      }
    }
    this.wait -= dt;
    if (this.wait <= 0) {
      this.wait = 0.12;
      this.layout(list.filter((t) => t.shown), w, h, left);
    }
    const k = 1 - Math.exp(-9 * dt);
    for (const t of list) {
      if (dt === 0) (t.dx = t.tx), (t.dy = t.ty);
      t.dx += (t.tx - t.dx) * k;
      t.dy += (t.ty - t.dy) * k;
      t.el.style.transform = `translate3d(${(t.sx + t.dx - t.w / 2).toFixed(1)}px,${(t.sy + t.dy - t.h).toFixed(1)}px,0)`;
    }
  }

  /** push overlapping labels apart, starting from where they were, so the result is stable from call to call */
  private layout(on: Tag[], w: number, h: number, left: number) {
    const gap = 3;
    for (const t of on) {
      t.tx *= t.fixed ? 0 : 0.85;
      t.ty *= t.fixed ? 0 : 0.85;
    }
    for (let it = 0; it < 14; it++) {
      let moved = false;
      for (let i = 0; i < on.length; i++)
        for (let j = i + 1; j < on.length; j++) {
          const a = on[i]!;
          const b = on[j]!;
          const ax = a.sx + a.tx, bx = b.sx + b.tx, ay = a.sy + a.ty - a.h / 2, by = b.sy + b.ty - b.h / 2;
          const ox = (a.w + b.w) / 2 + gap - Math.abs(ax - bx);
          const oy = (a.h + b.h) / 2 + gap - Math.abs(ay - by);
          if (ox <= 0 || oy <= 0 || (a.fixed && b.fixed)) continue;
          moved = true;
          const ka = a.fixed ? 0 : b.fixed ? 1 : 0.5;
          if (oy <= ox * 1.4) {
            const s = ay === by ? (i < j ? -1 : 1) : Math.sign(ay - by);
            a.ty += s * oy * ka;
            b.ty -= s * oy * (1 - ka);
          } else {
            const s = Math.sign(ax - bx) || 1;
            a.tx += s * ox * ka;
            b.tx -= s * ox * (1 - ka);
          }
        }
      // faces: a small step aside, never far from the person it names
      if (this.avoid.length && it < 9)
        for (const a of on) {
          if (a.fixed) continue;
          for (const f of this.avoid) {
            const dx = a.sx + a.tx - f.x, dy = a.sy + a.ty - a.h / 2 - f.y, ox = a.w / 2 + f.w - Math.abs(dx), oy = a.h / 2 + f.h - Math.abs(dy);
            if (ox <= 0 || oy <= 0) continue;
            moved = true;
            if (oy < ox * 1.3) a.ty += (Math.sign(dy) || 1) * oy * 0.6;
            else a.tx += (Math.sign(dx) || 1) * ox * 0.6;
          }
          a.tx = Math.min(a.w * 0.6, Math.max(-a.w * 0.6, a.tx));
          a.ty = Math.min(a.h * 1.1, Math.max(-a.h * 1.1, a.ty));
        }
      if (!moved) break;
    }
    for (const t of on) {
      if (t.fixed) continue;
      const hx = t.w / 2 + 4;
      t.tx = Math.min(w - hx, Math.max(left + hx, t.sx + t.tx)) - t.sx;
      t.ty = Math.min(h - 4, Math.max(t.h + 4, t.sy + t.ty)) - t.sy;
    }
  }
  clear() {
    for (const t of this.tags.values()) t.el.remove();
    this.tags.clear();
  }
}
