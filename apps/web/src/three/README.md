# 3D runtime (host only, lazy chunk)
Plain three.js. Load it with a dynamic `import()`; check `hasWebGL2()` first and keep a 2D version for when it is missing or `onLost` fires. World example: `host/picker/world.ts`. Units, budgets and look: `docs/spec/art-kit.md`.

```ts
const stage = new Stage3D(el, { onLost, perf });
const avatars = await AvatarFactory.load();          // avatar.glb when present, bodies built in code otherwise
const map = await MapScene.load("yard");             // or "home"
stage.scene.add(map.group);

const kid = avatars.spawn("10372041", "Lan", { id: playerId });  // the id sets personality; add kid.root to the scene
kid.onGround = map.y;
kid.place(0, 2, Math.PI);                            // x, z, heading (0 = +Z, towards the camera)
kid.moveTo(route(map.data, kid, { x: 4, z: 1 }), 2.4, () => kid.play("Cheer"));
kid.setExpr("laugh", 1.5); kid.lookAt({ x, y, z }); kid.rest();

stage.director.cut(stage.director.fit(-8, 9, -4, 5, 3.4, 33, 26));
stage.each((dt) => { kid.update(dt); map.update(dt); });
stage.run(true);                                     // stops by itself in a hidden tab
```

| File | What |
|---|---|
| `stage.ts` | `Stage3D`: renderer, lights, sky, loop (`each`, `run`), `counters()` for `?perf`. `govern()` picks the quality level from the measured frame time: call it only at a cut or phase change |
| `camera.ts` | `Director`: `cut`, `move` (eased), `chase` (critically damped, may be called every frame), `follow`, `fit` (frame a box), `inset(left, bottom)` (keep the picture clear of a panel), `kick` |
| `avatars.ts` | `AvatarFactory.spawn(code, name, {id, kind, scale})`, `Avatar`: `place`, `moveTo(path, m/s, done)`, `drive` (position from a clock), `face3`, `play(clip, {fade, speed, hold, then})`, `rest`, `setExpr`, `lookAt`, `shade` (0 person … 1 silhouette), `dispose`. Clip names are in art-kit.md; gaits follow the real speed by themselves |
| `walk.ts` | `route`, `planLeg`, `sampleLeg`, `heightAt`, `clearance` from core: curved paths round obstacles with eased speed |
| `maps.ts` | `MapScene`: `load`, `data` (spots, obstacles), `y(x, z)`, `shake(spot, amount)`, `shots` |
| `tags.ts` | `Tags`: DOM name labels that push each other apart; `fixed` ones stay put |
| `fx.ts` | `ContactShadows` (one draw call), `Fx` dust/leaves/confetti, `Hen`, `Sack` |
| `events.ts` | `onWorld(fn)`: `step land count scatter peek listen rustle bush door fake hen catch startled sack reveal cheer…` with `pan` (−1…1), `far` (0…1), `power`. For sound |
| `wardrobe.ts` | `avatar.glb` by slot: body geometry, shared face geometries per expression, skin and hair colours |
| `standin.ts` `faces.ts` | bodies and faces when `avatar.glb` is missing |

Rules that keep it steady: fade every clip change, animate from `dt` only, change quality at cuts only, no transparent stacks.

Tools (`tools/3d/`, they start their own dev server): `hunt.mjs` frames of a round, `shot.mjs` single views, `seeker.mjs` speed/turn/foot drift, `flicker.mjs`, `build-maps.mjs` + `thumbs.mjs` (rebuild a map and its spot pictures together), `build-standin.mjs` (the builders need `PACKS=<folder with the KayKit clones>`).
