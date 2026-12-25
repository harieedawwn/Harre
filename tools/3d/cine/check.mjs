#!/usr/bin/env node
/**
 * Framing of a cutscene, ten times a second: the face between the bars and inside the picture (not in the set-up of the shoes), hands and
 * jump too in the last picture, the name inside the picture and never on the face, for tall and wide hats, long names, all natures, 16:9 and 4:3.
 *   node tools/3d/cine/check.mjs [WxH …]
 */
import { cpus } from "node:os";
import { browse } from "../page.mjs";
import { openCine } from "../cine-cases.mjs";

const sizes = process.argv.length > 2 ? process.argv.slice(2).map((x) => x.split("x").map(Number)) : [[960, 540], [800, 600]];
const NATURES = ["confident", "shy", "silly", "cool", "sweet", "dramatic", "sleepy"], BAR = 0.064;
let bad = 0;
const look = (BAR) => {
  const { scene, stage, ctx } = window.live, cam = stage.camera, av = scene.people()[0], v = ctx.vec(0, 0, 0), W = innerWidth, H = innerHeight, out = {}, note = (k, t) => (out[k] ??= []).push(t);
  const px = (p) => { v.copy(p).project(cam); return [(v.x / 2 + 0.5) * W, (0.5 - v.y / 2) * H]; };
  let least = 9;
  for (let t = 1.8; t <= scene.secs; t += 0.1) {
    scene.player.seek(t);
    scene.s.onTime(t, scene.shot);
    if (scene.shot === "feet") continue;
    const head = av.bone("head"), up = ctx.vec(0, 0.42, 0).applyQuaternion(head.getWorldQuaternion(cam.quaternion.clone())).multiplyScalar(0.53).add(head.getWorldPosition(ctx.vec(0, 0, 0)));
    const c = px(up), r = Math.abs(px(up.clone().add(ctx.vec(0, 0.2, 0)))[1] - c[1]);
    least = Math.min(least, (c[0] - r) / W, (W - c[0] - r) / W, (c[1] - r) / H - BAR, 1 - BAR - (c[1] + r) / H);
    if (c[0] - r < 0 || c[0] + r > W || c[1] - r < H * BAR || c[1] + r > H * (1 - BAR)) note("face outside", t);
    if (scene.shot === "joy") for (const n of ["hand.l", "hand.r", "foot.l", "foot.r"]) { const q = px(av.bone(n).getWorldPosition(ctx.vec(0, 0, 0))); if (q[0] < 0 || q[0] > W || q[1] < H * BAR || q[1] > H * (1 - BAR)) note(`${n} outside`, t); }
    if (t < 7) continue;
    for (const e of document.querySelectorAll("[data-title] span,[data-place]")) {
      const b = e.getBoundingClientRect();
      if (b.left < 4 || b.right > W - 4 || b.top < H * BAR || b.bottom > H * (1 - BAR)) note("name outside", t);
      // the face is a ball: the nearest point of the word
      const dx = Math.max(b.left - c[0], 0, c[0] - b.right), dy = Math.max(b.top - c[1], 0, c[1] - b.bottom);
      if (Math.hypot(dx, dy) < r * 0.95) note("word on the face", t);
    }
  }
  return { out, least };
};
const jobs = sizes.flatMap((size) => Array.from({ length: 9 }, (_, p) => ({ size, p, as: NATURES[p % 7] })));
await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => {
  const b = await browse();
  for (let j; (j = jobs.shift()); ) {
    const o = await openCine(b, { ...j, weak: true, four: j.size[0] / j.size[1] < 1.4 });
    await o.page.evaluate(() => document.querySelector("[data-live]").style.setProperty("opacity", 1));
    const { out, least } = await o.page.evaluate(look, BAR), k = Object.entries(out);
    if (k.length) bad++;
    console.log(`${k.length ? "FAIL" : "ok  "} ${j.size.join("x")} person ${j.p} ${j.as}: face at least ${(least * 100).toFixed(1)} % inside${k.map(([n, t]) => `\n       ${n} @${t[0].toFixed(1)}…${t.at(-1).toFixed(1)} (${t.length})`).join("")}`);
    await o.close();
  }
  await b.close();
}));
process.exit(bad ? 1 : 0);
