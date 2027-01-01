/** Hands that are where the things are: shoulder and elbow bend for it, no arm gets longer. After `Avatar.update`. */
import * as THREE from "three";
import type { Avatar } from "../../three/avatars";

const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), u = new THREE.Vector3(), v = new THREE.Vector3(), g = new THREE.Vector3(), q = new THREE.Quaternion(), q2 = new THREE.Quaternion();
const turn = (o: THREE.Object3D, by: THREE.Quaternion) => { o.parent!.getWorldQuaternion(q2); o.quaternion.premultiply(q2.clone().invert().multiply(by).multiply(q2)); o.updateWorldMatrix(false, true); };
/** `k` 0 … 1: how much of the way from what the clip does */
export function reach(av: Avatar, side: "l" | "r", to: THREE.Vector3, k: number) {
  if (k <= 0.001) return;
  const up = av.bone(`upperarm.${side}`), low = av.bone(`lowerarm.${side}`), palm = av.bone(`handslot.${side}`);
  up.updateWorldMatrix(true, true);
  a.setFromMatrixPosition(up.matrixWorld); b.setFromMatrixPosition(low.matrixWorld); c.setFromMatrixPosition(palm.matrixWorld);
  const one = a.distanceTo(b), two = b.distanceTo(c), most = (one + two) * 0.985;
  g.copy(c).lerp(to, k);
  const far = Math.min(most, Math.max(Math.abs(one - two) + 0.01, a.distanceTo(g)));
  u.subVectors(a, b).normalize(); v.subVectors(c, b).normalize();
  const now = u.angleTo(v), want = Math.acos(Math.max(-1, Math.min(1, (one * one + two * two - far * far) / (2 * one * two)))), axis = u.cross(v);
  if (axis.lengthSq() < 1e-6) axis.set(1, 0, 0);
  turn(low, q.setFromAxisAngle(axis.normalize(), want - now));
  c.setFromMatrixPosition(palm.matrixWorld);
  turn(up, q.setFromUnitVectors(u.subVectors(c, a).normalize(), v.subVectors(g, a).normalize()));
}
/** a point as the body sees it: to its left, up from its feet, ahead */
export function near(av: Avatar, left: number, up: number, ahead: number, into: THREE.Vector3): THREE.Vector3 {
  const s = Math.sin(av.h), k = Math.cos(av.h), p = av.root.position;
  return into.set(p.x + left * k + ahead * s, p.y + up, p.z - left * s + ahead * k);
}
