/** Avatar cut-outs on a transparent ground, for posters, portraits and phone art. Driven by tools/3d/cut.mjs. */
import * as THREE from "three";
import { AvatarFactory, type Expression } from "../avatars";
import { lights } from "../look";

const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
r.setClearColor(0, 0);
const f = await AvatarFactory.load();
const shot = (id: string, code: string, clip: string, t: number, ex: Expression, h: number, bust = false) => {
  r.setSize(bust ? 480 : 840, bust ? 480 : 1200, false);
  const s = new THREE.Scene();
  const { sun, fill } = lights(4, 0, 0);
  sun.castShadow = false;
  const a = f.spawn(code, id, { id });
  s.add(sun, sun.target, fill, a.root);
  a.place(0, 0, h);
  a.play(clip);
  a.setExpr(ex);
  for (let i = 0; i < t * 30; i++) a.update(1 / 30);
  const c = new THREE.PerspectiveCamera(22, bust ? 1 : 0.7, 0.1, 50);
  // bust = hair to waist, always with some chest in the picture: rows and lists use this one
  c.position.set(0, bust ? 0.92 : 0.95, bust ? 2.75 : 4.9);
  c.lookAt(0, bust ? 0.8 : 0.68, 0);
  r.render(s, c);
  const url = r.domElement.toDataURL("image/png");
  a.dispose();
  return url;
};
/** scalp and hair of a style under a hat exactly as the app builds them, in metres (tools/3d/hair-check.mjs compares) */
const hair = (style: number, hat: number) => f.wardrobe.hair(style, hat).map((g) => ({ n: g.index!.count / 3, pos: Array.from(g.getAttribute("position").array, (v) => Math.round(v * f.wardrobe.rig.scale.x * 1e4) / 1e4) }));
Object.assign(window, { shot, hair, ready: true });
