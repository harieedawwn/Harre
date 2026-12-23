Status: CLAIMED 2026-12-23T19:49Z
Needs: P16
Touches: apps/web/src/**, packages/core/src/**, apps/web/public/**, tools/3d/**, apps/web/e2e/**
Model: Opus 5.6 · medium — joins finished parts (avatar, runtime, sounds) across all modes; contracts already exist
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/art-kit.md, docs/spec/modes.md, docs/spec/sound.md, apps/web/src/three/README.md

# P17 · Avatar 3D khắp nơi, phòng thay đồ, ghép âm thanh

## Goal
From joining to the podium you are your own little character. On the phone you dress it up while waiting; on the projector it drops into the lobby, pulls the rope and sprints down the track. Everything feels made by one team, and the class wants to play again.

## Fixed
- Picker and every scene use the final `avatar.glb`, `clips.glb`, `yard.glb`; stand-ins are deleted.
- Phone wardrobe in the lobby: big live preview, tabs per slot, one "random" button, saved on this phone and reused next time. No 3D engine on the phone: layered sprites rendered from the same GLB by a script in `tools/3d/`, colours identical to the projector, first load ≤ 150 KB, phone JS budget holds.
- Lobby, podium, tug and race in 3D with the P12 runtime. Tug: both teams on the rope, strain matches p, the losing side tumbles. Race: 12 lanes with real running, surges on correct answers, a finish with camera work.  In boards, awards, cup bracket and team lists avatars appear as portraits from the sprites.
- The podium keeps its present structure with 3D avatars standing in it; P18 turns the ending into a film.
- Portraits in rows and lists show hair to waist (framing of `bust` in `three/dev/cut.ts`), never a head alone; tall hats and hair fit.
- **Rare moments get a stage.** Common ones (`leadChange`, `streak` of 3–4, `fastest`) stay one line on the board. Rare ones take the full screen for 2.5 s before the board, skippable, as in the preview's "Sự kiện hiếm" (giant name, avatar in the pose that fits, one short line): only one person right, nobody right, everybody right (class photo), streak of 5 or more, from outside the top 10 into the top 3, first place decided by under 50 points, last place jumping 10 ranks. At most one per question and not two questions in a row; rarer wins. While the board is hidden, only those that don't reveal the ranking. Nobody is mocked: "nobody right" is about the question, not the class. The choice lives in the core reducer with tests; each kind has its own camera or layout, not one template.
- Sound from P15 connected to every 3D event; hits land on the contact frame.
- Lobby: the avatars stand in 3D in front of the quiz's own ground (DESIGN.md), not in the town; the yard belongs to the picker, tug and race. Covers and cut-outs from P16 stay.
- Question screens stay calm and 2D. One WebGL context at a time, disposed when leaving; memory stable over 5 games in a row.
- Motion levels, both themes, 4:3 and 16:9, no-WebGL fallback.

## Order and pictures
Sprites script → portraits → wardrobe → lobby → tug → race → rare moments → sounds → memory. Commit and push after each one, so a lost session loses little.
Budget: 10 sheets opened in the whole phase, critic included. Place cameras and avatars by numbers and scripts (bounding boxes, overlap, in-frame test) before looking.

## Done when
- [ ] e2e for every mode passes; a script plays 5 games in a row through `switch` and heap and GPU resource counts stay flat (±10%)
- [ ] sprite and 3D avatar of 12 random codes on one sheet: same parts, colours within ΔE 6
- [ ] frame, size and phone budgets in architecture.md hold with 45 avatars in lobby and podium
- [ ] `tools/3d/flicker.mjs` passes in every new 3D scene; a script checks no two avatars overlap by more than 5 cm
- [ ] core tests: which moment wins, spacing, nothing revealing while the board is hidden
- [ ] sheets: rare moments, one frame each;  wardrobe on the phone; lobby with 3, 20 and 45 players; tug at 3 rope states and race at 4 moments. `critic` pass done, defects fixed

## Not now
- the ending cutscene (P18), new modes, background music

## Log
