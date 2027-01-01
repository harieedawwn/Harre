# 3D runtime (host only, lazy chunk)
Plain three.js. Load it with a dynamic `import()`; check `hasWebGL2()` first and keep a 2D version for when it is missing or `onLost` fires. Examples: `host/picker/world.ts` (a whole mode), `host/live/` (the scenes on quiz screens, below). Units, budgets and look: `docs/spec/art-kit.md`.

```ts
const stage = new Stage3D(el, { onLost, perf });
const avatars = await AvatarFactory.load();          // one per page, shared by all scenes; release() when a scene closes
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
| `stage.ts` | `Stage3D`: renderer, lights, sky, loop (`each`, `run`), `counters()` for `?perf` and tests; `clear: true` = transparent, no sky or shadows, over the quiz's own ground; `mood(0 … 1)` takes the day away and leaves lit edges; `Stage3D.rate` slows every clock down. `govern()` picks the quality level from the measured frame time: call it only at a cut or phase change |
| `camera.ts` | `Director`: `cut`, `move` (eased), `chase` (critically damped, may be called every frame), `follow`, `fit` (frame a box), `inset(left, bottom)` (keep the picture clear of a panel), `window(rect)` (frame inside a rectangle of the page while the canvas covers the screen), `kick` |
| `avatars.ts` | `AvatarFactory.spawn(code, name, {id, kind, scale})`, `Avatar`: `place`, `moveTo(path, m/s, done)`, `drive` (position from a clock), `face3`, `play(clip, {fade, speed, hold, then})`, `rest`, `setExpr`, `lookAt`, `melt` (out of a performance into the clips), `dispose`. Clip names are in art-kit.md; gaits follow the real speed by themselves |
| `walk.ts` | `route`, `planLeg`, `sampleLeg`, `heightAt`, `clearance` from core: curved paths round obstacles with eased speed |
| `maps.ts` | `MapScene`: `load`, `data` (spots, obstacles), `y(x, z)`, `shake(spot, amount)`, `shots` |
| `tags.ts` | `Tags`: DOM name labels that push each other apart; `fixed` ones stay put; `get`, `hide` |
| `habits.ts` | who does what while waiting: `HABITS`, `MOOD`, `pride(av)` (a pose per person), `Loiter` |
| `fx.ts` | `ContactShadows` (one draw call), `Fx` dust/leaves/confetti, `Hen` |
| `events.ts` | `onWorld(fn)`: `step land count scatter peek listen rustle bush door fake hen catch startled reveal cheer…` with `pan` (−1…1), `far` (0…1), `power`. For sound |
| `Avatar.every`, `.beat` | pose only every n-th frame; a common clock for people who dance together |
| `press.ts` | hair under a hat (`hats.json`); no three.js, the tools run the same code |
| `cine/` | scenes made in Blender: `take.ts` (files and clock), `figure.ts` (somebody who plays acts, in a dark set or on a toy stage), `player.ts` (plays an edit: figures, camera, lamps; the `Theatre`), `look.ts` (materials, beam, haze, dust, paper), `refine.ts` (rounder mesh, cloth that gives way). How to make one: art-kit.md, Cutscenes |
| `night.ts` | hide-and-seek in the dark: `Eyes` (all alike, one draw call), `Torch` |
| `wardrobe.ts` | `avatar.glb` by slot: body geometry, shared face geometries per expression, skin and hair colours; `EXPRESSIONS` |

Rules that keep it steady: fade every clip change, animate from `dt` only, change quality at cuts only, no transparent stacks.

Tools (`tools/3d/`, they start their own dev server): `hunt.mjs` frames of a round, `shot.mjs` single views, `seeker.mjs` speed/turn/foot drift, `flicker.mjs`, `scenes.mjs` (quiz scenes with mock rooms: in frame, overlap, names, budgets, `--shots`), `fix-avatar.mjs` (hair, hats, caught face; runs from the original) + `hair-check.mjs` + `hats.mjs`, `wear.mjs` (small files of the phone's wardrobe, `AvatarFactory.light` and `need`), `covers.mjs` (pictures of the modes, staged in `dev/covers.ts`), `sprites.mjs` + `sprites-check.mjs` (the phone's layered pictures from the same GLB), `build-maps.mjs` + `thumbs.mjs` (rebuild a map and its spot pictures together), `build-moves.mjs` (the builders need `PACKS=<folder with the KayKit clones>`).

## Scenes on quiz screens (`host/live/`)
`<Live kind state area flat onReady>` mounts one scene of `scenes.ts` over the stage: `hall` (lobby), `tug`, `race`, `moment` (rare moments), `cine` (the final film). `area` is the element the picture is framed in; `use3D()` tells the screen whether to leave room for it or draw the flat version (motion off, no graphics card, context lost; the race also in portrait). A scene implements `Scene<State>`: `set(state)`, `layout()` on resize, `update(dt)`, `people()`, `dispose()`. New scene = one file + one line in `SCENES`, `OWN` (sounds it plays itself on contact, `own.ts`) and a case in `tools/3d/scenes-cases.mjs`. `?gl` in the URL forces 3D on software drawing and exposes `window.live` for the tools.

### The end of a game (`host/live/film/`, `host/film/`)
`host/film/story.ts` picks the story from the boards seen. `film/pick.ts` picks the scenes (what happened, who they are, what the room saw last), `film/reel.ts` turns them into a row of edits (three/cine) with names and the moments that become prints, `film/klass.ts` is the class photo, `cine.ts` plays the row, `film/snap.ts` draws the prints before the film begins, so that they are there whenever it is skipped. `Cine.tsx` shows the names on the clock of the scenes, `Table.tsx` the prints, the tab and the ranking, `lay.ts` where they lie. A new story: an edit in `tools/3d/cine/stories.py`, a case in `storyOf`, `pick` and `reelOf`, a row in the table of art-kit.md, a line in `cast.ts` for `/cine.html`.
