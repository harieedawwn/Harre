/** Dev page (vite dev only, not in the build): /src/three/dev/index.html?view=avatars. Driven by tools/3d/*.mjs. */
import * as THREE from "three";
import { AvatarFactory } from "../avatars";
import { codeFor } from "./code";
import { lights } from "../look";

const q = new URLSearchParams(location.search);
const w = window as unknown as Record<string, unknown>;

async function avatars() {
  const f = await AvatarFactory.load();
  const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  r.setSize(innerWidth, innerHeight);
  r.setPixelRatio(1);
  document.body.append(r.domElement);
  const s = new THREE.Scene();
  s.background = new THREE.Color(0xbfe0f2);
  const { sun, fill } = lights(8, 0, 0);
  s.add(sun, sun.target, fill);
  const cols = Number(q.get("cols") ?? 6);
  const rows = Number(q.get("rows") ?? 2);
  const cam = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 0.3, 100);
  const H = rows * 1.62;
  cam.position.set(0, H / 2 - 0.1, (H / 2 / Math.tan((10 * Math.PI) / 180)) * 1.02);
  cam.lookAt(0, H / 2 - 0.1, 0);
  const clips = q.get("clips")?.split(",");
  const at = (q.get("at") ?? "0.3").split(",").map(Number);
  let tris = 0;
  for (let i = 0; i < cols * rows; i++) {
    const seek = q.has("seeker") && i === 0;
    const a = f.spawn(codeFor(`p${i}`), "x", { kind: seek ? "seeker" : q.has("shadow") && i === 1 ? "shadow" : "kid", id: `p${i}` });
    a.root.position.set(((i % cols) - (cols - 1) / 2) * 1.12, (rows - 1 - Math.floor(i / cols)) * 1.62, 0);
    const c = clips?.[i % clips.length];
    if (c) {
      a.play(c, { fade: 0, hold: true });
      a.update(at[Math.floor(i / clips.length) % at.length]! * a.length(c));
      if (c === "Startled") a.setExpr("surprised");
      if (c === "Caught") a.setExpr("cry_happy");
    }
    a.h = Number(q.get("h") ?? 0.35) * (q.has("back") && i % 2 ? 8 : 1);
    a.update(0);
    s.add(a.root);
    tris += a.mesh.geometry.index!.count / 3;
  }
  r.render(s, cam);
  console.log(`avg tris ${Math.round(tris / cols / rows)} calls ${r.info.render.calls}`);
}
const view = q.get("view") ?? "avatars";
if (view === "avatars") await avatars();
else if (view === "hall") await (await import("./hall")).run(q);
else await (await import("./picker")).run(view, q);
w.ready = true;
