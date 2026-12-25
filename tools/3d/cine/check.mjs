#!/usr/bin/env node
/**
 * Framing of the final film, five times a second: every face the scene is about between the bars and inside the picture (once they have come in; not
 * in the set-up of the shoes), names inside the picture, never on a face or on each other, everybody in the class photo inside, people not inside
 * each other; tall and wide hats, long names, all natures, 3, 20 and 45 people, 16:9 and 4:3.
 *   node tools/3d/cine/check.mjs [story …]
 */
import { cpus } from "node:os";
import { browse } from "../page.mjs";
import { FILMS, openCine } from "../cine-cases.mjs";

const NATURES = ["confident", "shy", "silly", "cool", "sweet"], BAR = 0.064, only = process.argv.slice(2);
let bad = 0;
const look = (BAR) => {
  const { scene, stage, ctx } = window.live, cam = stage.camera, v = ctx.vec(0, 0, 0), W = innerWidth, H = innerHeight, out = {}, note = (k, t) => (out[k] ??= []).push(t);
  const px = (p) => { v.copy(p).project(cam); return [(v.x / 2 + 0.5) * W, (0.5 - v.y / 2) * H]; };
  let least = 9, near = 9;
  const ball = (av) => { const h = av.bone("head").getWorldPosition(ctx.vec(0, 0, 0)), up = ctx.vec(0, 0.42, 0).applyQuaternion(av.bone("head").getWorldQuaternion(cam.quaternion.clone())).multiplyScalar(0.53).add(h), c = px(up); return { c, r: Math.abs(px(up.clone().add(ctx.vec(0, 0.2, 0)))[1] - c[1]), h, n: av.name }; };
  for (let t = 0.2; t <= scene.secs; t += 0.2) {
    window.liveAt(t);
    const [seg, shot] = scene.shot.split(":"), g = scene.reel.segs.find((x) => t >= x.from && t < x.from + x.secs) ?? scene.reel.segs.at(-1), u = t - g.from + g.skip, people = g.piece.parts;
    if (shot === "feet" || shot === "dark") continue;
    // who has not arrived yet does not count; in the class photo everybody, close up only the winner
    const about = seg === "klass" ? (shot === "near" ? people.slice(0, 1) : u > 1.9 ? people : []) : people.filter((p) => u - p.at > ({ "third.proud": 1.15, "third.shy": 1.05, "late.a": 1.6, "late.b": 1.8, comeback: 1 }[p.act] ?? 0) && !(seg === "runaway" && shot === "joy" && p !== people[0]) && !(shot === "alone" && p !== people[0]));
    const balls = about.map((p) => ball(p.fig.av));
    for (const { c, r, n } of balls) {
      const m = Math.min((c[0] - r) / W, (W - c[0] - r) / W, (c[1] - r) / H - BAR, 1 - BAR - (c[1] + r) / H);
      least = Math.min(least, m);
      if (m < 0) note(`face outside ${seg}:${shot} (${n})`, t);
    }
    const all = people.map((p) => ({ ...ball(p.fig.av), a: p }));
    if (u > 2.7 || seg !== "klass") all.forEach((a, i) => all.slice(i + 1).forEach((b) => { const d = Math.hypot(a.h.x - b.h.x, (a.h.y - b.h.y), a.h.z - b.h.z); if (d < near) near = d; if (d < 0.36) note(`inside each other ${seg} (${a.n}, ${b.n})`, t); }));
    const boxes = [...document.querySelectorAll("[data-t]")].filter((e) => { const o = scene.reel.titles[e.dataset.t]; return t > o.from + 0.9 && t < o.to; }).map((e) => ({ b: [...e.querySelectorAll("[data-line],[data-place],[data-why]")].map((x) => x.getBoundingClientRect()).filter((x) => x.width), t: e.textContent }));
    boxes.forEach(({ b, t: text }, i) => {
      for (const x of b) {
        if (x.left < 4 || x.right > W - 4 || x.top < H * BAR || x.bottom > H * (1 - BAR) + 1) note(`name outside (${text})`, t);
        // the face is a ball: the nearest point of the word
        for (const { c, r } of seg === "klass" ? [] : all) if (Math.hypot(Math.max(x.left - c[0], 0, c[0] - x.right), Math.max(x.top - c[1], 0, c[1] - x.bottom)) < r * 0.95) note(`word on a face ${seg}:${shot} (${text})`, t);
        for (const o of boxes.slice(i + 1)) for (const y of o.b) if (Math.min(x.right, y.right) - Math.max(x.left, y.left) > 1 && Math.min(x.bottom, y.bottom) - Math.max(x.top, y.top) > 3) note("names on each other", t);
      }
    });
  }
  return { out, least, near, secs: scene.secs };
};
const sizes = [[960, 540], [800, 600]], jobs = FILMS.filter((f) => !only.length || only.includes(f)).flatMap((f, k) => sizes.flatMap((size, j) => [3, 20, 45].map((n, i) => ({ scene: `film.${f}`, size, n, p: (k * 2 + i * 3 + j * 4) % 9, as: NATURES[(k + i + j) % 5] }))));
await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => {
  const b = await browse();
  for (let j; (j = jobs.shift()); ) {
    const o = await openCine(b, { ...j, weak: true, four: j.size[0] / j.size[1] < 1.4 });
    await o.page.evaluate(() => { document.querySelector("[data-live]").style.setProperty("opacity", 1); window.live.stage.render = () => {}; });
    const { out, least, near, secs } = await o.page.evaluate(look, BAR), k = Object.entries(out);
    if (k.length || secs < 3 || secs > 24.5) bad++;
    console.log(`${k.length ? "FAIL" : "ok  "} ${j.scene} ${j.size.join("x")} ${j.n} people, person ${j.p} ${j.as}, ${secs.toFixed(1)} s: face at least ${(least * 100).toFixed(1)} % inside, closest heads ${(near * 100).toFixed(0)} cm${k.map(([n, t]) => `\n       ${n} @${t[0].toFixed(1)}…${t.at(-1).toFixed(1)} (${t.length})`).join("")}`);
    await o.close();
  }
  await b.close();
}));
process.exit(bad ? 1 : 0);
