Status: CLAIMED 2027-01-01T20:49Z
Needs: P20
Touches: apps/web/src/host/tea/**, apps/web/src/host/live/tea.ts, apps/web/src/host/cup/Tree.tsx, apps/web/src/host/cup/cup.module.css, apps/web/src/play/station/**, apps/web/src/three/**, apps/web/src/lab/**, tools/3d/**, apps/web/public/3d/**, apps/web/e2e/tea.spec.ts
Model: Opus 5.6 · medium — looks and a small piece of directing, all from parts that exist
Chain: no
Deploy: yes
Read: docs/spec/tea.md, docs/DESIGN.md, apps/web/src/three/README.md

# P18 · Trà sữa: vỉa hè, góc nhìn người chơi, dáng đứng

No subagents; one look by yourself and one round of fixes; at most 6 sheets. Push after each part, in this order. Aim: an hour and a half; then PARTIAL.

## Fixed
1. **A hand that plays by itself** ("ghost"): drives a station (`play/station` `Desk`) so that it looks like a person at work: plug and pump; pour, drag, squirt; pack and hand over. Two sources: a made-up player, or the real events of a shop (plug, cup finished, tray sent, packed, given), replayed as fitting movements. Parts 2 and 3 are the same thing twice.
2. **Auto-play on `/thu`**: for tea a button "Tự chơi" plays the user's phone at the chosen station, questions included, so he can watch each view; a choice of station; "Tôi chơi" takes over at any moment. Opens also at once by address (`/thu?auto=pha`).
3. **POV on the TV.** An upright phone picture on black, "POV · Tên", slides in **between the two shops** while both move a little outwards and get smaller: no team is hidden, no count covered. 7 to 9 s, then it slides out. It shows hands and things only: no question, no answers, nothing that tells one is being asked (the camera rests on the machine meanwhile).
   When: no pupil stands at a counter for 3 s and something worth seeing is about to start (a cup begun, a bag to hand over); not in the first 15 s, not in the last 30 s, at least 20 s apart, at most 3 a match. A pupil who walks in ends it gently. Never the same person twice before the others, both shops in turn, no bots and no one offline. Setting "Góc nhìn người chơi", on. It is a replay of what they do, not their screen: no new messages from phones.
   A pause (P19) freezes it with the rest; its buttons stay free.
   Budget: the small picture at half rate and its own small size; weak machines (`slow.mjs`) leave it out.
4. **The street.** By day the shops stand on a Vietnamese pavement: tiles and kerb, tube houses behind in two or three flat layers, a tree, wires, awnings, a parked motorbike, plastic stools. Few shapes, one family of colours a little paler than the shops, so that the shops stay in front; drawn once into a picture or merged into ≤ 4 draw calls and ≤ 150 KB; take houses, trees and props from the maps of hide-and-seek first. Light from morning to evening. **In the last 24 s it sinks into the dark stage of today**, which the user likes just as it is: keep that look exactly.
5. **Poses on the trees** (tea and duels). Nobody stands in the default pose: duels one person, one pose by character; tea three people as a squad: eight arrangements of three (front one, two at an angle behind; different heights, arms that leave room for the others), drawn by chance for each team and kept for the tournament. From the poses of `habits.ts` and the kit, photographed as the busts are now. Upper body as today, no one inside anyone with any outfit or hat (script over all outfits), heads free.

## Done when
- [ ] script over recorded matches: when the POV comes and goes, by the rules above; nothing of a question in it; both counts readable
- [ ] 16:9 and 4:3; draw calls and time per picture before / after; `slow.mjs --only tea`
- [ ] one browser test: auto-play sells a cup at one station (the clock moved on with `warp`, P20); tea.md, DESIGN.md true; `scripts/check.sh`

## Not now
- POV in other modes, a landscape POV

## Log
