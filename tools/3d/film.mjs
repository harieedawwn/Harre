#!/usr/bin/env node
/**
 * The film after the last question (host/live/film) in the real app: every story × 16:9 and 4:3 × 3, 20 and 45 players.
 * At five moments a second: faces of the first three inside the picture and not behind anybody or any word, their names inside the picture and not covered,
 * nobody closer to a neighbour than 5 cm into them (bodies, heads, hands), 14–20 s in all, ≤ 350k triangles and ≤ 200 draw calls.
 *   node tools/3d/film.mjs [story,story] [--n 3,20,45] [--size 820x1180] [--shots <folder> [--frames 8]]     pictures of 45 players at 16:9
 */
import { cpus } from "node:os";
import { join } from "node:path";
import { browser as launch, openCase } from "./scenes-open.mjs";
import { FILMS } from "./film-cases.mjs";

const args = process.argv.slice(2);
const opt = (k) => { const i = args.indexOf(k); return i < 0 ? null : args.splice(i, 2)[1]; };
const shots = opt("--shots"), frames = Number(opt("--frames") ?? 8), ns = (opt("--n") ?? "3,20,45").split(",").map(Number), size = opt("--size")?.split("x").map(Number), only = args[0]?.split(",");
const STEP = 0.2; // whole frames of liveStep
let bad = 0;

/** in the page: what is wrong with this frame */
const look = () => {
  const { scene, stage, ctx } = window.live, cam = stage.camera, v = ctx.vec(0, 0, 0), eye = cam.position;
  const box = document.querySelector("[data-live]").getBoundingClientRect(), W = box.width, H = box.height, id = scene.now.id, out = [];
  const px = (p) => { v.copy(p).project(cam); return [(v.x / 2 + 0.5) * W, (0.5 - v.y / 2) * H]; };
  const bone = (a, n) => a.bone(n).getWorldPosition(ctx.vec(0, 0, 0));
  const men = scene.roles().filter((o) => o.av.root.visible).map(({ av, act }) => {
    av.root.updateMatrixWorld(true);
    const p = av.root.position, head = bone(av, "head"), top = head.clone(); // the joint is at the neck
    const mid = ctx.vec(0, 0.42, 0).applyQuaternion(av.bone("head").getWorldQuaternion(new av.root.quaternion.constructor())).multiplyScalar(0.52).add(head);
    return { act, n: av.name, x: p.x, y: p.y, z: p.z, head: mid, neck: top, hands: [bone(av, "hand.l"), bone(av, "hand.r")], hips: bone(av, "hips"), dark: av.shade > 0.5 };
  });
  const words = [...document.querySelectorAll("[data-testid=film] [data-name] span, [data-testid=film] [data-name] p")].filter((e) => e.textContent).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, x: r.left, y: r.top, r: r.right, b: r.bottom }; });
  const tags = [...document.querySelectorAll("[data-live] [class*=tag]")].filter((e) => e.style.opacity !== "0" && e.offsetWidth).map((e) => { const r = e.getBoundingClientRect(); return { t: e.textContent, x: r.left, y: r.top, r: r.right, b: r.bottom }; });
  for (const q of [...words, ...tags]) if (q.x < -1 || q.y < -1 || q.r > innerWidth + 1 || q.b > H + 1) out.push(`name outside "${q.t}"`);
  const F = 0.2; // half a face
  for (const m of men.filter((m) => m.act < 3)) {
    const c = px(m.head), d = m.head.distanceTo(eye), r = Math.abs(px(m.head.clone().add(ctx.vec(0, F, 0)))[1] - c[1]);
    m.px = r * 2;
    if (c[0] - r < 0 || c[0] + r > W || c[1] - r < 0 || c[1] + r > H) out.push(`face outside ${m.n} ${c.map(Math.round)} r${Math.round(r)}`);
    if (id !== "march") for (const o of men) {
      if (o === m || o.head.distanceTo(eye) > d) continue;
      const q = px(o.head), s = Math.abs(px(o.head.clone().add(ctx.vec(0, 0.23, 0)))[1] - q[1]);
      if (Math.hypot(q[0] - c[0], q[1] - c[1]) < s + r * 0.4) out.push(`face hidden ${m.n} by ${o.n}`);
    }
    if (scene.cup.visible) {
      const p = scene.cup.position.clone().add(ctx.vec(0, 0.2, 0)), q = px(p), s = Math.abs(px(p.clone().add(ctx.vec(0, 0.17, 0)))[1] - q[1]);
      if (p.distanceTo(eye) < d && Math.hypot(q[0] - c[0], q[1] - c[1]) < s + r * 0.5) out.push(`cup on face ${m.n}`);
    }
    for (const q of [...words, ...tags]) if (q.x < c[0] + r * 0.7 && q.r > c[0] - r * 0.7 && q.y < c[1] + r * 0.7 && q.b > c[1] - r * 0.7) out.push(`word on face "${q.t}"`);
  }
  // hats and hands over the words: the figure is drawn in front of them (in the studio, beside a person)
  if (scene.now.side && !scene.now.words?.low && document.querySelector("[data-set=studio]")) for (const { av, act } of scene.roles()) {
    if (act > 2 || !av.root.visible) continue;
    const pos = av.mesh.geometry.attributes.position, hit = new Map(), w = ctx.vec(0, 0, 0);
    for (let i = 0; i < pos.count; i += 7) {
      av.mesh.getVertexPosition(i, w).applyMatrix4(av.mesh.matrixWorld);
      const [x, y] = px(w);
      for (const q of words) if (x > q.x + 6 && x < q.r - 6 && y > q.y + (q.b - q.y) * 0.2 && y < q.b - (q.b - q.y) * 0.12) hit.set(q.t, Math.max(hit.get(q.t) ?? 0, Math.min(x - q.x, q.r - x)));
    }
    for (const [t, d] of hit) if (d > innerWidth * 0.008) out.push(`word covered "${t}" by ${av.name}`);
  }
  // bodies as capsules, heads as balls, hands as small balls
  const seg = (p, a) => { const y = Math.min(a.y + 0.62, Math.max(a.y + 0.1, p.y)); return Math.hypot(p.x - a.x, p.y - y, p.z - a.z); };
  let gap = 9, who = "";
  const put = (g, a, b, w) => { if (g < gap) (gap = g), (who = `${a.n} / ${b.n} ${w}`); };
  men.forEach((a, i) => men.forEach((b, k) => {
    if (i === k) return;
    if (i < k) {
      put(a.head.distanceTo(b.head) - 0.44, a, b, "heads");
      if (Math.abs(a.y - b.y) < 0.6) put(Math.hypot(a.x - b.x, a.z - b.z) - 0.34, a, b, "bodies");
    }
    for (const h of a.hands) put(h.distanceTo(b.head) - 0.27, a, b, "hand on head"), put(seg(h, b) - 0.21, a, b, "hand in body");
  }));
  const c = stage.counters();
  const words2 = words.length;
  return { id, out, gap, who, tris: c.triangles, calls: c.calls, n: men.length, t: scene.time, words: words2, done: scene.done, face: Math.round(Math.min(...men.filter((m) => m.act < 3).map((m) => m.px))) };
};
async function one(browser, [name, make, want, n, size]) {
  const label = `${name}-${n} ${size.join("x")}`;
  let close = () => {};
  try {
    const o = await openCase(browser, { name, kind: "film", hold: true, size, settle: 350, dom: 300, ...make(n) });
    ({ close } = o);
    const { page } = o;
    page.on("pageerror", (e) => { bad++; console.log("FAIL", label, String(e.stack ?? e).slice(0, 400)); });
    const film = page.getByTestId("film");
    const story = await film.getAttribute("data-story"), len = await page.evaluate(() => window.live.scene.length);
    await page.addStyleTag({ content: "[data-live] [class*=tag]{transition:none!important}" });
    const err = new Map(), seen = {};
    let gap = 9, who = "", tris = 0, calls = 0;
    // at the end the film leaves by itself, so the last frame looked at is just before it
    for (let i = 0, t = 0; t < len - 0.05; t = ++i * STEP) {
      // drawing on the processor is the slow part: once every two seconds is enough to count triangles
      await page.evaluate(([dt, draw]) => { window.liveStep(dt, draw); return new Promise((r) => setTimeout(r)); }, [t ? STEP : 0, Math.round(t / STEP) % 10 === 0]);
      await page.evaluate(() => document.querySelectorAll("[data-testid=film] *").forEach((e) => e.getAnimations().forEach((a) => a.finish())));
      const r = await page.evaluate(look);
      for (const x of r.out) { const k = x.replace(/ \d+,\d+ r\d+$/, ""); err.set(`${r.id}: ${k}`, [...(err.get(`${r.id}: ${k}`) ?? []), r.t.toFixed(2)]); }
      if (r.gap < gap) (gap = r.gap), (who = `${r.id} ${r.t.toFixed(2)} ${r.who}`);
      tris = Math.max(tris, r.tris);
      calls = Math.max(calls, r.calls);
      seen[r.id] = Math.min(seen[r.id] ?? 9999, r.face);
    }
    const bads = [story !== want && !(n < 4 && story === "classic") && `story ${story}, not ${want}`, (len < 14 || len > 20) && "length", gap < -0.05 && `overlap ${(gap * 100).toFixed(0)} cm (${who})`, tris > 350_000 && "triangles", calls > 200 && "draw calls", ...[...err].map(([k, t]) => `${k} @${t.slice(0, 3)}${t.length > 3 ? `… ×${t.length}` : ""}`)].filter(Boolean);
    if (bads.length) bad++;
    console.log(`${bads.length ? "FAIL" : "ok  "} ${label} ${story} ${len.toFixed(1)} s, closest ${(gap * 100).toFixed(0)} cm, ${(tris / 1000).toFixed(0)}k tris, ${calls} calls, faces ${Object.entries(seen).map(([k, v]) => `${k} ${v > 9000 ? "-" : v}`).join(" ")}${bads.map((x) => `\n       ${x}`).join("")}`);
  } catch (e) {
    bad++;
    console.log("FAIL", label, String(e).slice(0, 300));
  } finally {
    await close();
  }
}
/** `frames` pictures: every shot once, the longer ones twice */
async function pictures(browser, [name, make], n = 45, size = [1600, 900]) {
  const o = await openCase(browser, { name, kind: "film", hold: true, size, settle: 350, dom: 300, ...make(n) });
  const plan = await o.page.evaluate((N) => {
    const S = window.live.scene.shots, k = window.live.ctx.k;
    let at = 0;
    const list = S.map((s) => ({ id: s.id, a: at, b: (at += s.len) }));
    const f = list.map((s) => s.a + (s.b - s.a) * 0.78);
    const more = [...list].sort((a, b) => b.b - b.a - (a.b - a.a)).slice(0, Math.max(0, N - f.length)).map((s) => s.a + (s.b - s.a) * 0.3);
    return [...f, ...more].sort((a, b) => a - b).slice(0, N).map((t) => t * k);
  }, frames);
  let t = 0;
  for (const [i, at] of plan.entries()) {
    await o.page.evaluate((dt) => window.liveStep(dt), at - t);
    t = at;
    // the words and the ground at this moment of the shot
    await o.page.evaluate(() => { const s = window.live.scene; document.querySelectorAll("[data-testid=film] *").forEach((e) => e.getAnimations().forEach((a) => { a.pause(); a.currentTime = s.t * 1000; })); });
    await o.page.screenshot({ path: join(shots, `${name}-${n}-${i}-${await o.page.getByTestId("film").getAttribute("data-shot")}.png`) });
  }
  await o.close();
}
const names = Object.entries(FILMS).filter(([k]) => !only || only.includes(k)).map(([k, [make, want]]) => [k, make, want]);
const jobs = shots ? names.map((x) => (b) => pictures(b, x, ns.length === 1 ? ns[0] : 45, size)) : names.flatMap((x) => ns.flatMap((n) => (size ? [size] : [[1600, 900], [1024, 768]]).map((s) => (b) => one(b, [...x, n, s]))));
await Promise.all(Array.from({ length: Math.max(3, cpus().length) }).map(async () => {
  const b = await launch(); // one each: they draw on the processor and would wait for one another
  for (let j; (j = jobs.shift()); ) await j(b);
  await b.close();
}));
process.exit(bad ? 1 : 0);
