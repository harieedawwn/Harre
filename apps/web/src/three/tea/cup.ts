/** A cup of bubble tea, from empty to sold. In the making 4 draw calls, finished 2. */
import * as THREE from "three";
import type { Kit } from "./kit";
import { clear } from "./look";
import { CREAM, CREAM_COLORS, FLOOR, TEA, TEA_COLORS } from "./shape";

export interface CupLook {
  tea: number | null;
  /** 0 … 1, 1 = up to the line */
  level: number;
  top: number | null;
  /** how far the topping has sunk, 0 … 1 */
  sunk?: number;
  cov: number | null;
  /** how much of the cover is on it, 0 … 1 */
  covered: number;
  done: boolean;
}
export const WHOLE = (r: { tea: number; top: number; cov: number }): CupLook => ({ ...r, level: 1, sunk: 1, covered: 1, done: true });
const over = (k: number) => (k <= 0 ? 0 : k >= 1 ? 1 : 1 + 2.2 * (k - 1) ** 3 + 1.2 * (k - 1) ** 2);

export class Cup {
  readonly root = new THREE.Group();
  private mat: ReturnType<Kit["filled"]>;
  private body: THREE.Mesh;
  private cover: THREE.Mesh;
  private lid: THREE.Mesh;
  private glass: THREE.Mesh;
  /** height of the printed line, 0 = none */
  readonly line = { value: 0 };
  constructor(private kit: Kit, own = false) {
    this.mat = kit.filled();
    this.body = new THREE.Mesh(kit.geo.body, this.mat);
    this.cover = new THREE.Mesh(kit.geo.cover_0, this.mat);
    this.lid = new THREE.Mesh(kit.geo.lid, kit.solid);
    this.glass = new THREE.Mesh(kit.geo.glass, own ? clear({ line: this.line }) : kit.clear);
    this.glass.renderOrder = 2;
    // the shader moves the vertices: the cup is never thrown out by the frustum
    for (const m of [this.body, this.cover, this.lid, this.glass]) { m.frustumCulled = false; this.root.add(m); }
  }
  /** `lidded` 0 … 1: the lid comes down */
  set(c: CupLook, lidded = c.done ? 1 : 0) {
    const u = this.mat.u, cov = c.cov === null ? 0 : c.covered, level = FLOOR + (TEA - FLOOR) * c.level, whole = c.done && lidded >= 1;
    this.body.visible = c.tea !== null && c.level > 0.004;
    if (c.tea !== null) TEA_COLORS[c.tea]!.forEach((x, i) => u.uTea.value[i]!.set(x));
    u.uLevel.value = level; u.uTop.value = level + (CREAM - TEA) * cov;
    u.uTopping.value.set(c.top ?? 0, c.sunk ?? 1, c.top === null ? 0 : 1, 0);
    u.uCov.value = cov; u.uKind.value = c.cov ?? 0; u.uPop.value = over((cov - 0.45) / 0.55);
    if (c.cov !== null) { u.uCream.value.set(CREAM_COLORS[c.cov]!); this.cover.geometry = this.kit.geo[`cover_${c.cov}`]!; }
    this.body.geometry = whole ? this.kit.geo[`whole_${c.cov}`]! : this.kit.geo.body!;
    this.cover.visible = cov > 0 && !whole;
    this.lid.visible = lidded > 0 && !whole;
    this.lid.position.y = (1 - over(lidded)) * 0.5;
  }
  dispose() { this.mat.dispose(); if (this.glass.material !== this.kit.clear) (this.glass.material as THREE.Material).dispose(); this.root.removeFromParent(); }
}
