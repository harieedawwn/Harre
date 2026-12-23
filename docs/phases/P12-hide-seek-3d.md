Status: CLAIMED 2026-12-23T10:46Z
Needs: none
Touches: apps/web/src/three/**, apps/web/src/host/picker/**, apps/web/src/play/picker/**, packages/core/src/modes/picker/**, apps/web/public/3d/map/**, tools/3d/**, apps/web/e2e/picker.spec.ts, worker/test/picker.test.ts
Model: Opus 5.6 · high — new 3D world, camera and character feel; several systems and no fixed recipe
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md, docs/spec/modes.md#picker additions, docs/DESIGN.md, docs/spec/architecture.md#Frontend

# P12 · Trốn tìm 3D: thế giới đồ chơi, nhân vật chạy thật

## Goal
The class watches a small 3D town on the projector and holds its breath. Their characters loiter and hop around while people join; when hiding starts the seeker covers their eyes and everyone scatters; the seeker then really searches: walks, hurries, stops, listens, peeks behind a car, is fooled, doubles back, and at last pulls someone out. The caught character is startled, the camera is right there, the name fills the screen. People laugh and want another round. The current 2D scene is ugly and gets replaced.

You also build the 3D runtime every later screen uses: a stage (renderer, light, quality, camera director) and avatars (`spawn(code, name)`, `moveTo(path)`, `play(clip)`), with a short README of its API in `apps/web/src/three/`.

## Fixed
- Contracts, Direction and the no-flicker rules in art-kit.md; the runtime also plays expressions and personalities.
- Emit events with position for sound (`step`, `peek`, `fake`, `catch`, `door`, `bush`…); P16 connects them. P11 delivers `avatar.glb`, `clips.glb` and `yard.glb` in parallel: use KayKit bodies and CC0 pieces behind the same API until they exist, and switch by file presence.
- Two maps, chosen in the lobby: `yard` (school gate, courtyard, a street corner with shops and cars) and `home` (one big open house: living room, kitchen, bedroom, attic feel). Each has 12 hiding spots that read from the last row, look different from each other, and really cover a crouching avatar from the camera. Compose them like a set designer: clear foreground, middle and background, places with a story, Vietnamese everyday details (tile roofs, iced-tea stool, bánh mì cart, bougainvillea, motorbikes), no props scattered on a plane. Your own design: earlier concept images were rejected.
- Movement rules in art-kit.md. No straight-line sliding, no instant turning, no popping between clips.
- Light: warm key light with soft shadows, bright sky fill, contact shadows for the crowd, correct colour management. Never dark.
- Secrecy: during hiding the scatter is staged with silhouettes and must not show who went where or how many are at a spot. The reducer keeps deciding targets and path; core stays pure and tested. Phones only choose a spot (numbered, with a picture of the real spot) or sit out.
- Bot seeker and manual seeker (modes.md). Fast ≈ 12 s and cinematic ≈ 20 s stay adjustable; motion levels low/off still tell the story with cuts.
- 2D fallback (a plain, clean version) when WebGL2 is missing or the context is lost.
- Name tags stay readable and don't pile up with 45 players.

## Done when
- [ ] core, worker and e2e picker tests pass, including: manual mode never sends identity of an unpicked shadow; typed names; 45 players; path always avoids obstacles
- [ ] a script samples a full run of the seeker: speed is continuous (no jump over 1.5 m/s between frames at 60 Hz), turn rate ≤ 540°/s, planted-foot drift ≤ 6 cm per step
- [ ] `?perf` counters with 45 avatars within the frame budget in architecture.md; 3D chunk and assets within size budgets; phone bundle unchanged
- [ ] sheets: each map wide shot at 16:9 and 4:3; 8 frames of one hunt; caught moment; manual shadows; `critic` pass against art-kit.md, defects fixed; `tools/3d/flicker.mjs` (you write it) passes on both maps

## Not now
- avatars in other screens, tug, race and podium in 3D (P16); avatar editor on the phone (P16)

## Log
