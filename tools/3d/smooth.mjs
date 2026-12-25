#!/usr/bin/env node
/**
 * How smooth a scene is, by number. Plays it at 60 steps a second and looks at the camera and the hero's joints:
 *   repeated = steps on which nothing of the hero moved; jump = largest change of speed from one step to the next, m/s;
 *   slide = how far the ball of a foot travels while it stands on the floor, cm. A cut starts a new count.
 * The limits for the jumps come from people: CMU walks with starts, stops and turns, made as small as our figures (`--cmu`).
 *   node tools/3d/smooth.mjs tug:in | tug:won | race:start | race:end | rare:solo … | cine:<story>:<nature> …       CMU=<clone> node tools/3d/smooth.mjs --cmu
 */
import { join } from "node:path";
import { load } from "./lib.mjs";

const JOINTS = ["hips", "head", "hand.l", "hand.r", "foot.l", "foot.r"];
/** 99 % of all steps of the CMU takes below stay under these (`--cmu` prints them); the last one in a hundred is a heel hitting the floor, or a marker lost. The camera is held to half the steps of a walking head; one that stands far off (the toy town) may move as much faster as it is farther than 3 m */
export const LIMIT = { hips: 0.36, head: 0.48, hand: 0.6, foot: 0.69, camera: 0.072 };
/** While somebody runs, jumps or falls (`fast` of the act): 99 % of the steps of ten CMU runs and jumps (`--cmu --fast`). Small bodies move in shorter times (the same accelerations, not the same speeds), hence × 1.75 / 1.15 */
export const FAST = { hips: 0.65, head: 0.68, hand: 1.07, foot: 1.37, camera: 0.072 };
const FLOOR = 0.0138 + 0.004, SLIDE = 1;

if (process.argv.includes("--cmu")) {
  const T = await load("three"), { readBvh } = await import("./bvh.mjs");
  // --fast: runs (09, 16_35, 16_45) and jumps (13, 16_01, 16_03)
  const TAKES = process.argv.includes("--fast") ? ["09_01", "09_03", "09_06", "16_35", "16_45", "16_01", "16_03", "13_11", "13_13", "13_40"] : ["07_01", "07_04", "07_08", "07_12", "08_01", "08_05", "16_11", "16_15", "16_21", "16_33"];
  const by = { hips: "Hips", head: "Head", hand: "LeftHand RightHand", foot: "LeftFoot RightFoot" }, all = { hips: [], head: [], hand: [], foot: [] };
  for (const id of TAKES) {
    const { rest, frames } = readBvh(T, join(process.env.CMU, "data", id.split("_")[0].padStart(3, "0"), `${id}.bvh`), 60);
    const tall = Math.max(...Object.values(rest.p).map((p) => p.y)) - Math.min(...Object.values(rest.p).map((p) => p.y)), k = 1.15 / tall;
    for (const [g, names] of Object.entries(by)) for (const n of names.split(" ")) for (let i = 8; i < frames.length - 4; i++) { // the ends of a take jump from and to the T-pose
      const [a, b, c] = [frames[i - 2].p[n], frames[i - 1].p[n], frames[i].p[n]];
      all[g].push(Math.hypot(c.x - 2 * b.x + a.x, c.y - 2 * b.y + a.y, c.z - 2 * b.z + a.z) * 60 * k);
    }
  }
  for (const [g, x] of Object.entries(all)) { x.sort((a, b) => a - b); console.log(g, `median ${x[x.length >> 1].toFixed(3)}  99 % ${x[Math.floor(x.length * 0.99)].toFixed(3)}  99.9 % ${x[Math.floor(x.length * 0.999)].toFixed(3)}  max ${x.at(-1).toFixed(3)}  (${x.length} steps)`); }
  process.exit(0);
}

/** in the page: n steps of 1/60 s, everything that has to be judged afterwards */
const run = ({ n, joints }) => {
  const { scene, stage, ctx } = window.live, out = [], v = ctx.vec(0, 0, 0);
  for (let i = 0; i < n; i++) {
    stage.time += 1 / 60;
    stage.hooks.forEach((f) => f(1 / 60, stage.time));
    if (!scene.camera) stage.director.update(1 / 60);
    const hero = scene.hero ? scene.hero() : (scene.roles?.().find((o) => o.act === 0)?.av ?? scene.people()[0]) || null, c = stage.camera;
    const f = { shot: `${typeof scene.shot === "string" ? scene.shot : ""}#${stage.director.cuts}`, cam: [...c.position.toArray(), ...c.quaternion.toArray(), c.fov], fast: !!scene.fast, far: stage.director.on ? stage.director.now.d / 3 : 1 };
    if (hero?.root.visible) {
      hero.root.updateMatrixWorld(true);
      f.j = joints.map((k) => hero.bone(k).getWorldPosition(v).toArray());
      f.toes = ["toes.l", "toes.r"].map((k) => hero.bone(k).getWorldPosition(v).toArray());
      f.floor = hero.onGround(0, 0);
    }
    out.push(f);
    if (scene.done) break;
  }
  return out;
};
export function judge(F) {
  const d = (a, b, c) => Math.hypot(c[0] - 2 * b[0] + a[0], c[1] - 2 * b[1] + a[1], c[2] - 2 * b[2] + a[2]) * 60;
  const worst = { hips: [0], head: [0], hand: [0], foot: [0], camera: [0] }, over = {};
  let repeated = 0, still = 0, slide = [0], seen = 0;
  // `worst` as a share of the limit that holds in that moment
  const put = (k, x, i) => { const top = (F[i].fast || F[i - 1].fast ? FAST : LIMIT)[k]; if (x / top > (worst[k][3] ?? 0)) worst[k] = [x, F[i].shot, i, x / top, top]; if (x > top) over[k] = (over[k] ?? 0) + 1; };
  const on = [null, null];
  F.forEach((f, i) => {
    const a = F[i - 1], b = F[i - 2], cont = a && a.shot === f.shot, two = cont && b && b.shot === f.shot;
    if (two) put("camera", d(b.cam, a.cam, f.cam) / Math.max(1, f.far), i);
    if (cont && a.cam.every((x, k) => Math.abs(x - f.cam[k]) < 1e-7)) still++;
    if (!f.j) return void (on[0] = on[1] = null);
    seen++;
    if (cont && a.j && f.j.every((p, k) => p.every((x, m) => Math.abs(x - a.j[k][m]) < 1e-6))) repeated++;
    if (two && a.j && b.j) f.j.forEach((p, k) => put(JOINTS[k].split(".")[0], d(b.j[k], a.j[k], p), i));
    f.toes.forEach((p, k) => {
      if (!cont || p[1] - f.floor > FLOOR || p[1] - f.floor < 0.005) return void (on[k] = null);
      on[k] ??= { p, n: 0 };
      if (on[k].n < 2) on[k].p = p; // a foot has two steps to arrive
      const s = Math.hypot(p[0] - on[k].p[0], p[2] - on[k].p[2]) * 100;
      if (++on[k].n > 3 && s > slide[0]) slide = [s, f.shot, i];
    });
  });
  return { steps: F.length, seen, repeated, still, worst, over, slide };
}
const { browser, cases, openCase } = await import("./scenes-open.mjs");
const { openCine } = await import("./cine-cases.mjs");
const b = await browser();
let bad = 0;
await Promise.all(process.argv.slice(2).map(async (arg) => {
  const [kind, name, who] = arg.split(":");
  const tug = ["tug", "race", "rare"].includes(kind) && { ...cases.find((c) => c.name === `${kind}-${name}`), hold: true, size: [640, 360] };
  const o = tug ? await openCase(b, tug) : await openCine(b, { scene: `film.${name}`, as: who, size: [640, 360] });
  const F = [];
  for (let k = 0; k < (kind === "rare" ? 3 : tug ? 7 : 40) && !(F.length && (await o.page.evaluate(() => window.live.scene.done))); k++) F.push(...(await o.page.evaluate(run, { n: 60, joints: JOINTS })));
  await o.close();
  const r = judge(F), at = (w) => (w[1] === undefined ? "" : ` (${w[1]} @${(w[2] / 60).toFixed(2)})`);
  const fail = r.repeated > 0 || r.slide[0] > SLIDE || Object.keys(r.over).length > 0;
  if (fail) bad++;
  console.log(`${fail ? "FAIL" : "ok  "} ${arg}: ${(r.steps / 60).toFixed(1)} s, hero seen ${(r.seen / 60).toFixed(1)} s · repeated poses ${r.repeated} · camera still ${r.still} · foot slide ${r.slide[0].toFixed(2)} cm${at(r.slide)}`);
  for (const [k, w] of Object.entries(r.worst)) console.log(`       ${k.padEnd(6)} jump ${w[0].toFixed(3)} / ${w[4] ?? LIMIT[k]} m/s${at(w)}${r.over[k] ? `  over on ${r.over[k]} steps` : ""}`);
}));
await b.close();
process.exit(bad ? 1 : 0);
