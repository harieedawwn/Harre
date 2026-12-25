Status: DONE
Needs: none
Touches: apps/web/src/host/live/** (not duel.ts), apps/web/src/host/film/**, apps/web/src/host/rare/**, apps/web/src/three/**, apps/web/public/3d/**, tools/3d/**, assets/3d/**, assets/CREDITS.md, apps/web/e2e/**, docs/**
Model: Opus 5.6 · high — directing and acting: no test says "beautiful", and this is the second attempt at it
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md, docs/DESIGN.md, apps/web/src/three/README.md

# P02 · Điện ảnh, phần 1: bộ đồ nghề và một cảnh mẫu thật hay

## Goal
One scene, the winner coming out of the dark into the light, so good that the user says "đúng, làm hết như vậy". Everything it needs is built so that P03 can make all the other scenes with it.

## What is wrong today (the user: not smooth, looks low effort, tries to be cinematic and isn't)
- **Camera:** every shot is one ease between two orbit points (`shots.ts` `cam: [from, to]`). No weight, no parallax, no reason to move.
- **Acting:** a walk, a switch to a pose clip, a switch of face. No thought before the movement, nothing overlaps, nothing settles.
- **Dark:** `uInk` and the shadow figures paint people black. The user dislikes the black figures. Darkness has to be missing light.
- **Light:** flat and constant within a shot; the key comes from the camera's side.
- **Smoothness:** `avatars.ts` skips skeleton updates (`every`); cuts and clip changes land on uneven frames.

## Fixed: how it is made
- **Performances and cameras are animated in Blender** (5.2.2 is on the user's computer through the Blender MCP; read the blender-mcp-craft skill). Every scene is built by a script in `tools/3d/cine/`, run through the MCP, so that it can be rebuilt. No MCP in this session: try headless Blender (`pip install bpy`), and if that fails too, say so before going on by other means.
- The rig is the avatar's own skeleton with foot and hand IK. A performance is one continuous piece of 5–8 s, blocked, then splined, then polished: weight in the hips, the head leads the turn, hands arrive last, a breath and a blink before the smile, a small settle after every stop, feet that never slide. Start from the walks and poses we own and from CMU recordings where they help; raw library motion is not the result.
- Cameras are animated by hand as well: real lenses (35 to 85 mm), a dolly with weight, something in the foreground passing by, a slight handheld life, a push-in that arrives when the face changes. The composition is set for 16:9 with a safe area for 4:3.
- **Light is keyed on the timeline** like a camera: at the start only a rim from behind and dust in a beam, the figure hardly there; the key opens as they step into it, on the far side of the face; the ground wakes last. Real three.js lights, a cheap light cone, haze and dust by sprites, contact shadows, a graded curve per scene. No painted black people, no neon.
- Export: skeleton clips, camera track (position, rotation, lens) and light keys in one meshopt GLB per scene, ≤ 250 KB; the 3D budget goes up to 10 MB in all, scenes are loaded only when they can come up. A small player in `three/cine/` runs any scene with any pupil's avatar, name and the quiz's hue, and lets the acting differ by personality (at least three performances of the winner's walk).
- The edit counts: a beat of silence and near-black before it starts, thin bars that slide in, cuts on movement, the name set like a film title inside the frame, sound that begins before the picture (existing cues), an end that hands over to the results without a jump.
- **Smooth, by number.** People in a scene are updated every frame; nothing loads, compiles or allocates while it plays; the clock is steady even when frames are late. Weak machines get fewer lights and people and a lower resolution, never skipped poses.

## Order and pictures
1. `tools/3d/smooth.mjs`: plays a scene at 60 steps a second and reports for camera and hero joints repeated poses, jumps in speed, sliding feet. Run it on today's film first: those numbers are the "before".
2. The walk out of the dark in Blender, rough → look at it as a playblast sheet → polish. Look at the acting in clay before lighting anything.
3. Export, player, light, edit in the browser. Compare with the Blender render.
4. One critic, one round of fixes. Then stop: P03 does the rest after the user has seen it.
A short look at references is welcome (at most 6 web calls: athlete and player introductions, walk-outs from a tunnel, title sequences).
Budget: 12 sheets, critic included; motion as 12 frames of one move on one sheet, never single frames.

## Done when
- [x] the winner's scene (10–14 s) runs at the end of a classic game, and alone at `/cine.html` with a choice of person, personality, hue, 16:9 and 4:3, slow motion and a line showing the time; the user will judge it there on the live site
- [x] `smooth.mjs`: 0 repeated poses, feet slide under 1 cm, no speed jump over a limit that you derive from the CMU walks; before and after in the Log
- [x] at 6× slower CPU no task over 50 ms while it plays; weak-machine version checked; heap and GPU counts flat after five runs
- [x] face and name inside the frame at every step for 16:9 and 4:3, for tall hats and long names
- [x] art-kit.md explains in place how to make the next scene (Blender script → GLB → player)

## Not now
- the other scenes (P03), duels (the user likes them), new clothes

## Log
**What there is now.** `/3d/cine/winner.glb` (123 KB: 3 performances × 12.6 s, 4 set-ups each, 6 lamps) made by `tools/3d/cine/{perform,winner}.py` + `pack.mjs`, played by `three/cine/` in `host/live/cine.ts` + `host/film/Cine.tsx`. How to make the next scene: art-kit.md, Cutscenes.

**Smoothness, 60 steps a second** (`tools/3d/smooth.mjs`; limits = 99 % of all steps of ten CMU walks made as small as our figures, camera = the median step of a walking head):
| | film before (`classic`) | winner's scene (worst of three performances) | limit |
|---|---|---|---|
| repeated poses | 0 | 0 | 0 |
| camera standing still | 167 steps | 0 | |
| foot slide | 29.1 cm | 0.26 cm | 1 cm |
| jump of speed: hips / head | 1.09 / 3.06 m/s | 0.19 / 0.24 | 0.36 / 0.48 |
| hand / foot | 28.0 / 3.81 | 0.54 / 0.29 | 0.60 / 0.69 |
| camera | 0.207 | 0.013 | 0.072 |

Other checks: `cine/check.mjs` 18 of 18 (9 people × 16:9 and 4:3: face ≥ 9 % inside, hands and feet inside in the last picture, name inside and off the face). `cine/load.mjs` at 6×: longest own work 33 ms, weak machine no long task; `--memory`: 20 geometries, 7 textures, 11 programs, heap 11.0 MB over the last five runs (it fills caches of faces and bodies until run 12). Joints in the browser against Blender: 0.05 mm. The browser draws on the processor here: frame rate on a real graphics card is not measured.

**Choices**
- No Blender MCP in this session: headless `bpy` 5.3.1 did everything. It cannot read meshopt, hence `plain.mjs`.
- The scene is the whole ending of a classic game with one clear winner: third, second and the class photo do not come in it until P03 gives them scenes of the same kind; mixed with the old shots it looked like two products. The other four stories still run the old film; the old `classic` shots are only left for a game in which nobody scored.
- `/cine.html` is an entry on `host/main.tsx` (one line outside `Touches`): an entry of its own split a chunk of the phone and broke its 90 KB. Its words are in `text/cine.json` for the same reason: the phone is at 89.9 KB, the next keys in `vi.json` will need room.
- The hero's mesh is refined once at load for the close-up (`refine.ts`); weak machines keep the plain one.

**Gotchas**
- meshopt's filters round positions to a millimetre (the camera trembles) and flip quaternion signs (a hand jumped 44 m/s): `QUANTIZE` only.
- Only turns are exported: a shrug that moved the shoulder joints put the hands 17 mm off.
- Lamp height: at 28° above the face a brim keeps the face in the dark; 20° reaches under it.
- `check.sh` runs the build beside the worker tests, which walk through `dist`: one run failed with ENOENT for that reason, the next passed.
- For P03: with everybody at 0 points the old `classic` film lets a figure cover "Đồng hạng 1" in 4:3 (`film.mjs classic`); not fixed, the shots go.

References from the web: none used (optional). Critic: 8 defects, all taken up in one round. Sheets opened: 10, the critic's two included.

**Báo cáo.** Đã làm: cảnh người thắng 12,6 giây dựng trong Blender (3 màn diễn cho 7 tính cách), chạy ở cuối trò Trắc nghiệm có một người thắng rõ, và riêng ở `/cine.html`. Đã kiểm tra: các số ở trên. Chưa thử được: tốc độ khung hình trên card đồ họa thật, nghe âm thanh bằng tai. Đã giả định: hạng 3, hạng 2 và ảnh lớp tạm vắng trong phim của trò này cho tới P03. Cậu cần làm: xem `/cine.html`, ghi "đúng" hoặc nhận xét vào INBOX.md. Tiếp theo: P03 · Điện ảnh, phần 2 · Opus 5.6 · high, chỉ sau khi duyệt.

**Sau khi xem (user):** cảnh được duyệt ("còn lại tốt") với các sửa sau, đã làm: bỏ tính cách ngái ngủ và sôi nổi khỏi cảnh (người có tính cách đó diễn như dịu dàng và nghịch ngợm); dáng đi bình thường, hông gần như đứng yên, bàn chân dưới hông; vạt áo, váy được đẩy ra trước chân (`drapes`, `drapedMaterial`), mép giày không còn rách khi làm mịn lưới; bỏ nước mắt ở mọi nơi (`faces.json`). Thêm 2 tờ ảnh (12 bộ đồ dài).
