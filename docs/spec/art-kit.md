# 3D art kit (contract between the Blender phase, the 3D runtime and every screen that shows an avatar)

## Direction: collectible vinyl toys in a bright toy town
The concept images made earlier were rejected by the user ("hơi xấu, đừng bắt chước"): too generic, realistic little-kid renders. Don't imitate them. What we make instead:
- **Figures you'd want on a shelf.** Smooth, slightly squashed big head (38–42% of the height with hair), tiny sturdy body, mitten hands, big shoes. Few, bold, confident shapes. Every silhouette is recognisable by its outline alone.
- **Sculpted face, nothing drawn on** (style picked by the user on 2026-12-23, reference `assets/3d/look/face-16.webp`; the flat vector face was rejected as "looks made by code"). Small glossy bead eyes set fairly close together (wide-set eyes looked dazed to the user) with one highlight, chunky brows in the hair colour, a soft button nose, a small real mouth with depth, tongue and teeth. Eyelids come down only for moods. **No blush, no flat 2D face art.** Eyes, brows and mouth are small meshes swapped at runtime.
- **Hair as sculpture:** 3–7 thick clumps with a clear flow, a clean parting, a bevel that catches light. Never a helmet, never thin strands or cards.
- **Clothes exaggerated like doll clothes:** thick hems, chunky collars, oversized pockets, buttons and soles; prints are flat graphic shapes.
- **Shading:** soft vinyl under studio light: smooth shading (roughness about .5, low specular), a warm key, a warm fill and a cool back light, bright ambient, coloured (not grey) soft shadows. The sculpted face needs smooth light: no hard toon steps, no outlines, no noise.
KayKit gives the skeleton and the professional clips (docs/ref/kaykit-base.jpg shows its construction). Its bodies, faces and costumes are not our style. If a rule here stands in the way of something clearly more beautiful, do the beautiful thing and update this file; only names, units and budgets are fixed.
Projectors wash out dark pictures: scenes stay bright and high-contrast. Suspense comes from camera, staging and timing.

## Sources (CC0, pinned; clone into a temp folder, commit only what ships, credit in assets/CREDITS.md)
| What | Repo (github.com/…) | Commit |
|---|---|---|
| Rig and 76 clips (Idle, Walking_A–C, Running_A/B, Running_Strafe_L/R, Jump_*, Dodge_*, Cheer, Hit_A/B, Interact, PickUp, Throw, Sit_Floor_*, Sit_Chair_*, Lie_*) | KayKit-Game-Assets/KayKit-Character-Pack-Adventures-1.0 | 672074b |
| Houses, roads, cars, bush, hydrant, bench, street lights, bins | KayKit-Game-Assets/KayKit-City-Builder-Bits-1.0 | 6397691 |
| Shelves, tables, couch, beds, cabinets, rugs, lamps, books | KayKit-Game-Assets/KayKit-Furniture-Bits-1.0 | 96d5930 |
| Kitchen, crates, food, walls, floors | KayKit-Game-Assets/KayKit-Restaurant-Bits-1.0 | 153c8a7 |
| Fences, gates, benches, trees, lanterns (skip graves, bones, coffins) | KayKit-Game-Assets/KayKit-Halloween-Bits-1.0 | 6dc69bf |
| Trees, grass (check each file's licence) | KenneyNL/Starter-Kit-City-Builder, KenneyNL/Starter-Kit-3D-Platformer | HEAD |
| Extra CC0 locomotion and gestures (needs retargeting) | J-Ponzo/gltf-universal-animation-library | e24c23c |
Movement references: three.js example `webgl_animation_skinning_blending`; pmndrs/ecctrl (MIT) for acceleration and turning. Raw pack pieces get recoloured and restyled until the whole map reads as one set.

## Units
Metres, Y up, characters face +Z in the GLB, origin at the feet, 1 avatar ≈ 1.15 m tall.

## Avatar code
`packages/core/src/avatar.ts`: 8 base-36 characters `body skin hair hairColor outfit hat face back`, e.g. `10372041`.
| Slot | Values |
|---|---|
| body | 2: boy, girl (lashes; same proportions, so everything fits both) |
| skin | 5 natural tones |
| hair | 20: side part, two-block, curly, undercut, messy short, buzz cut, mohawk-lite, long fringe, bowl cut, short perm; bob, ponytail, twin tails, long straight, bun, two buns, braid, wavy long, short pixie, half-up with ribbon |
| hairColor | 8: black, dark brown, chestnut, honey, ash grey, wine red, navy, pastel pink |
| outfit | 36, see below |
| hat | 20, 0 = none |
| face | 10, 0 = none: round glasses, square glasses, sunglasses, heart glasses, medical mask, sports goggles, smiling Mid-Autumn paper mask, plaster on the cheek, moustache |
| back | 12, 0 = none: school backpack, mini backpack, tote, star lantern, kite, woven basket (gùi), guitar, cape, swim ring, milk-tea cup, small wings |
Outfits (index order; keep the spirit, improve the idea):
- 0–5 school and street: white shirt with navy trousers; white shirt with skirt and red scarf; PE tracksuit; hoodie; varsity jacket; dungarees with striped tee.
- 6–17 Vietnamese: white áo dài; red brocade Tết áo dài with khăn đóng; modern short áo dài; áo bà ba with khăn rằn; áo tứ thân; floral "đồ bộ"; vest with shorts and honeycomb sandals (the neighbourhood uncle); hooded sun jacket (the scooter ninja); plastic rain poncho; ride-hailing green jacket (invented brand mark); red football-fan tee with yellow star; highland brocade outfit.
- 18–24 the world: hanbok, yukata, Tang jacket, kurta, cowboy, kilt, Hawaiian shirt.
- 25–30 roles: chef, doctor, astronaut, football kit, detective coat, rock band jacket.
- 31–35 silly: bánh mì costume, milk-tea cup costume, dinosaur onesie, panda onesie, king's robe.
Hats: nón lá, khăn đóng, motorbike half-helmet, bucket hat (tai bèo), khăn rằn headwrap, cap, backwards cap, beanie, beret, straw hat, headphones, big bow, cowboy hat, chef hat, party cone, lion-dance head, frog hood, crown, flower garland.
National and traditional clothes are drawn with affection and accuracy in cut and colour, never as a joke. No real brands or logos.
The server picks a random valid code on join: 70% everyday and Vietnamese sets that match, 30% wild. Unknown characters clamp to 0. Codes are cosmetic and public.

## Expressions and personality
`dizzy` = spiral eyes and a crooked mouth: whoever was caught, until the next round (`tools/3d/dizzy.mjs`). Expressions (part swaps, see `faces.json`): `neutral smile laugh proud smug wink surprised worried sad cry_happy determined sleepy shy angry_cute kiss dizzy` + blink (swap the eyes to `closed` for about 0.12 s). A clip can carry expression cues; the runtime can override.
Personality, derived from the player id: `confident shy silly cool sweet dramatic sleepy`. It picks idle habits, poses, expression mix, pace and reaction to the same event, so neighbours never do the same thing.

## Files (names are the contract; `.glb`, meshopt-compressed, WebP textures ≤ 1024²)
`apps/web/public/3d/avatar/`
- `avatar.glb` ≤ 2.5 MB: one skeleton `Rig` with deform bones only (KayKit names and rest pose kept, so its clips play without retargeting) and skinned meshes `body_0 body_1 hair_00… outfit_00… hat_01… face_01… back_01…`. Shared material and atlas. Vertex colour R marks skin and G marks hair for tinting. `scalp` is a hair-coloured shell down to the hairline that everybody wears with their `hair_XX` (the skin under it is removed); COLOR_0.b × 4 = which tail or bun a hair vertex belongs to. The material draws both sides. Positions are quantised and the scale sits in the inverse bind matrices, so place things with the bones, not with raw vertex positions. Skin covered by clothes is removed (a mask per outfit), so nothing pokes through.
- **Hats and hair.** The Blender original is `assets/3d/src/avatar-p11.glb`; `tools/3d/fix-avatar.mjs` makes `avatar.glb`, `clips.glb` and `hats.json` from it. Hair is never cut: `three/press.ts` presses it in below the surface `hats.json` gives per hat and direction, moves tails and buns out below the brim, and drops the triangles nobody can see. Bands, bows, crowns and cones dent the full hairstyle where they sit. `tools/3d/hair-check.mjs` looks at all 800 pairs and must say 0; `hats.mjs` is the picture for the eye. After a change: `fix-avatar`, `hair-check`, `wear`, `sprites`, `sprites-check`, `cut`, `covers`, `boost-cards`.
- Face parts, also in `avatar.glb`, skinned to the head: `eyes_<name>` and `eyes_<name>_f` (girl), `brows_<name>`, `mouth_<name>`, `extra_tears`. `faces.json`: `expressions.<name> = {eyes, brows, mouth, extra}`, `blinks` = the eye sets that may blink. Show one of each; swapping a face is swapping geometry, no textures.
- Colour: `COLOR_0` is a mask, never multiply it in: `colour = atlas * mix(1, skin, R) * mix(1, hair, G)`. Skin tones: `#ffe0c7 #f7cba8 #e2aa80 #b27650 #926046`; hair colours: `#342b3a #5c3c30 #8c5232 #dea85c #9e9cac #922e42 #384a80 #f6a8bc`.
- `clips.glb` ≤ 1 MB, in place, `extras.speed` on Walk, Run, Run_Fast = ground speed in m/s where feet don't slide:
  `Idle Idle_Look Idle_Stretch Idle_Phone Walk Walk_Bouncy Run Run_Fast Run_Silly Jump_Start Jump_Air Jump_Land Hop Cheer Wave Clap Sit_Floor Crouch_Idle Peek Cover_Eyes Startled Caught Pull_Idle Pull_Strain Fall_Over Dance_A Dance_B Dance_C`
  and poses (0.5–1.5 s into a held, breathing pose): `Pose_Hero Pose_Peace Pose_Shy Pose_Cool Pose_Silly Pose_Proud Pose_Bow Pose_Selfie Pose_Heart Pose_Trophy Victory_Jump Cry_Happy Good_Sport`.
- A dressed avatar ≤ 5,000 triangles, ≤ 24 bones.
`apps/web/public/3d/props/yard.glb`: what the packs lack: (standard material, no mask; `rope` is 6 m along z, raise it to y = 0.44 for `Pull_*`; the trophy is held in `handslot.r`) `school_front school_gate flag_pole tree_round tree_tall slide swing sandbox bike_rack planter_box parasol_table food_cart water_tank banner bush_big podium trophy rope`.
`apps/web/public/3d/map/<id>.glb` ≤ 3 MB, ≤ 120k triangles, ≤ 90 draw calls after instancing/merging.
`avatar/dances.glb` ≤ 350 KB (`CMU=<clone> node tools/3d/build-dances.mjs`; `--check` only measures): `Dance_twist chicken egypt cabbage salsa monkey hippo bear`, real dancers from the CMU motion capture database (github.com/una-dinosauria/cmu-mocap, never committed) on our rig: on the spot, loops of 2–6 s, planted feet, arms round the head with any hat. Loaded by `AvatarFactory.dances()`, which also makes `Sit_Clap` and `Sit_Hand`.
`map/hall.glb` (`tools/3d/hall.mjs`, `build-maps.mjs hall`): greys stand for the quiz's ramp (0 = g0 … 200 = g5) and are painted at runtime. `hall-pics.mjs` renders `hall-map.webp` (phone and flat screen) and `emotes.webp` from it. After a change of `core/modes/hall/map.ts` run both.
`src/three/wardrobe.ts` reads `avatar.glb` + `faces.json` (one body mesh and one face mesh per avatar). `avatar/moves.glb` (`tools/3d/build-moves.mjs`) holds the moves tuned for the hunt (gaits share a step phase, measured ground speeds, `Haul` for dragging a sack) and wins over `clips.glb` for clips of the same name; `clips.glb` adds the rest.
`public/3d/wear/` (`tools/3d/wear.mjs`) = the same avatar in small files for the wardrobe on the phone: base, a few clips, one file per garment.
Phones and flat screens show layered pictures (`public/3d/sprite/`) rendered from the same GLB by `tools/3d/sprites.mjs` (hair has one picture per hat, shared between hats that leave the same to see) (`ui/Avatar.tsx`; `sprites-check.mjs` compares parts and colours with 3D).
Each map also ships `<id>-spots.webp` (4 × 3 pictures of the spots, for phones and the 2D fallback) and `<id>-cover.webp` (lobby).

## Movement
- Speed eases in and out (accelerate ~0.25 s, brake ~0.2 s). Turn rate limited, body leans into turns, head looks toward the target first.
- Idle ↔ walk ↔ run cross-fade by actual speed, phase-matched; clip timeScale = speed / `extras.speed`. Planted-foot drift ≤ 6 cm per step at constant speed.
- Paths are smooth curves around obstacles, characters keep apart, stops have an anticipation and a settle.
- Random phase, pace and habits per character; a crowd never moves in sync. Blinks every 2–6 s.
- Secondary motion on hair tails, skirts, capes and hats (simple spring or baked), subtle and stable.

## Cutscenes
Acting, cameras and lamps are made in Blender by scripts (`tools/3d/cine/*.py`) and played by `three/cine/`. `/cine.html` shows every scene alone (scene, people, person, nature, for two people both natures and who wins, hue, 16:9 or 4:3, slow, the film at any second).
| Script → file | Scenes | Played by |
|---|---|---|
| `duo.py` | first and second side by side, eyes shut, until the lamp decides; three natures each, and both first | `host/live/cine.ts` |
| `winner.py` | the winner walks out alone, three natures | " |
| `places.py` | third, second; the teams | " |
| `stories.py` | comeback, runaway | " |
| `klass.py` | the class photo: twelve small acts; `film/klass.ts` seats people and moves the camera | " |
| `tug.py` | taking the rope, falling, winning, a draw | `host/live/tug.ts` |
| `race.py` | on the marks, over the line | `host/live/race.ts` |
| `moments.py` | the seven rare moments | `host/live/moment.ts` |
| `hunt.py` | stepping out of the dark into the torch | `host/picker/world.ts` |
**Which film when.** What happened is read in `host/film/story.ts`, the scenes are picked in `host/live/film/pick.ts`. `node tools/3d/cine/often.mjs` plays 200 games (20 and 42 people, 8–30 questions, every fourth a race of eight; five games a room) and counts; the last column is that run.
| Film, act, moment | Appears when | In 200 games |
|---|---|---|
| `duo`: two with their eyes shut | the first wins by at most 50 points or 3 % (race: 0.7 s): always. Ordinary ending (none of the other rows), or a second `runaway` running: unless the room's last film was `duo` | 98 |
| `duo.even`: the lamp takes both | first and second have the same score (race: the same place) | 0: real scores are hardly ever equal |
| `winner.*`: the walk alone | ordinary ending after a `duo`; also whenever only the first has points, then without third and second before it | 31 |
| `comeback` | the winner was at place 4 or lower, and in the lower 70 %, on a board after the first (race: place 4 of 8 after a quarter of the way) | 57 |
| `runaway` | the lead is 20 % of the score or more (race: 12 % of the time), and the room's last film was another one | 14 |
| `third.proud` runs past the light, `third.shy` looks round the curtain | before every one of these but `runaway`, by nature; the other one when the same row of scenes would come twice running | 104, 82 |
| `second.proud`, `second.shy`: the crate | before the walk and `comeback`, chosen the same way | 52, 36 |
| win and other `proud`, `shy`, `bouncy` in `duo` | by nature of each (`CAST`); who stands left and who stops first: by chance | 23 … 46 each |
| `team3 team2 team1` | team mode, always the same | 0: no team games in the count |
| class photo `klass` | the end of every film; alone when nobody has points | 200 |
| `tug.py`, `race.py`, `hunt.py` | tug: start, end or draw; race: start, over the line; hide-and-seek: lights out, found | 0: not part of the final film |
| rare `solo` | the only right answer of 8 or more | 19 |
| rare `streak` | 5, 8, 12, 16 … right in a row | 662 |
| rare `jump` | from below place 10 into the first three | 25 |
| rare `lastUp` | from the last place up by 10 or more | 24 |
| rare `close` | after the last question less than 50 points between first and second | 2 |
| rare `noneRight`, `allRight` | nobody right; everybody of 8 or more right | 20, 140 |

Rare moments: at most one per question, never on two questions running, never the same kind as the last moment; the rarest first (`core/modes/classic/fun.ts`). A row of scenes (who comes on how) never comes twice running in a room; teams and the class photo alone are the exception, they have one staging.

**Nothing tells who has won** (`duo.py`). Up to the lamp, winning and losing are the same performance, the lens stands on the axis between the two, names are equally large, and the key goes out before it turns. `cine/check.mjs equal` lets once the left and once the right one win and compares the pictures. Each person gets the room their hat and hair need (`Figure.span`).
**Look.** Darkness is missing light: at the start only edges lit from behind, dust and haze in the beam; the key opens on the far side of the face, low enough (about 20° above the eyes) to reach under a hat; the ground wakes last. Nobody is painted dark. The face is always brighter than the cloth behind it. Lenses 35–75 mm, cuts on a movement, thin bars, names as titles. On the toy stages `Stage3D.mood(0 … 1)` is the same idea: it takes the day away and leaves the edges.
**Acting.** One continuous performance per nature (`CAST` in `figure.ts`: 5 natures → 3 performances and their own faces; sleepy and dramatic pupils borrow sweet and silly). A plain walk: hips nearly still, feet under the hips, no swaying (the user's rule). No tears. The head leads, hands come last, a blink hides every change of face (≥ 0.4 s between a wide-eyed face and the next blink), every stop overshoots and settles, the last pose is lopsided. Hands stay below y = 0.78 m near the head, or well out to the side (x ≥ 0.33): a conical hat begins there. Legs are only 20 cm long: a foot stands at most 14 cm before or behind the hips, quicker ways need more steps (`follow`), not longer ones.

How to make the next one:
1. Once per machine: `pip install bpy`, or the installed Blender: `blender -b --python-expr "import sys, runpy; sys.path.insert(0, 'tools/3d/cine'); sys.argv = ['x', 'avatar-plain.glb', 'out']; runpy.run_path('tools/3d/cine/duo.py', run_name='__main__')"`; then `node tools/3d/cine/plain.mjs avatar-plain.glb`.
2. `tools/3d/cine/<scene>.py` with `from scene import *`. `S.act(name, …)` is one performance: `Curves` (keys on named channels: `d.*` head, `c.*` chest, `s.*` back, `h.*` hips, `a.l.swing/out/elbow` a hanging arm, `i.l` + `x y z` a hand on its way seen from the chest, `g.l` + `x y z` a hand at a place in the room, `f.l.*` a foot, `knees`, `knees.up`, `jump`, `w.l.curl` closes the fingers), `Plant` / `path` / `walk`, `strides` / `run`, `follow` (feet that hurry after the hips), `drop` (kneeling, sitting, lying). `S.edit(name, …)` says who plays which act where, and has set-ups of the camera and lamps (0 … 1 over time; `key_x`, `back_x` … where they point; `wide` how many people the key reaches). Only turns and the way of the hips are written: never move a joint out of its place. The script prints what is wrong: legs too short, parts under the floor, hands in the body, arms in hats, jumps of speed, joints that flip.
3. Look at the acting in clay: `--clay 'act*' --n 9 --from front|side|left|low`, one contact sheet for many acts.
4. `node tools/3d/cine/pack.mjs out/<scene>.json <scene>` → `public/3d/cine/<scene>.glb` (≤ 250 KB; a second of acting is about 3 KB). No meshopt filters: they make the camera tremble.
5. Runtime: `Take` reads a file at any second (Catmull-Rom between poses, nothing allocated; `mirror` swaps left and right), `Figure` is somebody who plays acts (faces, cloth that keeps clear of the legs, or lies over the thighs and falls from the knees of whoever sits (`Figure.sit`, `drape` in `look.ts`), `melt` = grows out of the pose before; `av.melt` back into the clips), `Player` plays an edit in the `Theatre`. `reel.ts` strings edits together into the film and says which moments become prints (`snap.ts`). Everything that will be seen is drawn once in `ahead`; the number of lamps never changes while a scene runs (every material would be compiled anew).
6. Prove it: `smooth.mjs cine:<story>:<nature> | tug:in | race:end | rare:solo` (repeated poses, jumps of speed against CMU walks, or CMU runs and jumps while the act says `fast`, sliding feet), `cine/check.mjs` (faces, names, people inside each other with 3, 20 and 45 people in 16:9 and 4:3, nobody seen before their entrance; `sit` = every outfit on the crates, `side` = every outfit beside another, `equal` = nobody can tell the winner before the lamp, every two natures in `duo`, `backs` = every hair, hat and bag back to back, `rare` = words of the rare moments), `scenes.mjs` for the toy stages, `race.mjs` (whole races: who is in the picture, names on faces, feet), `cine/load.mjs <scene>` (6× slower: no task over 50 ms; `--memory`: flat), `cine/shots.mjs` for one sheet.
Weak machines: no cast shadows, one lamp less, a third of the dust, the plain mesh, a lower resolution. Poses are never skipped.

## Tea (the bubble tea shop: `three/tea/`, `public/3d/tea/`, `tools/3d/tea/`)
Everything is built by script, no Blender: `cup.mjs room.mjs wall.mjs` → `node tools/3d/tea/build.mjs [shop|wall]` → `shop.glb`, `wall.webp` + `relief.webp` (toppings as relief behind the wall, one strip each), `edge.webp`. Then `pics.mjs [cups|stages|things|drink]` renders all flat pictures from the same models, and `check.mjs` proves 48 recipes × 4 stages: nothing outside the cup, nothing through another thing. Build, check, pictures: always in this order, all three. Sizes and places: `three/tea/place.ts` (shared by builder, rooms and test).
- **Cup** (`kit.ts`, `new Cup`): ≤ 2,500 triangles, ≤ 4 draw calls, one shader (`look.ts`). The liquid reaches the wall; the toppings are painted and lit from the relief on the liquid's own surface, so nothing can stick out or flicker. `aMat` = kind, gloss, light coming through, occlusion; kinds: 0 plain, 1 wall, 2 surface, 3 hue of the quiz, 4 topper, 5 lamp, 6 tiles, 7 sky. Keep one cup alive as long as the scene lives: three drops a program with its last material, and every new cup would cost a compile (250 ms on a slow phone).
- **Bag** (`bag.ts`): one geometry from open to folded (`shut`, `fold`, `seal`), paper or clear film.
- **Pictures**: `cups.webp` 12 × 4 (row = tea, column = topping × 3 + cover), `stages.webp` 5 × 5 (row = tea, column 0 tea only, 1–4 toppings; last row, first picture = empty cup), `things.webp` 11 ingredients, `drink/` the layers of the drink screen. In React: `play/station/pics.tsx`, `play/tea/Drink.tsx`.
- **Rooms** (`play/station/`): `desk.ts` what the hands do, without any picture (at once on the phone, the room's shop is the truth, sent again after a lost line) · `Live.tsx` the line to the room, `fake.ts` one without a server · `world.ts` hands, camera, springs, touch; `kho.ts pha.ts giao.ts` one room each · `Flat.tsx` the same desk in pictures, when there is no WebGL 2, the context is lost or it is too slow for 3 s · `dev.html?st=kho|pha|giao` (`&clear &flat &nohelp`) to try them, `drink=t,p,c` for the drink. Only the six players load 3D; the class gets pictures.
- **Stage on the TV** (`host/live/tea.ts`, parts in `host/tea/shop3d.ts`): the machines are cut out of the rooms in `shop.glb`, the shop around them is built in code. The pavement is `street.glb` (`tools/3d/tea/street.mjs`, houses and tree from `map/yard.glb`, ≤ 150 KB; `host/tea/street.ts`, 4 draw calls). Each shop has its own light uniforms (`ShopLight`), signs are textures of the display font with the order of the letters in a second channel. Hands reach by two-bone IK (`host/tea/reach.ts`) and never stretch. `set` compares the shop that was with the shop that is and turns the difference into something somebody does; whoever walks plans the whole way first and waits until it meets nobody (`room`). Five bodies a shop for customers, nine cups; nothing is built while a match runs, clothes are sewn one at a time before they are needed. Where the words stand is told to the page as `--over --foot --seat --x<side><seat>`. Check: `node --experimental-transform-types tools/3d/tea/stage.mjs check [kind] [--size WxH]` plays five recorded matches by hand on the real page (nobody cut, through another, no word on another, name widths), `shot OUT kind@phase:ms[@WxH]` takes pictures. About 165k triangles and 95 draw calls at most; the look over a shoulder (`host/live/pov.ts`) adds 28 calls and 29k triangles every other picture.
- **Pictures for the trees** (`three/photos.ts`): taken on the host by a renderer of their own, from the lobby or the setup on. After any change to poses, outfits, hats or hair: `node tools/3d/photos.mjs check` (nobody inside anybody, no face covered, over everything that can be worn), `sheet OUT.png` to look.
- **Budget of a station**: ≤ 60 draw calls, ≤ 60k triangles, work per frame ≤ 6 ms at 1×, no task over 100 ms at CPU 4×. Everything is drawn once before the room opens. `station.spec.ts` plays all of it by touch and prints the numbers.

## No flicker (the user called this out)
- No coplanar surfaces: decals and layered clothes sit ≥ 4 mm apart or are one mesh. Camera near/far ratio ≤ 1:500.
- Cut-outs use alpha test with alpha-to-coverage, not blending; no unsorted transparency.
- Shadow frustum snaps to texels, with normal bias tuned to no acne and no swimming. Quality changes have hysteresis and happen only at cuts or phase changes.
- Poses never pop: every clip change cross-fades; the first frame of an avatar is already posed, never a T-pose.
- Test: `tools/3d/flicker.mjs` renders 20 frames with the camera drifting 1 mm per frame (0.3 mm in close-ups, where a millimetre is three times larger on screen) and the world frozen; pixels changing by more than 24/255 stay under 0.05%. Frames are averaged from 3 × 3 pixels: with plain 4 × MSAA every edge jumps in 25% steps and 0.5–1.2% of pixels pass the limit without any fault. A planted z-fight must fail the same test. The quiz scenes run in the same tool, judged on the 3D layer alone.
- Chrome cuts the WebGL layer wrongly under an opaque square box that springs in over it: give such overlays rounded corners.
