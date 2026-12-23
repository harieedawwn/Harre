Status: CLAIMED 2026-12-23T21:54Z
Needs: P17
Touches: apps/web/src/host/**, apps/web/src/three/**, apps/web/public/3d/**, apps/web/src/sound/**, apps/web/e2e/**, tools/3d/**, docs/**
Model: Opus 5.6 · high — directing: camera, timing and acting have no test that says "beautiful"
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/art-kit.md, docs/spec/sound.md, apps/web/src/three/README.md

# P18 · Cảnh kết thúc như phim ngắn

## Goal
The last question is over and the room goes quiet: a 14–20 s film stars the pupils' own avatars, and the class wants to play again.

## Fixed
- For every quiz mode; skippable at any moment. Suggested shape, improve it freely: the class walks in → third, second and first are called one by one, each entrance in their own personality → a held breath → the winner's close-up with a real change of expression → hero shot with trophy → wide group photo where everyone strikes a pose → settles into the results screen.
- Different camera angles and lengths, eye-level and low angles, slow push-ins, focus on faces; no orbiting drone shot. The set is the quiz's own colour and ground, like a fashion shoot, or the yard at golden hour where the mode took place there.
- At least 4 variations chosen by what happened (close finish, comeback, runaway win, team win).
- Poses look natural: varied timing, weight on one leg, heads tilted, eyes toward the camera or a friend, no clones, no clipping between neighbours. Personality decides who is proud, shy, teary or silly. Nobody is mocked for losing.
- Sounds from P15 land on the contact frame. Motion levels, both themes, 4:3 and 16:9, no-WebGL fallback (cut-outs on the podium).

## Order and pictures
Write each variation as data first (shot list: start, length, camera from/to, who, clip, expression, sound), then one player for all of them, then tune the data. Prove framing by script: project heads and names of the top 3 in every shot.
Budget: 10 sheets opened in the whole phase, critic included; 8 frames per variation on one sheet.

## Done when
- [ ] a script over all variations × 4:3 and 16:9 × 3, 20 and 45 players: no top-3 face or name outside the frame, no two avatars overlapping by more than 5 cm, length 14–20 s, skip works at 10 random moments
- [ ] `tools/3d/flicker.mjs` passes; frame and size budgets of architecture.md hold with 45 avatars; 5 games in a row keep heap and GPU counts flat (±10%)
- [ ] four variations at 8 frames each on sheets, `critic` pass done, defects fixed

## Not now
- background music, sharing or saving the film

## Log
