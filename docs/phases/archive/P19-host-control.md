Status: DONE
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
- [x] core tests: pause in each phase of classic, team and hide-and-seek, twice in a row, over a reconnect; the points of an answer are the same with and without a pause
- [x] `full.spec.ts`: folded, a whole match of every mode can be played, paused and ended with the mouse only; nothing under the row at 16:9 and 4:3
- [x] requests per match of classic and tea not higher than in `architecture.md`; `scripts/check.sh`

## Not now
- any other change of wording

## Log
- Part 0 went live on its own (78660b8). Longer texts got room in the bar at 721-1100 px (the reason beside "Bắt đầu" wraps; it had pushed the button out of the picture at 1024), at most 430 px wide, and in "Đang cổ vũ …" on the phone.
- Pause: one rule, `pausedAt` in every view (tug had `paused` in ms; `cupPause` is now `pause`). It stands left of the main button; while it lasts "Tiếp tục" is the main one. Space and → never stop or end a running game any more (tug, race, duels did); P does. Tug, race and tea keep their own paused picture. The phone of a duel keeps its boolean `paused`.
- Folded: `Stage` leaves 60 px free; "Chọn chế độ tiếp theo" in the hall folds away.
- Tea, one match of 122 s: 94 billed requests (limit 120); lobby after 4 visits to the shop: geometries 66, textures 48 each time, heap 15.2 to 15.9 MB. Tug 189 of 200. Classic sends nothing new: `class.mjs classic` without problems, rows at most 250 (`load.test.ts`); its billed requests were not counted anew.
- Checked: `check.sh`; `full.spec.ts` (7 modes folded, 16:9 and 4:3), seams, tug, race, tea, modes3, leave, picker, game, music, hall, team, m1, keyboard, network. Fell beside other browsers and passed again with less load: 45 flames, a duel on time, picker with a manual seeker, two of tea.
- Not tested: real phones, a real projector, music by ear. Sheets opened: 1 of 3. Took about 70 minutes.
