/** Where the film is shot: the quiz's own ground with a floor that only catches shadows, or the sports ground before sunset. */
import * as THREE from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mapMaterial } from "../../../three/look";
import { cssColor, CLAY, GRASS, Paint, SAND, surroundings } from "../field";
import type { Ctx } from "../scenes";

/** a step of the quiz's hue as the browser mixes it (the ramp is made of calculations a canvas cannot read) */
export function hue(c: Ctx, name: string): number {
  const e = document.createElement("i");
  e.style.color = `var(${name})`;
  c.el.append(e);
  const v = getComputedStyle(e).color;
  e.remove();
  return cssColor(v);
}
export function studio(c: Ctx) {
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(30, 30).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: hue(c, "--g0"), opacity: 0.4 }));
  floor.receiveShadow = true;
  floor.renderOrder = 1;
  // a light from behind in the quiz's own hue lifts hair and shoulders off the ground
  const back = new THREE.DirectionalLight(hue(c, "--g5"), 1.5);
  back.position.set(4, 4.5, -6);
  c.stage.scene.add(floor, back, back.target);
}
export function yard(c: Ctx) {
  const ground = new Paint().rect(-44, 44, -36, 40, 0, SAND).rect(-9.4, 9.4, -5.2, 12, 1, GRASS).rect(-1.5, 1.5, -5.2, 12, 2, CLAY).mesh();
  ground.castShadow = false;
  c.stage.scene.add(ground, surroundings(c.props!, 8, -6.3));
}
/** steps for the class photo: one per row behind the first */
export function risers(c: Ctx, rows: { y: number; z: number; half: number }[], depth: number, studio: boolean): THREE.Mesh | null {
  if (!rows.length) return null;
  const tones = studio ? [hue(c, "--g2"), hue(c, "--g3")] : [0xe8b878, 0xd89c5c];
  const parts = rows.map((r, i) => {
    const w = r.half * 2, g = new RoundedBoxGeometry(w, r.y, depth - 0.012, 2, 0.03).translate(0, r.y / 2, r.z).toNonIndexed();
    const n = g.getAttribute("position").count, t = new Float32Array(n * 4), col = tones[i % 2]!;
    for (let k = 0; k < n; k++) t.set([(col >> 16) / 255, ((col >> 8) & 255) / 255, (col & 255) / 255, 1], k * 4);
    g.deleteAttribute("uv");
    g.setAttribute("tint", new THREE.BufferAttribute(t, 4));
    return g;
  });
  const m = new THREE.Mesh(mergeGeometries(parts)!, mapMaterial(0));
  m.receiveShadow = m.castShadow = true;
  return m;
}
