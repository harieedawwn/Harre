#!/usr/bin/env node
/**
 * Framing of the final film, five times a second: every face the scene is about between the bars and inside the picture (once they have come in; not
 * in the set-up of the shoes), names inside the picture, never on a face or on each other, everybody in the class photo inside, people not inside
 * each other; tall and wide hats, long names, all natures, 3, 20 and 45 people, 16:9 and 4:3.
 * Whoever comes later is not there before, and comes in from outside the picture. Then what people wear: `sit` = everything there is to wear on the
 * crates of `runaway` and of second place (seat on the wood, nothing in it, cloth over the thighs, till they stand), `backs` = back to back with every hair, hat and
 * load, `side` = first and second next to each other (duo.py): nobody in any clothes leaves their own half in any act, `equal` = nothing in
 * that picture tells who has won before the lamp does, `rare` = words and people of the rare moments, and nothing left lying in their last picture.
 *   node tools/3d/cine/check.mjs [story | duo | sit | backs | side | equal | rare …]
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
  // nobody before their entrance, and no part of them in the picture as they appear
  for (const g of scene.reel.segs) for (const p of g.piece.parts) if (/^late/.test(p.act)) {
    const at = g.from + p.at - g.skip;
    for (let t = g.from + 0.05; t < at; t += 0.25) { window.liveAt(t); if (p.fig.av.root.visible) note(`there before the entrance (${p.act})`, t); }
    window.liveAt(at + 0.01);
    if (!p.fig.av.root.visible) note(`never comes (${p.act})`, at);
    for (const b of p.fig.av.mesh.skeleton.bones) if (b.name !== "root") { const [x, y] = px(b.getWorldPosition(ctx.vec(0, 0, 0))); if (x > -0.04 * W && x < 1.04 * W && y > 0 && y < H) note(`appears in the picture (${p.act}, ${b.name} at ${(x / W).toFixed(2)})`, at); }
  }
  for (let t = 0.2; t <= scene.secs; t += 0.2) {
    window.liveAt(t);
    const [seg, shot] = scene.shot.split(":"), g = scene.reel.segs.find((x) => t >= x.from && t < x.from + x.secs) ?? scene.reel.segs.at(-1), u = t - g.from + g.skip, people = g.piece.parts;
    if (shot === "feet" || shot === "dark") continue;
    // who has not arrived yet does not count; in the class photo everybody, close up only the winner
    const about = seg === "klass" ? (shot === "near" ? people.slice(0, 1) : u > 1.9 ? people : []) : people.filter((p) => u - p.at > ({ "third.proud": 1.15, "third.shy": 1.05, "late.a": 1.85, "late.b": 1.7, comeback: 1 }[p.act] ?? 0) && !(seg === "runaway" && shot === "joy" && p !== people[0]) && !(shot === "alone" && p !== people[0]));
    const balls = about.map((p) => ball(p.fig.av));
    for (const { c, r, n } of balls) {
      const m = Math.min((c[0] - r) / W, (W - c[0] - r) / W, (c[1] - r) / H - BAR, 1 - BAR - (c[1] + r) / H);
      least = Math.min(least, m);
      if (m < 0) note(`face outside ${seg}:${shot} (${n})`, t);
    }
    const all = people.filter((p) => p.fig.av.root.visible).map((p) => ({ ...ball(p.fig.av), a: p }));
    if (u > 2.7 || seg !== "klass") all.forEach((a, i) => all.slice(i + 1).forEach((b) => { const d = Math.hypot(a.h.x - b.h.x, (a.h.y - b.h.y), a.h.z - b.h.z); if (d < near) near = d; if (d < (seg === "runaway" ? 0.44 : 0.36)) note(`inside each other ${seg} (${a.n}, ${b.n})`, t); }));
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
// ---------- what people wear: every corner of the figure where the lens sees it
const tools = () => {
  const { ctx } = window.live, V = (x = 0, y = 0, z = 0) => ctx.vec(0, 0, 0).set(x, y, z);
  const inBox = (p, s, m) => Math.min(0.23 - Math.abs(p.x - s.x), 0.18 - Math.abs(p.z - s.z), s.y - p.y) > m && p.y > 0;
  /** the sums of `drape` (three/cine/look.ts) */
  const draped = (f, w, r, out, heading) => {
    const L = f.legs, s = f.seat, far = out.length(), sits = s.w - 1, cloth = far > 0.3, cape = far < 0.8, X = V(Math.cos(heading), 0, -Math.sin(heading)), ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
    const on = (i) => {
      const [a, b] = [L[i], L[i + 1]], c = b.clone().setY(b.y - 0.078), n = b.clone().sub(a).cross(X).normalize().lerp(c.clone().sub(b).cross(X).normalize(), ss(0.19, 0.12, r.y)).normalize();
      return (r.y > 0.155 ? a.clone().lerp(b, (0.275 - r.y) / 0.12) : b.clone().lerp(c, (0.155 - r.y) / 0.078)).addScaledVector(X, r.x - (i ? -0.0906 : 0.0906)).addScaledVector(n, r.z);
    };
    const each = (go) => { for (const i of [0, 1, 2, 4, 5, 6]) { const a = L[i], ab = L[i + 1].clone().sub(a); go((p) => p.clone().sub(a).addScaledVector(ab, -Math.min(1, Math.max(0, p.clone().sub(a).dot(ab) / ab.lengthSq())))); } };
    const raw = w.clone();
    if (cloth && sits > 0 && !cape) {
      const k = sits * ss(0.34, 0.26, r.y);
      w.lerp(on(4).lerp(on(0), ss(-0.07, 0.07, r.x)), k);
      each((from) => { const d = from(w), n = Math.max(0.001, d.length()); w.addScaledVector(d, (Math.max(0, 0.062 + (far > 1.2 ? 0.005 : 0) - n) * sits) / n); });
    }
    if (cloth && sits < 1) {
      const v = w.clone(), o = V(out.x * Math.cos(heading) + out.z * Math.sin(heading), 0, out.z * Math.cos(heading) - out.x * Math.sin(heading)).normalize();
      each((from) => { const d = from(v), along = d.dot(o), side = d.addScaledVector(o, -along).length(), need = Math.sqrt(Math.max(0, 0.094 ** 2 - side * side)); if (along < need) v.addScaledVector(o, ((need - along) * 0.94 + (far > 1.2 ? 0.005 : 0)) * (1 - ss(0.0752, 0.094, side))); });
      w.copy(v.lerp(w, Math.max(0, sits)));
    }
    if (s.w > 0) {
      const x = w.x - s.x, y = w.y - s.y, z = w.z - s.z;
      if (Math.abs(x) < 0.232 && Math.abs(z) < 0.184 && y < 0.002) { if (!(cloth && cape) && r.y < 0.155) w.z = s.z + 0.184; else if (cape && cloth && z + 0.184 < -y) w.z = s.z - 0.184; else w.y = s.y + 0.002; }
    }
    return { w, raw };
  };
  /** corners of the figure now: bone they hang on, cloth or not, place in the room without and with `drape` */
  const corners = (f, heading, sew) => {
    const m = f.av.mesh, g = m.geometry, B = m.skeleton.bones, si = g.getAttribute("skinIndex"), sw = g.getAttribute("skinWeight"), P = g.getAttribute("position"), O = g.getAttribute("out3"), out = [];
    for (let i = 0; i < P.count; i++) {
      let top = 0;
      for (let j = 1; j < 4; j++) if (sw.getComponent(i, j) > sw.getComponent(i, top)) top = j;
      const w = m.getVertexPosition(i, V()).applyMatrix4(m.matrixWorld), q = O ? V(O.getX(i), 0, O.getZ(i)) : V(), c = { bone: B[si.getComponent(i, top)].name, cloth: q.length() > 0.3, cape: q.length() < 0.8, w, raw: w };
      if (sew) c.r = V(P.getX(i), P.getY(i), P.getZ(i)).multiplyScalar(0.53), Object.assign(c, draped(f, w, V(P.getX(i), P.getY(i), P.getZ(i)).multiplyScalar(0.53), q, heading));
      out.push(c);
    }
    return out;
  };
  const figure = (code, as) => { const F = window.F, av = ctx.f.spawn(code, code), f = new F(av, { as }); window.live.stage.scene.add(av.root); return f; };
  Object.assign(window, { corners, inBox, V, figure, gone: (f) => { const { av } = f; av.root.removeFromParent(); f.dispose(); av.dispose(); } });
};
const sit = (codes) => {
  const p = window.live.scene.reel.segs.flatMap((g) => g.piece.parts).find((x) => /^(wait|second)/.test(x.act)), out = {}, note = (k, t) => (out[k] ??= []).push(t);
  window.F = p.fig.constructor;
  let low = 9, high = -9;
  for (const act of Object.keys(p.take.acts).filter((k) => /^(wait|second)/.test(k))) for (const code of codes) {
    const f = figure(code, "confident"), m = p.take.acts[act].marks, times = [];
    for (let t = 0.2; t < m.off - 0.2; t += act === "wait" ? 1.1 : 0.45) times.push(t);
    for (let t = m.off - 0.2; t < m.hit + 0.3; t += 0.06) times.push(t);
    f.perform(p.take, act); f.place(p.x, p.z, 0); f.sit(0.296, -0.14);
    const idx = f.av.mesh.geometry.index.array;
    for (const t of times) {
      f.seek(t);
      const c = corners(f, 0, true), s = f.seat, over = (q) => Math.abs(q.x - s.x) < 0.22 && Math.abs(q.z - s.z) < 0.17;
      if (t < m.off - 0.2) {
        const y = Math.min(...c.filter((v) => /hips|upperleg/.test(v.bone) && over(v.w)).map((v) => v.w.y)) - s.y;
        low = Math.min(low, y); high = Math.max(high, y);
        if (y < -0.001 || y > 0.015) note(`seat ${(y * 100).toFixed(1)} cm over the wood (${code})`, t);
      }
      for (const v of c) if (/foot|toes|lowerleg/.test(v.bone) && !v.cloth && inBox(v.raw, s, 0.006)) note(`${v.bone} in the crate (${code})`, t);
      // cloth between its corners too
      for (let i = 0; i < idx.length; i += 3) {
        const T = [c[idx[i]], c[idx[i + 1]], c[idx[i + 2]]];
        if (!T[0].cloth && !T[1].cloth && !T[2].cloth) continue;
        const q = V().add(T[0].w).add(T[1].w).add(T[2].w).multiplyScalar(1 / 3);
        // what lies between the thighs and the wood nobody sees
        if (T.every((v) => v.r.z > -0.02) && inBox(q, s, 0.015)) note(`cloth in the crate (${code})`, t);
        if (s.w < 1.99 || !T.every((v) => v.cloth && !v.cape && v.r.z > -0.05)) continue;
        for (const k of [0, 1, 4, 5]) { const a = f.legs[k], ab = f.legs[k + 1].clone().sub(a), d = q.clone().sub(a).addScaledVector(ab, -Math.min(1, Math.max(0, q.clone().sub(a).dot(ab) / ab.lengthSq()))).length(); if (d < 0.035) note(`cloth in the leg (${code})`, t); }
      }
    }
    gone(f);
  }
  return { out, say: `seat ${(low * 100).toFixed(1)} … ${(high * 100).toFixed(1)} cm over the wood` };
};
const backs = (pairs) => {
  const { scene, ctx, stage } = window.live, out = {}, note = (k, t) => (out[k] ??= []).push(t);
  window.F = scene.ones[0].fig.constructor;
  let far = 0;
  for (const who of pairs) {
    const S = new scene.constructor(ctx);
    S.take = scene.take;
    S.set({ id: "close", who: who.map((code, i) => ({ id: `${i}`, code, name: code })) });
    far = Math.max(far, S.ones[1].x * 2);
    for (let t = 0; t <= 3; t += 0.25) {
      // looked at from the side in cells of 2 cm: nobody reaches past the other
      const [a, b] = S.ones.map((o, i) => {
        o.fig.seek(t - o.at);
        const cells = new Map();
        for (const v of corners(o.fig, o.h, false)) if (/^(head|chest|spine|hips)$/.test(v.bone)) { const k = `${Math.round(v.w.y / 0.02)}:${Math.round(v.w.z / 0.02)}`, x = i ? -v.w.x : v.w.x; cells.set(k, Math.max(cells.get(k) ?? -9, x)); }
        return cells;
      });
      for (const [k, x] of a) if (b.has(k) && x + b.get(k) > 0.001) note(`into each other (${who})`, t);
    }
    for (const o of S.ones) o.fig.av.root.removeFromParent();
    ctx.stage.scene.remove(S.discs.mesh);
    S.dispose();
  }
  return { out, say: `at most ${(far * 100).toFixed(0)} cm apart` };
};
/** how far everybody in any clothes reaches towards the other, against the room they get (`span`), every 0.3 s of an act of duo.glb */
const reach = ({ codes, act }) => {
  const p = window.live.scene.reel.segs[0].piece.parts[0], out = {}, note = (k, t) => (out[k] ??= []).push(t);
  let least = 9, most = 0;
  window.F = p.fig.constructor;
  for (const code of codes) {
    const f = figure(code, "confident"), span = f.span(0.42);
    most = Math.max(most, span);
    f.perform(p.take, act); f.place(0, 0, 0);
    for (let i = 0; i * 0.3 <= p.take.acts[act].secs; i++) {
      if (i < 12 && i % 2) continue; // plain steps
      f.seek(i * 0.3);
      let x = 0;
      for (const v of corners(f, 0, false)) x = Math.max(x, v.w.x);
      least = Math.min(least, span - x);
      if (x > span) note(`${((x - span) * 100).toFixed(1)} cm into the other half (${code})`, i * 0.3);
    }
    gone(f);
  }
  return { out, say: `at least ${(least * 100).toFixed(1)} cm to the other half, which begins at most ${(most * 100).toFixed(0)} cm away` };
};
/** heads of the two in the picture: size, and how bright (both dressed alike) */
const heads = ([t, together]) => {
  const { scene, stage, ctx } = window.live, cam = stage.camera, v = ctx.vec(0, 0, 0), g = document.createElement("canvas").getContext("2d"), parts = scene.reel.segs[0].piece.parts, at = parts.map((p) => p.at);
  // light is measured in the same pose: a head bowed a moment earlier shows more of its hair
  if (together) parts.forEach((p) => (p.at = 0));
  window.liveAt(t);
  const el = stage.renderer.domElement, W = (g.canvas.width = el.width), H = (g.canvas.height = el.height);
  g.drawImage(el, 0, 0);
  const px = (p) => { v.copy(p).project(cam); return [(v.x / 2 + 0.5) * W, (0.5 - v.y / 2) * H]; };
  parts.forEach((p, i) => (p.at = at[i]));
  return parts.slice().sort((a, b) => a.x - b.x).map(({ fig: { av } }) => {
    const h = av.bone("head").getWorldPosition(ctx.vec(0, 0, 0)).add(ctx.vec(0, 0.2, 0)), c = px(h), r = Math.abs(px(h.clone().add(ctx.vec(0, 0.2, 0)))[1] - c[1]), d = g.getImageData(c[0] - r * 0.7, c[1] - r * 0.7, r * 1.4, r * 1.4).data;
    let sum = 0;
    for (let i = 0; i < d.length; i += 4) sum += d[i] * 0.3 + d[i + 1] * 0.6 + d[i + 2] * 0.1;
    return [r, sum / (d.length / 4)];
  });
};
/** the same two in the same places, once the left one wins and once the right one: the same picture until the lamp (edges of hair come out a shade different, whoever is drawn first); and dressed alike both are as large and as bright */
async function equal(b, as, as2, p) {
  const o = [], size = [640, 360], out = [];
  for (const win of ["left", "right"]) o.push(await openCine(b, { scene: `film.duo&as2=${as2}&win=${win}`, as, p, n: 2, size }));
  const light = await o[0].page.evaluate(() => window.live.scene.reel.segs[0].piece.edit.marks.light), shot = async (x, t) => { await x.page.evaluate((s) => window.liveAt(s), t); return x.page.screenshot(); };
  const apart = async (t) => o[0].page.evaluate(async (two) => {
    const [a, z] = await Promise.all(two.map(async (x) => { const i = await createImageBitmap(await (await fetch(`data:image/png;base64,${x}`)).blob()), g = new OffscreenCanvas(i.width, i.height).getContext("2d"); g.drawImage(i, 0, 0); return g.getImageData(0, 0, i.width, i.height).data; }));
    return a.reduce((n, x, i) => Math.max(n, Math.abs(x - z[i])), 0);
  }, [(await shot(o[0], t)).toString("base64"), (await shot(o[1], t)).toString("base64")]);
  let most = 0;
  for (const t of [0.5, 1.3, 2.1, 2.9, 3.5, 3.7, 4.3, 4.9, 5.5, light - 0.1, light - 0.04]) { const d = await apart(t); most = Math.max(most, d); if (d > 16) out.push([`the picture tells who wins (${d} of 255)`, [t]]); }
  if ((await apart(light + 0.5)) < 30) out.push(["the lamp decides nothing", [light + 0.5]]);
  for (const x of o) await x.close();
  const same = await openCine(b, { scene: `film.duo&as2=${as}`, as, p: 0, code: "11b06000", n: 2, size });
  let big = 0, bright = 0;
  for (const t of [1.5, 2.5, 3.5, 4.3, 5.1, light - 0.05]) {
    const [[r1], [r2]] = await same.page.evaluate(heads, [t, false]), [[, l1], [, l2]] = await same.page.evaluate(heads, [t, true]), d = Math.abs(r1 / r2 - 1), e = Math.abs(l1 / l2 - 1);
    big = Math.max(big, d), bright = Math.max(bright, e);
    // on the way one is a third of a second ahead of the other
    if (d > (t < 4 ? 0.04 : 0.01)) out.push([`one is ${(d * 100).toFixed(1)} % larger`, [t]]);
    if (e > 0.08) out.push([`one is ${(e * 100).toFixed(1)} % brighter (${l1.toFixed(0)}, ${l2.toFixed(0)})`, [t]]);
  }
  const [[, a], [, z]] = await same.page.evaluate(heads, [light + 0.9, true]);
  if (a < z * 1.5) out.push([`the winner is hardly brighter (${a.toFixed(0)}, ${z.toFixed(0)})`, [light + 0.9]]);
  await same.close();
  say(out, `equal ${as}, ${as2}: pictures within ${most} of 255, size within ${(big * 100).toFixed(1)} %, light within ${(bright * 100).toFixed(1)} %, then ${(a / z).toFixed(1)} times as bright`);
}
const rare = () => {
  const { scene, stage, ctx } = window.live, out = {}, note = (k, t) => (out[k] ??= []).push(t), W = innerWidth, H = innerHeight, r = stage.renderer.domElement.getBoundingClientRect(), v = V();
  for (let i = 0; i < 12; i++) {
    window.liveStep(0.25);
    const t = (i + 1) / 4;
    if (t < 1.25) continue; // words are still on their way, people too
    const pts = scene.ones.flatMap((o) => corners(o.fig, o.h, false)).map(({ w }) => { v.copy(w).project(stage.camera); return [r.left + (v.x / 2 + 0.5) * r.width, r.top + (0.5 - v.y / 2) * r.height]; });
    for (const e of document.querySelectorAll("[data-testid=rare] h1, [data-testid=rare] [data-big] span")) {
      const range = document.createRange(); range.selectNodeContents(e);
      const b = range.getBoundingClientRect(), pad = b.height * 0.16, on = pts.filter(([x, y]) => x > b.left && x < b.right && y > b.top + pad && y < b.bottom - pad), wide = on.length ? (Math.max(...on.map((p) => p[0])) - Math.min(...on.map((p) => p[0]))) / b.width : 0;
      if (b.left < 0 || b.right > W || b.top < 0 || b.bottom > H) note(`word outside (${e.textContent})`, t);
      if (wide > (e.tagName === "H1" ? 0.01 : 0.25)) note(`${(wide * 100).toFixed(0)} % of "${e.textContent}" behind somebody`, t);
    }
  }
  if (ctx.fx.puffs.bits.length) note("dust left in the last picture", 3);
  return { out, say: "" };
};
const D = "0123456789abcdefghijklmnopqrstuvwxyz", only1 = (k) => !only.length || only.includes(k);
const looks = [...Array(20)].map((_, i) => `01${D[i]}00000`), hats = [...Array(19)].map((_, i) => `01b00${D[i + 1]}00`), loads = [...Array(11)].map((_, i) => `0100000${D[i + 1]}`), ALL = [...looks, ...hats, ...loads];
const wear = [
  // every outfit, and everything carried on the back, on the crate
  ...(only1("sit") ? ["film.runaway", "film.classic"].flatMap((scene) => [0, 1, 2, 3].map((k) => ({ scene, n: 3, fn: sit, arg: [...[...Array(36)].map((_, i) => `0100${D[i]}000`), ...loads].filter((_, i) => i % 4 === k), what: `sit ${scene} ${k + 1}/4` }))) : []),
  ...(only1("side") ? ["win", "other"].flatMap((w) => ["proud", "shy", "bouncy"].map((m) => ({ scene: "film.duo", n: 2, fn: reach, arg: { act: `${w}.${m}`, codes: [...ALL, ...[...Array(36)].map((_, i) => `0100${D[i]}000`)] }, what: `side ${w}.${m}` }))) : []),
  ...(only1("equal") ? [["confident", "shy"], ["silly", "sweet"], ["cool", "silly"]].map(([as, as2], i) => ({ run: (b) => equal(b, as, as2, i * 2) })) : []),
  // everybody against a ponytail, and against somebody else
  ...(only1("backs") ? [0, 1, 2, 3].map((k) => ({ scene: "rare.close", n: 2, fn: backs, arg: ALL.flatMap((c, i) => [[c, "11b06000"], [c, ALL[(i * 7 + 3) % ALL.length]]]).filter((_, i) => i % 4 === k), what: `backs ${k + 1}/4` })) : []),
  ...(only1("rare") ? ["solo", "streak", "jump", "lastUp", "close"].flatMap((x, i) => [[960, 540], [800, 600]].flatMap((size, j) => [(i + j) % 9, 3, 5].map((p) => ({ scene: `rare.${x}`, size, n: 12, p, fn: rare, what: `rare ${x} person ${p}` })))) : []),
];
const sizes = [[960, 540], [800, 600]], jobs = FILMS.filter((f) => !only.length || only.includes(f)).flatMap((f, k) => sizes.flatMap((size, j) => [3, 20, 45].map((n, i) => ({ scene: `film.${f}`, size, n, p: (k * 2 + i * 3 + j * 4) % 9, as: NATURES[(k + i + j) % 5] }))));
// every two natures beside each other, either of them the winner
if (only1("duo")) NATURES.forEach((as, i) => NATURES.forEach((as2, k) => jobs.push({ scene: `film.duo&as2=${as2}&win=${(i + k) % 2 ? "right" : "left"}`, size: sizes[(i * 2 + k) % 2], n: 2, p: (i * 5 + k) % 9, as })));
const say = (k, head) => { if (k.length) bad++; console.log(`${k.length ? "FAIL" : "ok  "} ${head}${k.slice(0, 12).map(([n, t]) => `\n       ${n} @${t[0].toFixed(1)}…${t.at(-1).toFixed(1)} (${t.length})`).join("")}${k.length > 12 ? `\n       and ${k.length - 12} more` : ""}`); };
jobs.push(...wear);
await Promise.all(Array.from({ length: Math.min(4, cpus().length) }, async () => {
  const b = await browse();
  for (let j; (j = jobs.shift()); ) {
    if (j.run) { await j.run(b); continue; }
    const o = await openCine(b, { ...j, weak: true, four: !!j.size && j.size[0] / j.size[1] < 1.4 });
    await o.page.evaluate(() => { document.querySelector("[data-live]")?.style.setProperty("opacity", 1); window.live.stage.render = () => {}; });
    if (j.fn) {
      await o.page.evaluate(tools);
      const { out, say: more } = await o.page.evaluate(j.fn, j.arg);
      say(Object.entries(out), `${j.what} ${(j.size ?? []).join("x")} ${more}`);
      await o.close();
      continue;
    }
    const { out, least, near, secs } = await o.page.evaluate(look, BAR), k = Object.entries(out);
    if (k.length || secs < 3 || secs > 24.5) bad++;
    console.log(`${k.length ? "FAIL" : "ok  "} ${j.scene} ${j.size.join("x")} ${j.n} people, person ${j.p} ${j.as}, ${secs.toFixed(1)} s: face at least ${(least * 100).toFixed(1)} % inside, closest heads ${(near * 100).toFixed(0)} cm${k.map(([n, t]) => `\n       ${n} @${t[0].toFixed(1)}…${t.at(-1).toFixed(1)} (${t.length})`).join("")}`);
    await o.close();
  }
  await b.close();
}));
process.exit(bad ? 1 : 0);
