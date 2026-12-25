Status: CLAIMED 2026-12-25T09:07Z
Needs: P02
Touches: apps/web/src/host/**, apps/web/src/three/**, apps/web/public/3d/**, tools/3d/**, apps/web/e2e/**, apps/web/src/text/vi.json, packages/core and worker only if a view lacks the full ranking, docs/**
Model: Opus 5.6 · high — the same craft for every scene
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md, docs/DESIGN.md, docs/INBOX.md

# P03 · Điện ảnh, phần 2: mọi cảnh còn lại

The user approved the scene of P02 on 2026-12-25 ("còn lại tốt"). His remarks hold for every scene here: people walk plainly (hips nearly still, feet under the hips, no swaying), no legs through cloth (`drapes`), no tears, no sleepy and no dramatic nature. Left over from P02: in the sun jacket (outfit 13) and the yukata (19) the strip down the middle shows as a small pale wedge while walking.

## Goal
Every cutscene in Harre is made like the approved one, and no two feel like the same template.

## Fixed: scenes, all with Blender performances, keyed light and the player of P02
- **Final film** (classic, race, teams): third, second and winner each with their own staging, not the same walk three times; the five stories (normal, close, comeback, runaway, team) differ in acting and rhythm; the class photo has groups that belong together, late movements, somebody who blinks. 16–24 s, skippable at any moment.
- **The end is a photograph** (the user's idea, 2026-12-25; after the final film, before anything else). The purpose: the class takes a picture of this screen with their phones, so the photos are nearly everything on it.
  1. On the winner's last pose the picture freezes: shutter (`ui.press`), one soft flash, a white edge, as in the class photo and the rare moment `allRight`.
  2. The frozen picture shrinks into a print with a white border and is laid on a table, a little crooked, with weight and a contact shadow. The prints of second and third are laid beside it, one after the other.
  3. Sizes follow the place: first the largest, second smaller, third the smallest; all three faces and names readable from the last row. Each print carries place and name; the prints of second and third show them in a pose of their own from their scenes. They may overlap at the edges, never over a face or a name. Then everything stands still.
  4. **Menu:** one tiny tab at the right edge, quiet enough to be ignored in a photo; it comes only when the prints lie still. A click (or Space) slides it open: "Chơi lại", "Màn hình chính", "Bảng xếp hạng". A click outside, Escape or the tab closes it. On this screen it takes the place of the big buttons of the bar below; the tap area stays ≥ 44 px although it looks tiny.
  5. "Bảng xếp hạng" shows how everybody did: all places and scores, scrollable, with the awards (`awards.*`) in it, and a way back to the photos. "Chơi lại" keeps the pupils in the room; "Màn hình chính" asks once while people are in the room, as "Rời phòng" does. "Đổi chế độ", "Đổi bộ câu hỏi" and "Lưu" (kept quizzes) must stay reachable: put them in the opened menu as smaller entries.
  - Cases: one or two players (one or two prints), ties (same size for the same place), teams (a group print per team), a draw, long names, 16:9, 4:3 and an upright window. Skipping the film goes straight to the lying prints. Without 3D or at motion low and off: the same table with flat portraits, no flash, no movement. A reload of an ended game shows the table.
  - Prints are pictures taken once from the canvas; no scene runs behind the still table. Phones are told their place when the prints lie still. The podium and the awards screen go once nothing uses them; the rare moments and duels stay as they are.
- **Tug:** a start (two teams come in from the dark on both sides, take the rope, it goes tight, the light opens) of about 4 s, and an end where the loss of balance runs through the team one by one and the winners understand it a moment later.
- **Race:** the line-up and the finish.
- **Rare moments:** seven kinds, each its own small idea in 2.5–3 s.
- **Hide-and-seek:** no black people any more. When hiding ends the light goes out for real; whoever hides is only a pair of eyes that blink in the dark of a place, all alike, so nothing is given away (these eyes are what a teacher who seeks taps on). The catch: the torch finds the place, the eyes go wide, and the pupil **steps out of the dark into the beam**; only there do you see who it is. The server's rules and the secrecy tests stay.
- `uInk` and the `shadow` avatars are deleted.

## Order and pictures
Tug → final film → the photograph on the table (push it on its own: the user wants to see it early) → hide-and-seek → race → rare moments; push after each. Every scene passes `smooth.mjs` before anybody looks at it. Budget: 18 sheets, critic included (once in the middle, once at the end).

## Done when
- [ ] a game ends in three prints on the table, first > second > third, still, with only the tiny tab beside them; the menu opens, closes and does all it lists; e2e for play again, home, ranking, 1, 2, 3 and 45 players, a tie, a team, skip, reload, no 3D; names and faces uncovered by script in 16:9 and 4:3
- [ ] all scenes are listed in `/cine.html` and pass `smooth.mjs`, framing in 16:9 and 4:3 and the overlap check with 3, 20 and 45 people
- [ ] `slow.mjs` at 6×: no task over 50 ms in a running scene; `memory3d.spec.ts` flat; size budgets hold
- [ ] all e2e pass, hide-and-seek secrecy too; `scripts/check.sh`
- [ ] nothing in the code paints a person black; dead film code and data are gone; DESIGN.md and art-kit.md describe the present

Mind the phone's budget: 89.9 of 90 KB, and `vi.json` travels to every phone; make room before adding keys.

## Not now
- duels, music, new modes

## Log
