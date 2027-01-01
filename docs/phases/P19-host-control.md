Status: CLAIMED 2027-01-01T13:33Z
Needs: P17
Touches: apps/web/src/host/shell/**, apps/web/src/host/App.tsx, apps/web/src/host/Screens.tsx, apps/web/src/host/Question.tsx, apps/web/src/host/picker/**, apps/web/src/host/team/**, apps/web/src/host/tug/**, apps/web/src/host/race/**, apps/web/src/host/cup/Cup.tsx, apps/web/src/host/tea/Tea.tsx, apps/web/src/play/**, packages/core/src/protocol.ts, packages/core/src/modes/**, worker/test/**, apps/web/src/text/vi.json, apps/web/src/**/*.module.css, apps/web/src/host/rare/**, docs/design/words.json, apps/web/e2e/**
Model: Opus 5.6 · low — the clocks of cup and race show how; care is needed with the one alarm, not invention
Chain: no
Deploy: yes
Read: docs/spec/protocol.md, docs/spec/architecture.md

# P19 · Điều khiển khi ẩn thanh dưới, tạm dừng ở mọi chế độ

No subagents, at most 3 sheets, only the tests named here. Push after each part. Aim: one hour; then PARTIAL.

## Fixed
0. **New wording first, own commit, live at once.** `docs/design/words.json` holds 201 texts the user had rewritten; they are final. Put each value under its key in `apps/web/src/text/vi.json` by script (keys and order stay; texts P17 added stay), then delete the file. Old wording in tests follows (prefer `t(key)` or the key's text from `vi.json` over a copy). `rare.noneRightSub` now says the same as the line above it: drop that line. Measure by script where a longer text wraps or is cut (buttons, bar, tiles, awards, phone at 360 px) and give it room; never shorten a text.
1. **Folded bar, game still in hand.** In full screen the bar folds and takes the buttons of the game along; only the main one stays, and only in phases that wait (`data-waits`, `movesOn` in `App.tsx`). New: every button of `Ctl` says what it is for. `play` (start, Vào trận, Tiếp theo, Mở cửa, Kết thúc câu, pause / go on, Bỏ câu này, Bỏ qua, Bán thêm, Bắt đầu tìm, Chơi lại) stays when the bar is folded; `manage` (settings, music, camera, invite link, trees and lists, stop the whole thing, leave, full screen) folds away with it.
   Folded: one small row, bottom right, beside the arrow that brings the bar back; at most three buttons, the main one last and a little stronger. It rests at low opacity while the game runs by itself and is fully there when the class waits for the host, when the mouse moves, and on touch. It never covers a clock, a score, an answer or a name: where something stands in that corner, the row moves up or the screen leaves it room. Home and editor as today.
2. **Pause in every mode with a clock.** Cup, race, tug and tea have it. Classic, team and hide-and-seek (hiding, seeking) get it; tug and race also during their opening. Same command `pause{on}`, same field in the views, same rule as in cup: the clock stops, every deadline moves on by the length of the pause, nothing is lost, no answer is taken while it lasts, points for speed do not suffer. One storage alarm as before, none while paused. Phones show "Tạm dừng" in place, without losing what was typed or picked. Projector: picture and music stand still; music goes on at the same place. Survives a reload of the projector, a lost line and hibernation. Poll, wall, split and hall have no clock: nothing.
   Button in the folded row and in the bar, same place in all modes; key P. Words from `vi.json` as they are.
3. **New work keeps to the old budgets.** Tea and everything from now on uses the same paths as the modes before it: one alarm, no timers in the room, batched messages, soft state, lazy chunks, fallbacks for weak machines and phones without 3D, clean-up of 3D on leaving. Go through tea with the tables of `architecture.md` as the list, measure only what has no number since P16 and mend what breaks a limit; what is larger than 20 minutes goes to INBOX. Put the rule as one line into `docs/PHASE.template.md`.

## Done when
- [ ] core tests: pause in each phase of classic, team and hide-and-seek, twice in a row, over a reconnect; the points of an answer are the same with and without a pause
- [ ] `full.spec.ts`: folded, a whole match of every mode can be played, paused and ended with the mouse only; nothing under the row at 16:9 and 4:3
- [ ] requests per match of classic and tea not higher than in `architecture.md`; `scripts/check.sh`

## Not now
- any other change of wording

## Log
