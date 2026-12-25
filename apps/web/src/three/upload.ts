import type * as THREE from "three";
import type { Avatar } from "./avatars";
import type { Pace } from "./pace";
import type { Stage3D } from "./stage";

/** Shaders first, then the people in small groups, drawn while nobody sees the canvas: the first picture that counts costs as much as any other. False = the screen is gone. */
export async function upload(stage: Stage3D, people: readonly Avatar[], pace: Pace, dead: () => boolean): Promise<boolean> {
  const { renderer: r, scene, camera } = stage, seen = people.map((p) => p.root.visible);
  await r.compileAsync(scene, camera);
  // figures of a performance walk away from their root and are never culled: everything gets back what it had
  const culled: THREE.Object3D[] = [];
  people.forEach((p) => p.root.traverse((o) => { if (o.frustumCulled) culled.push(o), (o.frustumCulled = false); }));
  people.forEach((p) => { p.root.visible = false; });
  stage.render();
  await pace.breathe(true);
  for (let i = 0; i < people.length && !dead(); i += 6) {
    people.forEach((p, k) => { p.root.visible = k >= i && k < i + 6; });
    stage.render();
    await pace.breathe(true);
  }
  if (dead()) return false;
  for (const o of culled) o.frustumCulled = true;
  people.forEach((p, k) => { p.root.visible = seen[k]!; });
  r.shadowMap.needsUpdate = true; // the still shadows were drawn without the people
  stage.render();
  // the graphics card works behind: showing the canvas while it is still busy would stop the page until it is done
  const gl = r.getContext() as WebGL2RenderingContext, done = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  for (const end = performance.now() + 3000; done && !dead() && performance.now() < end && gl.getSyncParameter(done, gl.SYNC_STATUS) !== gl.SIGNALED; ) await new Promise((r) => setTimeout(r, 16));
  gl.deleteSync(done);
  return !dead();
}
