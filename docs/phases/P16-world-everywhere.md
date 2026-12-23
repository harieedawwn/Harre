Status: TODO
Needs: P11, P12, P13, P14, P15
Touches: apps/web/src/**, apps/web/public/**, tools/3d/**, apps/web/e2e/**
Model: Opus 5.6 · high — brings four parallel pieces into one look; the moments people remember
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/art-kit.md, docs/spec/modes.md, docs/spec/sound.md, apps/web/src/three/README.md

# P16 · Avatar 3D khắp nơi, cảnh kết thúc, ghép âm thanh

## Goal
From joining to the podium you are your own little character. On the phone you dress it up while waiting; on the projector it drops into the lobby, pulls the rope, sprints down the track, and stars in a proper ending. Everything feels made by one team, and the class wants to play again.

## Fixed
- Picker and every scene use the final `avatar.glb`, `clips.glb`, `yard.glb`; stand-ins are deleted.
- Phone wardrobe in the lobby: big live preview, tabs per slot, one "random" button, saved on this phone and reused next time. No 3D engine on the phone: layered sprites rendered from the same GLB by a script in `tools/3d/`, colours identical to the projector, first load ≤ 150 KB, phone JS budget holds.
- Lobby, podium, tug and race in 3D with the P12 runtime. Tug: both teams on the rope, strain matches p, the losing side tumbles. Race: 12 lanes with real running, surges on correct answers, a finish with camera work.  In boards, awards, cup bracket and team lists avatars appear as portraits from the sprites.
- **The ending is a cutscene**, also for the classic mode: 14–20 s, skippable, directed like a short film. Suggested shape, improve it freely: the class walks into the yard at golden hour → third, second and first are called one by one, each entrance in their own personality → a held breath → the winner's close-up with a real change of expression → hero shot with trophy → wide group photo where everyone strikes a pose → settles into the results screen. Different camera angles and lengths, eye-level and low angles, slow push-ins, focus on faces; no orbiting drone shot. At least 4 variations chosen by what happened (close finish, comeback, runaway win, team win), so it stays fresh.
- Poses look natural: varied timing, weight on one leg, heads tilted, eyes toward the camera or a friend, no clones, no clipping between neighbours, framed so the top 3 and their names are never cut at 16:9 or 4:3. Personality decides who is proud, shy, teary or silly. Nobody is mocked for losing.
- Sound from P15 connected to every 3D event and to the cutscene; hits land on the contact frame.
- Mode covers, quiz covers and the lobby backdrop are renders of the same world.
- Question screens stay calm and 2D. One WebGL context at a time, disposed when leaving; memory stable over 5 games in a row.
- Motion levels, both themes, 4:3 and 16:9, no-WebGL fallback.

## Done when
- [ ] e2e for every mode passes; a script plays 5 games in a row through `switch` and heap and GPU resource counts stay flat (±10%)
- [ ] sprite and 3D avatar of 12 random codes on one sheet: same parts, colours within ΔE 6
- [ ] frame, size and phone budgets in architecture.md hold with 45 avatars in lobby and podium
- [ ] `tools/3d/flicker.mjs` passes in every 3D scene; a script checks no two avatars overlap by more than 5 cm and no top-3 face is outside the frame in any cutscene shot
- [ ] sheets: wardrobe on the phone; lobby with 3, 20 and 45 players; tug at 3 rope states; race at 4 moments; two cutscene variations at 8 frames each; covers. `critic` pass done, defects fixed

## Not now
- new modes, background music

## Log
