Status: CLAIMED 2026-12-25T07:42Z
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
- [ ] the winner's scene (10–14 s) runs at the end of a classic game, and alone at `/cine.html` with a choice of person, personality, hue, 16:9 and 4:3, slow motion and a line showing the time; the user will judge it there on the live site
- [ ] `smooth.mjs`: 0 repeated poses, feet slide under 1 cm, no speed jump over a limit that you derive from the CMU walks; before and after in the Log
- [ ] at 6× slower CPU no task over 50 ms while it plays; weak-machine version checked; heap and GPU counts flat after five runs
- [ ] face and name inside the frame at every step for 16:9 and 4:3, for tall hats and long names
- [ ] art-kit.md explains in place how to make the next scene (Blender script → GLB → player)

## Not now
- the other scenes (P03), duels (the user likes them), new clothes

## Log
