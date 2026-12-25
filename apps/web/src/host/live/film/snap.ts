/** Pictures for the prints on the table: drawn once from the canvas, before or after a scene runs, never while it does. */
import * as THREE from "three";
import type { Avatar } from "../../../three/avatars";
import type { Stage3D } from "../../../three/stage";
import { hatTop } from "../overhead";

/** the shape of a print and its size in px */
export const PRINT = { w: 1160, h: 870 };

/** draws one picture of the size of a print; `aim` sets the camera, `light` develops the picture brighter than the screen shows it. The canvas on the screen gets its own size back, the caller draws it again */
export function snap(stage: Stage3D, aim: () => void, light = 1): HTMLCanvasElement {
  const r = stage.renderer, ratio = r.getPixelRatio(), { w, h } = stage.size, out = document.createElement("canvas");
  out.width = PRINT.w;
  out.height = PRINT.h;
  r.setPixelRatio(1);
  r.setSize(PRINT.w, PRINT.h, false);
  aim();
  const was = r.toneMappingExposure;
  r.toneMappingExposure = was * light;
  r.info.reset();
  r.render(stage.scene, stage.camera);
  out.getContext("2d")!.drawImage(r.domElement, 0, 0);
  r.toneMappingExposure = was;
  r.setPixelRatio(ratio);
  r.setSize(w, h, false);
  return out;
}

const V = new THREE.Vector3();
/** the picture of now in the shape of a print: as wide as the screen shows it, or as tall where the screen is narrower */
export function whole(cam: THREE.PerspectiveCamera) {
  const a = PRINT.w / PRINT.h, tan = Math.tan((cam.fov * Math.PI) / 360);
  if (cam.aspect > a) cam.fov = (Math.atan((tan * cam.aspect) / a) * 360) / Math.PI;
  cam.aspect = a;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
}
/** the lens looks at these people from where it is: hats, hands and as much of the legs as fits */
export function onto(cam: THREE.PerspectiveCamera, who: readonly Avatar[], low = 0.3) {
  cam.aspect = PRINT.w / PRINT.h;
  cam.updateProjectionMatrix();
  cam.updateMatrixWorld();
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  const see = (v: THREE.Vector3) => {
    v.project(cam);
    x0 = Math.min(x0, v.x), x1 = Math.max(x1, v.x), y0 = Math.min(y0, v.y), y1 = Math.max(y1, v.y);
  };
  for (const a of who) {
    a.root.updateMatrixWorld(true);
    const head = a.bone("head").getWorldPosition(new THREE.Vector3()), hips = a.bone("hips").getWorldPosition(new THREE.Vector3());
    for (const s of [-1, 1]) see(V.set(head.x + s * 0.3, head.y + hatTop(a) + 0.05, head.z)), see(V.set(head.x + s * 0.34, head.y + 0.1, head.z)), see(V.set(hips.x + s * 0.2, Math.max(hips.y - 0.215 + low, 0.02), hips.z));
    for (const n of ["hand.l", "hand.r"]) see(a.bone(n).getWorldPosition(V));
  }
  const e = cam.projectionMatrix.elements, k = Math.min(2 / (x1 - x0), 2 / (y1 - y0)) * 0.94, cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
  for (let c = 0; c < 4; c++) {
    const w = e[4 * c + 3]!;
    e[4 * c] = k * (e[4 * c]! - cx * w);
    e[4 * c + 1] = k * (e[4 * c + 1]! - cy * w);
  }
  cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
}
