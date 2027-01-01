Status: DONE
Needs: P13, P14
Touches: apps/web/src/host/tea/**, apps/web/src/host/modes.ts, apps/web/src/host/home/**, apps/web/src/host/live/tea.ts, apps/web/src/host/live/scenes.ts, apps/web/src/host/live/Live.tsx, apps/web/src/host/music/**, tools/3d/tea/**, apps/web/public/sfx/**, apps/web/e2e/tea.spec.ts
Model: Opus 5.6 · high — the whole class looks at it for two minutes, two shops at once
Chain: no
Deploy: yes
Read: docs/spec/tea.md, docs/DESIGN.md, docs/spec/art-kit.md, docs/spec/modes.md#cup, docs/spec/sound.md

# P15 · Trà sữa: sân khấu trên TV

## Goal
Two shops side by side. At a glance: who sells more, who is stuck, who is waiting for a drink.

## Fixed
- **One stage, two shops**, mirrored, the street between them. Each: its sign with the name, three stations in a row behind the counter (the same machines as on the phones), the three players as their avatars at work, three customers side by side in front. Like a doll's house seen a little from above; the stage language of the duels (dark hall, light on what counts).
- Read in this order: counts of cups, big; the station that stands still (smoke, red lamp, the player's gesture); the customers with their names and the drink they want. Nothing else. A cup can be followed with the eye from the tap to the customer.
- The camera stands still most of the time. A slow push in on both for the last 24 s; no cuts to one shop.
- Avatars work with what they really do (pump, pour, pack, hand over), from the kit's clips with the hands at the things; a few poses done cleanly rather than many that slide. Customers walk in, stand, emote when their pupil does, take the bag, walk off. Reasonable pace, no one through anyone.
- **Opening**, about 8 s, skippable: dark; the two teams walk in from left and right, the sign of each lights up letter by letter, then the lamps of the shops one after the other, the shutters go up, the clock starts. Simple and clean.
- **Day**: morning, sun, evening, neon signs; in the last 24 s the counts are covered.
- **Closing** with the gong: signs turn to "Đóng cửa", lamps go down, customers shrug and leave, 2 s quiet; then both counts run up together, the winner's sign stays lit, money below. Then the tree, as in `cup`, with three heads a team.
- Names of shops on the tree, on the wait screen and at the end. The final ends with the champion scene that is there (`duel.champion` or the film for teams), three people.
- Sounds: few and soft under the music (a cup sold, a jam, shutters, sign); `tea.mp3` by `host/music`, own volume, gong within 50 ms of the closing.
- At the end, when everything is right, put the mode on the home page and in "Chơi gì tiếp?" (P13 kept it out), with a picture like the other modes have.
- Budgets for 3D in architecture.md; `slow.mjs --only tea`; nothing is built while the match runs; flat version with the same information.

## Done when
- [x] script over recorded matches (busy, empty, jammed, 6 bots, 6 pupils with long names) in 16:9 and 4:3: nobody cut, hidden or inside another, counts and names readable at 1/6 size
- [x] e2e from draw to champion, skip at every point, reload, projector away and back
- [x] smooth over 2 minutes, load and slow machine: numbers in the Log
- [x] one critic, one round of fixes, at most 9 sheets; docs true; `scripts/check.sh`. Over 2.5 h: push, write PARTIAL

## Not now
- other rules, other music

## Log
- Stage: `host/live/tea.ts` (scene), `host/tea/{Stage,Tree,state,shop3d,reach}`, film and poster of the winners in `Tea.tsx`. How it works and how to check it: art-kit.md "Tea", DESIGN.md "Tea shops on the TV". Seven cues `tea.*` (pure synthesis). The mode is on the home page and in "Chơi gì tiếp?" (six posters, `mode-tea.webp`, 20 KB).
- `tools/3d/tea/stage.mjs check`: five recorded matches × 16:9 and 4:3, 689 pictures each: nobody cut or through another (nearest 0.54 m between middles), no word on another. Counts 108 px at 1600×900 and 123 px at 1024×768, given names 35 px and 23 px; read at 1/6 size on the sheet. At most 151k triangles, 97 draw calls.
- Smooth: page's own work per picture over a whole match, 3,900 pictures at 1×: middle 0.4 ms, 99 % 4.1, longest 5.2. `slow.mjs --only tea` at CPU 6×: nothing over 200 ms while something moves (longest 187 ms, at the gong), longest at all 537 ms (the street is set up behind the tree). Scene code 52 KB gzip, no model files of its own. Frames per second were not measured: no graphics card in the test.
- Gong: sound against the match's clock −5 ms at the closing (`host/music/bed.ts` holds it there); measured in Chromium only, not with a real loudspeaker.
- e2e: draw to champion, opening and quiet after the gong skipped, reload in the opening and in the match, projector gone for 3 s and back. Found on the way: the clock on the phones of the three players could throw once when the match ended (`play/station/Hud.tsx`, fixed).
- Critic: 8 points, all done (names back on both signs while the counts run up, stronger jam, idle lamps dark, hands at the head, one-line names, more room in the street, larger counts at 4:3, money off the roof). Sheets opened: 7 of 9.
- Assumed: a pupil who ordered is seen on the TV when their turn at the counter comes, not while they queue. A very fast pair (35 cups) runs out of customers in the last seconds: no new orders come in the last 24 s (tea.md).
- Seen, not touched: on this Windows machine `sweep.spec.ts` reports long names cut in `teamLobby` (Đấu đội) at some sizes.
- `scripts/check.sh`: green once at the end of the work; on the last small edits (styles, clock guard, a test) its build step passed and `cup.test.ts` "200 people … under 50 ms" measured 58 ms with the build running beside it. Alone it passes, and so does the whole `npm test`.
