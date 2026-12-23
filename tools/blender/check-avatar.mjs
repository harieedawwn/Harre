// node tools/blender/check-avatar.mjs : the shipped 3D files against docs/spec/art-kit.md (npm i --prefix tools/blender once)
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { MeshoptDecoder } from 'meshoptimizer';
import { readFileSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const at = (p) => fileURLToPath(new URL('../../' + p, import.meta.url)), DIR = 'apps/web/public/3d/';
const fails = [], ok = (c, m) => { if (!c) fails.push(m); }, pad = (n) => String(n).padStart(2, '0'), range = (a, b) => Array.from({ length: b - a }, (_, i) => i + a);
const spec = readFileSync(at('docs/spec/art-kit.md'), 'utf8');
const names = (re) => { const m = spec.match(re); if (!m) throw new Error('art-kit.md no longer has the list ' + re); return m[1].trim().split(/\s+/); };
const CLIPS = [...names(/`(Idle Idle_Look [^`]+)`/), ...names(/`(Pose_Hero [^`]+)`/)], PROPS = names(/`(school_front [^`]+)`/);
const BONES = 'root hips spine chest upperarm.l lowerarm.l wrist.l hand.l handslot.l upperarm.r lowerarm.r wrist.r hand.r handslot.r head upperleg.l lowerleg.l foot.l toes.l upperleg.r lowerleg.r foot.r toes.r'.split(' ');
await MeshoptDecoder.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.decoder': MeshoptDecoder });
const [av, cl, yd] = await Promise.all(['avatar/avatar.glb', 'avatar/clips.glb', 'props/yard.glb'].map((f) => io.read(at(DIR + f)).then((d) => d.getRoot())));
const mb = (f) => statSync(at(DIR + f)).size / 1048576;
ok(mb('avatar/avatar.glb') <= 2.5, 'avatar.glb over 2.5 MB'); ok(mb('avatar/clips.glb') <= 1, 'clips.glb over 1 MB');
for (const [n, r] of [['avatar', av], ['clips', cl], ['yard', yd]]) ok(r.listExtensionsRequired().some((e) => e.extensionName === 'EXT_meshopt_compression'), n + ' is not meshopt-compressed');

// nodes
const node = new Map(av.listNodes().map((n) => [n.getName(), n])), faces = JSON.parse(readFileSync(at(DIR + 'avatar/faces.json'), 'utf8'));
const want = ['Rig', ...BONES, 'body_0', 'body_1', ...range(0, 20).flatMap((i) => [`hair_${pad(i)}`, `hair_${pad(i)}_top`]), ...range(0, 36).map((i) => `outfit_${pad(i)}`), ...range(1, 20).map((i) => `hat_${pad(i)}`), ...range(1, 10).map((i) => `face_${pad(i)}`), ...range(1, 12).map((i) => `back_${pad(i)}`)];
ok(Object.keys(faces.expressions).length === 16, 'faces.json needs 16 expressions');
for (const e of [...Object.values(faces.expressions), ...faces.blinks.map((b) => ({ eyes: b })), { eyes: faces.blink }]) want.push(`eyes_${e.eyes}`, `eyes_${e.eyes}_f`, ...(e.brows ? [`brows_${e.brows}`, `mouth_${e.mouth}`] : []), ...(e.extra ? [`extra_${e.extra}`] : []));
for (const n of new Set(want)) ok(node.has(n), 'missing node ' + n);
for (let i = 0; i < 20; i++) ok(node.get(`hair_${pad(i)}`)?.listChildren()[0]?.getName() === `hair_${pad(i)}_top`, `hair_${pad(i)}_top must be a child`);
for (let i = 1; i < 20; i++) ok(['top', 'all', 'none'].includes(node.get(`hat_${pad(i)}`)?.getExtras().hides), `hat_${pad(i)} has no extras.hides`);
ok(av.listSkins().length === 1, 'avatar needs exactly one skin'); const joints = av.listSkins()[0].listJoints(); ok(joints.length <= 24, `${joints.length} bones`); ok(joints.every((j) => BONES.includes(j.getName())), 'unknown bone in the skin');
for (const t of av.listTextures()) { const [w, h] = t.getSize(); ok(t.getMimeType() === 'image/webp' && Math.max(w, h) <= 1024, `texture ${t.getName()} ${w}x${h} ${t.getMimeType()}`); }

// meshes
const tris = {};
for (const m of av.listNodes().filter((n) => n.getMesh())) {
  const p = m.getMesh().listPrimitives()[0], W = p.getAttribute('WEIGHTS_0'), J = p.getAttribute('JOINTS_0'), P = p.getAttribute('POSITION'), el = [], jl = []; let loose = 0, wrong = 0;
  tris[m.getName()] = p.getIndices().getCount() / 3; ok(m.getSkin(), m.getName() + ' is not skinned'); ok(p.getAttribute('COLOR_0'), m.getName() + ' has no mask');
  for (let i = 0; i < W.getCount(); i++) { W.getElement(i, el); J.getElement(i, jl); const s = el[0] + el[1] + el[2] + el[3]; if (Math.abs(s - 1) > .02) loose++; if (jl.some((j) => j >= joints.length)) wrong++; P.getElement(i, el); if (!el.every(Number.isFinite)) wrong++; }
  ok(!loose, `${m.getName()}: ${loose} unweighted vertices`); ok(!wrong, `${m.getName()}: ${wrong} broken vertices`);
}
const max = (re) => Object.entries(tris).filter(([k]) => re.test(k)).reduce((a, b) => (b[1] > a[1] ? b : a), ['-', 0]), hide = (i) => node.get(`hat_${pad(i)}`).getExtras().hides;
let head = 0, headName = ''; const add = (n, t) => { if (t > head) { head = t; headName = n; } };
for (let h = 0; h < 20; h++) { const lo = tris[`hair_${pad(h)}`], all = lo + tris[`hair_${pad(h)}_top`]; add(`hair_${pad(h)}`, all); for (let i = 1; i < 20; i++) add(`hair_${pad(h)}+hat_${pad(i)}`, tris[`hat_${pad(i)}`] + { all: 0, top: lo, none: all }[hide(i)]); }
let face = 0, faceName = ''; for (const [n, e] of Object.entries(faces.expressions)) { const t = tris[`eyes_${e.eyes}_f`] + tris[`brows_${e.brows}`] + tris[`mouth_${e.mouth}`] + (e.extra ? tris[`extra_${e.extra}`] : 0); if (t > face) { face = t; faceName = n; } }
const list = [['body', tris.body_0], [faceName, face], [headName, head], max(/^outfit/), max(/^face_/), max(/^back_/)], worst = list.reduce((a, b) => a + b[1], 0);
ok(worst <= 5000, `worst dressed avatar has ${worst} triangles`);

// clips
const an = new Map(cl.listAnimations().map((a) => [a.getName(), a]));
for (const c of CLIPS) ok(an.has(c), 'missing clip ' + c);
for (const c of ['Walk', 'Run', 'Run_Fast']) ok(an.get(c)?.getExtras().speed > 0, c + ' has no extras.speed');
for (const [n, a] of an) for (const ch of a.listChannels()) { ok(BONES.includes(ch.getTargetNode().getName()), `${n} moves an unknown bone`); const o = ch.getSampler().getOutput(); if (ch.getTargetPath() === 'translation' && ch.getTargetNode().getName() === 'root') { const e = []; for (let i = 0; i < o.getCount(); i++) { o.getElement(i, e); if (Math.hypot(e[0], e[2]) > .02) { ok(false, `${n} is not in place`); break; } } } }
const rest = (r) => new Map(r.listNodes().map((n) => [n.getName(), [...n.getTranslation(), ...n.getRotation(), ...n.getScale()]])), ra = rest(av), rc = rest(cl);
for (const b of ['Rig', ...BONES]) ok(ra.get(b)?.every((v, i) => Math.abs(v - rc.get(b)[i]) < 1e-4), `rest pose of ${b} differs between avatar and clips`);

// yard
const yn = new Map(yd.listNodes().map((n) => [n.getName(), n])); for (const p of PROPS) ok(yn.has(p), 'missing prop ' + p);
const yt = yd.listMeshes().reduce((a, m) => a + m.listPrimitives()[0].getIndices().getCount() / 3, 0);

console.log(`avatar ${mb('avatar/avatar.glb').toFixed(2)} MB, clips ${mb('avatar/clips.glb').toFixed(2)} MB (${an.size}), yard ${mb('props/yard.glb').toFixed(2)} MB (${yt} triangles), ${joints.length} bones`);
console.log(`worst avatar ${worst}: ${list.map((l) => l.join(' ')).join(', ')}`);
console.log('speeds', [...an].filter(([, a]) => a.getExtras().speed).map(([n, a]) => `${n} ${a.getExtras().speed}`).join(', '));
for (const f of fails) console.log('FAIL', f);
console.log(fails.length ? `${fails.length} problems` : 'AVATAR OK'); process.exit(fails.length ? 1 : 0);
