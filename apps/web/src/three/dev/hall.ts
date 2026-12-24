/** Pictures of the hall for tools/3d/hall-pics.mjs: the floor plan for phones and the flat screen, and one frame per emote. Greys stay grey. */
import * as THREE from "three";
import { DANCES, PICTURE } from "@harre/core";
import { AvatarFactory, loadIfPresent } from "../avatars";
import { lights, mapMaterial } from "../look";

export async function run(q: URLSearchParams) {
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, alpha: true });
  r.setSize(innerWidth, innerHeight);
  r.setPixelRatio(devicePixelRatio);
  document.body.append(r.domElement);
  document.documentElement.style.background = document.body.style.background = "transparent";
  const s = new THREE.Scene(), { sun, fill } = lights(9, 0, 0);
  s.add(sun, sun.target, fill);
  if (q.get("what") === "map") {
    const set = (await loadIfPresent("/3d/map/hall.glb"))!.scene;
    set.traverse((n) => {
      const m = n as THREE.Mesh;
      if (!m.isMesh) return;
      m.geometry.setAttribute("tint", m.geometry.getAttribute("color"));
      m.geometry.deleteAttribute("color");
      m.material = mapMaterial(0.08);
    });
    s.add(set);
    const { w, h, mid, el } = PICTURE, cam = new THREE.OrthographicCamera(-w / 2, w / 2, h / 2, -h / 2, 1, 80);
    // screen up = (0, cos, −sin): the middle of the picture lies `mid` along it
    cam.position.set(0, mid * Math.cos(el) + 30 * Math.sin(el), -mid * Math.sin(el) + 30 * Math.cos(el));
    cam.rotation.set(-el, 0, 0);
    r.render(s, cam);
    return;
  }
  // one row: dances at a telling moment, then wave, clap, jump, laugh; or every dance in eight frames (what=dances)
  const f = await AvatarFactory.load();
  await f.dances();
  const strip = q.get("what") === "emotes", cols = strip ? 12 : 8, rows = strip ? 1 : DANCES.length;
  const cam = new THREE.OrthographicCamera(-0.72 * cols, 0.72 * cols, 0.82 * rows, -0.82 * rows, 0.1, 60);
  cam.position.set(0, 1.6 * 1.2, 20);
  cam.lookAt(0, 0, 0);
  if (!strip) s.background = new THREE.Color(0x3c5a86);
  const at = (q.get("at") ?? "").split(",").map(Number), code = q.get("code");
  const list: [string, number][] = strip
    ? [...DANCES.map((d, i): [string, number] => [`Dance_${d}`, at[i] || 0.3]), ["Wave", 0.45], ["Clap", 0.25], ["Hop", 0.45], ["Cheer", 0.5]]
    : DANCES.flatMap((d) => Array.from({ length: 8 }, (_, k): [string, number] => [`Dance_${d}`, k / 8]));
  const looks = ["00124000", "11d30a00", "0263cb00", "12f14100", "00515900", "1185a0c0", "034013d0", "10b42600"];
  list.forEach(([clip, t], i) => {
    const row = Math.floor(i / cols), a = f.spawn(code ?? looks[strip ? 0 : row % 8]!, "x", { id: "p" });
    a.play(clip, { fade: 0, hold: true });
    let when = t;
    if (strip && clip.startsWith("Dance_")) {
      // the moment that is furthest from how this dance looks on average
      const at = Array.from({ length: 24 }, () => (a.update(a.length(clip) / 24), a.root.updateMatrixWorld(true), ["wrist.l", "wrist.r", "toes.l", "toes.r", "head"].map((b) => a.bone(b).getWorldPosition(new THREE.Vector3()))));
      const mean = at[0]!.map((_, k) => at.reduce((v, f2) => v.add(f2[k]!), new THREE.Vector3()).divideScalar(24));
      const far = at.map((f2) => f2.reduce((v, p, k) => v + Math.hypot(p.x - mean[k]!.x, p.y - mean[k]!.y), 0));
      when = (far.indexOf(Math.max(...far)) + 1) / 24;
    }
    a.update(when * a.length(clip));
    a.update(0);
    a.h = strip ? 0.25 : 0.3;
    a.setExpr("laugh");
    a.update(0);
    a.root.position.set(((i % cols) - (cols - 1) / 2) * 1.44, ((rows - 1) / 2 - row) * 1.64 - (strip ? 0.68 : 0.62), 0);
    if (strip) a.root.scale.setScalar(1.1);
    s.add(a.root);
  });
  r.render(s, cam);
}
