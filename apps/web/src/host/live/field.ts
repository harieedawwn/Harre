/** The sports ground behind the school, for the tug and the race: flat paint, the props of yard.glb around it, one toy light. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { loadIfPresent } from "../../three/avatars";
import { mapMaterial, propMaterial, type ToyMaterial } from "../../three/look";

export type PropName = "school_front" | "school_gate" | "flag_pole" | "tree_round" | "tree_tall" | "slide" | "swing" | "sandbox" | "bike_rack" | "planter_box" | "parasol_table" | "food_cart" | "water_tank" | "banner" | "bush_big" | "podium" | "trophy" | "rope";
/** the pieces of props/yard.glb in metres, loaded once for the page */
export class Props {
  private constructor(private geo: Map<string, THREE.BufferGeometry>, private atlas: THREE.Texture | null) {}
  private static one: Promise<Props> | null = null;
  static load(): Promise<Props> {
    return (Props.one ??= loadIfPresent("/3d/props/yard.glb").then((g) => {
      if (!g) throw new Error("props missing");
      const geo = new Map<string, THREE.BufferGeometry>();
      let atlas: THREE.Texture | null = null;
      g.scene.updateMatrixWorld(true);
      g.scene.traverse((o) => {
        const m = o as THREE.Mesh;
        if (!m.isMesh) return;
        atlas = (m.material as THREE.MeshStandardMaterial).map;
        // quantised in the file: real metres as floats once
        const q = new THREE.BufferGeometry();
        for (const n of ["position", "normal", "uv"]) {
          const a = m.geometry.getAttribute(n);
          const d = new Float32Array(a.count * a.itemSize);
          for (let i = 0; i < a.count; i++) for (let k = 0; k < a.itemSize; k++) d[i * a.itemSize + k] = a.getComponent(i, k);
          q.setAttribute(n, new THREE.BufferAttribute(d, a.itemSize));
        }
        q.setIndex(Array.from(m.geometry.index!.array));
        geo.set(o.name, q.applyMatrix4(m.matrixWorld));
      });
      return new Props(geo, atlas);
    }).catch((e: unknown) => {
      Props.one = null;
      throw e;
    }));
  }
  material = (): ToyMaterial => propMaterial(this.atlas);
  /** a fresh copy, already placed; scene disposal may throw it away */
  piece(n: PropName, x = 0, z = 0, h = 0, s = 1, y = 0): THREE.BufferGeometry {
    const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), h), new THREE.Vector3(s, s, s));
    return this.geo.get(n)!.clone().applyMatrix4(m);
  }
  release() {
    this.atlas?.dispose();
  }
}

/** any CSS colour (oklch, var) as sRGB bytes */
export function cssColor(css: string, el: Element = document.documentElement): number {
  const v = css.startsWith("--") ? getComputedStyle(el).getPropertyValue(css) : css;
  const g = Object.assign(document.createElement("canvas"), { width: 1, height: 1 }).getContext("2d", { willReadFrequently: true })!;
  g.fillStyle = "#888";
  g.fillStyle = v.trim();
  g.fillRect(0, 0, 1, 1);
  const [r, a, b] = g.getImageData(0, 0, 1, 1).data;
  return (r! << 16) | (a! << 8) | b!;
}

/** a step of the quiz's hue as the browser mixes it (the ramp is made of calculations a canvas cannot read) */
export function hue(c: { el: HTMLElement }, name: string): number {
  const e = document.createElement("i");
  e.style.color = `var(${name})`;
  c.el.append(e);
  const v = getComputedStyle(e).color;
  e.remove();
  return cssColor(v);
}

type Tone = number;
/** Paint on the ground: rectangles in thin layers, two centimetres apart, so nothing fights for the same depth. */
export class Paint {
  private parts: THREE.BufferGeometry[] = [];
  private tint(g: THREE.BufferGeometry, col: Tone) {
    const n = g.getAttribute("position").count;
    const t = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) t.set([(col >> 16) / 255, ((col >> 8) & 255) / 255, (col & 255) / 255, 1], i * 4);
    g.deleteAttribute("uv");
    g.setAttribute("tint", new THREE.BufferAttribute(t, 4));
    this.parts.push(g.index ? g.toNonIndexed() : g);
  }
  rect(x0: number, x1: number, z0: number, z1: number, layer: number, col: Tone) {
    this.tint(new THREE.PlaneGeometry(x1 - x0, z1 - z0).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, layer * 0.02, (z0 + z1) / 2), col);
    return this;
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, col: Tone) {
    this.tint(new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z), col);
    return this;
  }
  post(x: number, z: number, r: number, h: number, col: Tone) {
    this.tint(new THREE.CylinderGeometry(r, r, h, 12).translate(x, h / 2, z), col);
    return this;
  }
  mesh(): THREE.Mesh {
    const m = new THREE.Mesh(mergeGeometries(this.parts)!, mapMaterial(0));
    m.receiveShadow = true;
    m.castShadow = true;
    return m;
  }
}
export const SAND = 0xf5dcae, GRASS = 0x9bcb72, CLAY = 0xd9795a, CHALK = 0xfff6e6;

/** The world around the pitch: school, trees and hedges beyond `back`, everything clear of the play area. One draw call. */
export function surroundings(p: Props, half: number, back: number): THREE.Mesh {
  const g: THREE.BufferGeometry[] = [];
  const put = (...a: Parameters<Props["piece"]>) => g.push(p.piece(...a));
  put("school_front", 0, back - 5.2);
  put("flag_pole", half * 0.62, back - 2.2);
  for (const s of [-1, 1]) {
    put("tree_round", s * (half + 1.6), back - 2.6, s * 0.7);
    put("tree_tall", s * (half + 4.6), back - 1, s);
    put("tree_round", s * (half + 5.4), back + 3.4, s * 2.1, 0.9);
    for (let i = 0; i < 4; i++) put("bush_big", s * (half * 0.75 + i * 1.7), back - 1.3 - (i % 2) * 0.35, i * 1.3, 0.85);
  }
  put("planter_box", -half * 0.42, back - 1.6);
  put("parasol_table", -half * 0.72, back - 2.7);
  const m = new THREE.Mesh(mergeGeometries(g)!, p.material());
  m.castShadow = m.receiveShadow = true;
  return m;
}
