Status: CLAIMED 2026-12-25T14:45Z
Needs: none
Touches: packages/core/src/modes/tug/**, apps/web/src/host/tug/**, apps/web/src/host/live/tug.ts, apps/web/src/play/tug/**, apps/web/src/host/film/Table.tsx, apps/web/src/host/film/table.module.css, apps/web/e2e/tug.spec.ts, docs/spec/modes.md
Model: Opus 5.6 · low — the rules are given as numbers, a simulation proves them
Chain: no
Deploy: yes
Read: docs/spec/modes.md#tug

# P05 · Kéo co: trả lời sai phải đau, cuối trận gay cấn

## Goal
Two equal teams: the one with somebody who keeps answering wrong loses. The last half minute decides matches instead of letting them end in the middle. Afterwards the teacher can look up how everybody did.

## Fixed
- **Pull.** `step = TUG_STEP / members`. Right: `+step × late`. Wrong: the rope goes the other way by `step × w × late`, for every question type, with w = 0.6 for the first wrong answer, 0.8 for the second in a row and 1 from the third in a row on (the player's own row; a right answer sets it back).
- **Late.** 1 until `L` before the end, then linearly up to 2 at zero; L = 30 s, 20 s in the one-minute match. With a pause the match clock counts, not the wall clock.
- **Silent.** No word, sign or sound anywhere says that wrong answers cost more, that the end counts double or who pulls the rope the wrong way. Screens and phones look as before; people feel it. In the last L the scene itself may get tenser (strain, camera a little closer), nothing else.
- Tune `TUG_STEP` with the simulation in `tug.test.ts` so that the lengths of `modes.md` hold (equal teams play to the end, 60 % against 80 % ends at about 1:45). New simulations, 200 matches each, 3 minutes, an answer every 3–8 s, 75 % right: 15 against 15 with one who is always wrong → that team loses at least 95 %; 4 against 4 → at least 99 %; tapping at random always hurts the own team; |pos| < 5 at the end in fewer than 8 % of the matches between equal teams.
- **Order of questions.** The deck already draws a new order after each round and takes `random` (`newRun`, `advance`). Add the switch "Xáo thứ tự câu hỏi" to the settings of the lobby beside the minutes, on by default, kept like them; off = everybody in the order of the quiz.
- **How everybody did.** In the menu of the end screen, "Bảng xếp hạng" of a tug lists all players by team: name, right answers, answered, share right in per cent. Sorted by right answers, a press on a column head sorts by it. Neutral words, one colour for all rows, no mark, no comment on a low number. It is only on the projector, on request. `TugHostView` carries these numbers only from `podium` on.
- **Prints at the end are stretched sideways** (`leave()` in `host/live/tug.ts`, the picture "Kéo co: ngã và thắng" in `docs/ref/cutscene-bugs-2026-12-25.jpg`). `cine.ts` uses the same `snap` and `onto` and is right, so compare. Check first: a ball drawn into a print of tug is round (width : height 1 ± 0.02) in 16:9, 4:3 and an upright window.
- The music `rope` already plays under the match (`host/music/bed.ts`, made by the manager and never heard in a real match): test start, pause, reload, a 5-minute match (it starts anew after 2:54), win before the end.

## Done when
- [ ] the simulations and the existing tests of tug pass
- [ ] e2e: switch off → two phones get the quiz order; the list at the end shows right, answered and share; before `podium` no message to the projector or a phone holds the numbers of a single player beside their own
- [ ] round ball in the prints; one sheet of the end at three window shapes
- [ ] `docs/spec/modes.md#tug` says what is true now; `scripts/check.sh`; at most 3 sheets

## Not now
- new scenes, a third team, other modes

## Log
