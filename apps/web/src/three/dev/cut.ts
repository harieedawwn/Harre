/** Avatar cut-outs on a transparent ground, for posters, portraits and phone art. Driven by tools/3d/cut.mjs. */
import * as THREE from "three";
import { AvatarFactory, type Expression } from "../avatars";
import { lights } from "../look";

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setSize(840, 1200, false);
r.setClearColor(0, 0);
const f = await AvatarFactory.load();
const shot = (id: string, code: string, clip: string, t: number, ex: Expression, h: number) => {
  const s = new THREE.Scene();
  const { sun, fill } = lights(4, 0, 0);
  sun.castShadow = false;
  const a = f.spawn(code, id, { id });
  s.add(sun, sun.target, fill, a.root);
  a.place(0, 0, h);
  a.play(clip);
  a.setExpr(ex);
  for (let i = 0; i < t * 30; i++) a.update(1 / 30);
  const c = new THREE.PerspectiveCamera(22, 0.7, 0.1, 50);
  c.position.set(0, 0.95, 4.9);
  c.lookAt(0, 0.68, 0);
  r.render(s, c);
  const url = r.domElement.toDataURL("image/png");
  a.dispose();
  return url;
};
Object.assign(window, { shot, ready: true });
