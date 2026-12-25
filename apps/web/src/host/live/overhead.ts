/** Names over the heads (class `tagUp`): where a head is in this frame, and how high its hat stands. Hall and tug. */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";

/** metres from the head bone to just above the hat; hats differ by half a head, a kite on the back does not count */
export function hatTop(a: Avatar): number {
  a.mesh.geometry.computeBoundingBox();
  return Math.min(0.82, Math.max(0.5, a.mesh.geometry.boundingBox!.max.y * a.mesh.parent!.scale.y - 0.646)) + 0.03;
}
/** metres from the middle of the head to the edge of the hat (or the hair) */
export function brim(a: Avatar): number {
  const p = a.mesh.geometry.attributes.position!, k = a.mesh.parent!.scale.y;
  let r = 0;
  for (let i = 0; i < p.count; i++) if (p.getY(i) * k > 0.72) r = Math.max(r, Math.abs(p.getX(i)) * k);
  return r;
}
export function headAt(a: Avatar, into: THREE.Vector3): THREE.Vector3 {
  const head = a.bone("head");
  head.updateWorldMatrix(true, false); // where it is in this frame, not in the last picture
  return into.setFromMatrixPosition(head.matrixWorld);
}
/** the face around a head point as a box on screen that names leave free (Tags.avoid). Changes `q` */
export function faceBox(q: THREE.Vector3, cam: THREE.PerspectiveCamera, w: number, h: number, of: string) {
  q.y += 0.15;
  const r = ((h / (2 * Math.tan((cam.fov * Math.PI) / 360))) * 0.13) / q.distanceTo(cam.position);
  q.project(cam);
  return { x: (q.x / 2 + 0.5) * w, y: (0.5 - q.y / 2) * h, w: r * 1.15, h: r, of };
}
