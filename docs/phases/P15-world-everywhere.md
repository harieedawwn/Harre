Status: TODO
Needs: P11, P12, P13, P14
Touches: apps/web/src/**, apps/web/public/**, tools/3d/**, apps/web/e2e/**
Model: Opus 5.6 · high — brings four parallel pieces into one look; the moments people remember
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/art-kit.md, docs/spec/modes.md, apps/web/src/three/README.md

# P15 · Avatar và thế giới 3D trong mọi chế độ

## Goal
From joining to the podium you are your own little character. On the phone you dress it up while waiting; on the projector it drops into the lobby, pulls the rope, sprints down the track, and dances on the podium. Everything feels made by one team.

## Fixed
- Picker and every scene use the final `avatar.glb`, `clips.glb`, `yard.glb`; stand-ins are deleted.
- Phone wardrobe in the lobby: big live preview, tabs per slot, one "random" button, saved on this phone and reused next time. No 3D engine on the phone: layered sprites rendered from the same GLB by a script in `tools/3d/`, colours identical to the projector, first load ≤ 150 KB, phone JS budget holds.
- Lobby, podium, tug and race in 3D with the P12 runtime. Tug: both teams on the rope, strain matches p, the losing side tumbles. Race: 12 lanes with real running, surges on correct answers, a finish with camera work. Podium: top 3 arrive, third to first, class in the crowd. In boards, awards, cup bracket and team lists avatars appear as portraits from the sprites.
- Mode covers, quiz covers and the lobby backdrop are renders of the same world.
- Question screens stay calm and 2D. One WebGL context at a time, disposed when leaving; memory stable over 5 games in a row.
- Motion levels, both themes, 4:3 and 16:9, no-WebGL fallback.

## Done when
- [ ] e2e for every mode passes; a script plays 5 games in a row through `switch` and heap and GPU resource counts stay flat (±10%)
- [ ] sprite and 3D avatar of 12 random codes on one sheet: same parts, colours within ΔE 6
- [ ] frame, size and phone budgets in architecture.md hold with 45 avatars in lobby and podium
- [ ] sheets: wardrobe on the phone; lobby with 3, 20 and 45 players; tug at 3 rope states; race at 4 moments; podium; covers. `critic` pass done, defects fixed

## Not now
- new modes, sound

## Log
