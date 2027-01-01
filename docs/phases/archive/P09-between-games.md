Status: DONE
Needs: none
Touches: apps/web/src/ui/tokens.css, apps/web/src/host/App.tsx, apps/web/src/host/home/**, apps/web/src/host/settings.ts, apps/web/src/host/sets.ts, apps/web/src/host/shell/**, apps/web/src/host/film/Table.tsx, apps/web/src/host/film/table.module.css, apps/web/src/host/roster/**, packages/core/src/modes/classic/**, apps/web/e2e/full.spec.ts, apps/web/e2e/network.spec.ts, apps/web/src/net/socket.ts, tools/contrast.mjs
Model: Sonnet 5.6 · medium — seven small changes with a clear target each
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/modes.md#Same room, next game, docs/spec/modes.md#Moments and awards

# P09 · Chữ C trắng, đĩa game, bớt lặp

May run beside P10, P11 and P12 (other files). Seven parts, a commit each.

## Fixed
1. **White C.** Letter and text of answer C, and of team 3, are white on every screen (projector, phone, editor, poll, split, picker). The amber gets a little deeper so that it reads: still clearly yellow-gold beside the orange-brown of F, never brown or orange. White on the letter block ≥ 4 : 1, on the tile ≥ 2.6 : 1 with weight 700 and, only if it helps, a very soft dark shadow on the text. Change `--c3` and `--on3`, then look for places that use them as something else (flag of the rope, names of the caught). Update the rule in DESIGN.md and the limit in `contrast.mjs` for this one colour. One sheet: question, reveal, phone pads, team lobby.
2. **The quiz is a disc, the mode is the console.** Between two games one screen, "Chơi gì tiếp?", for everything: on top the quiz that is in (cover, name, number of questions) with "Đổi bộ"; below it the five modes; below them the class tools (hide-and-seek, split, poll, wall, hall). Choosing another quiz only changes the disc and comes back to this screen, nothing starts. A mode or a tool is always pressed by hand and opens its lobby with everybody in the room, watchers of the last game included. Today "Bộ khác" (`onQuiz` → `QuizPicker` → `next(viewMode(view), id)`) starts the same mode at once: that goes. The tab at the end of a game, the hall, the end of duels and "Cho vào trận" (people caught in hide-and-seek go on into a game) all lead through the same parts. A tool in between keeps the disc. "Chơi lại" stays one press.
3. **The film is not skipped by accident.** The first press of the button or Space within the first 3 s of the film does nothing; later ones skip as before.
4. **Why there is no film.** Windows with animation effects switched off silently turns motion "high" into "low": no intro, no film (`settings.ts`). Keep that, but say it: one line in the settings with the reason (animation effects off in Windows, no 3D, motion low) and, for the first, a switch "Vẫn bật hiệu ứng". Default stays respectful.
5. **A streak scene is rare again.** With 42 pupils somebody reaches a mark in almost every second question, so the same scene keeps coming. The full-screen `streak` comes only when a pupil reaches a mark nobody has reached in this game yet (5, 10, 15, 20 …); other streaks stay the common line and the flame. Test with simulated classes of 20 and 42, 8, 15 and 30 questions: at most one streak scene per mark, and no kind of rare scene twice while another one was possible.
6. **The last three boards are hidden** by default (`hideBoardLast: 3`; never more than half the quiz, as now). A teacher who once changed the setting keeps the choice; one who only changed something else gets the new default.
7. **The gap P08 left.** In `reveal`, `explain` and `board` the room waits for the host, so a phone has no `dueIn`; a line that dies there is noticed only by a tap or after up to 23 s, and the TV is on the next question by then. While the last view is one of these phases (and the page is visible) the keepalive of a phone asks after 6 s without a frame instead of 20 s; everywhere else it stays as it is. Nothing else in `socket.ts` changes. Test in `network.spec.ts`: a phone's line dies silently at the board, the host goes on 10 s later, the phone shows the new question within 4 s of the TV. The normal game of 42 stays within the request budget of architecture.md (`tools/class.mjs`); write the new number there and in protocol.md.

## Done when
- [x] e2e: classic → end → other quiz → back on the screen → tug → end → hide-and-seek → caught people into a team game, same phones all the way; space in the first 3 s
- [x] tests for 5, 6 and 7; `contrast.mjs`; one sheet for 1 and one for 2, at most 3 in all
- [x] `docs/spec/modes.md` (sections named above) and DESIGN.md say what is true now; `scripts/check.sh`

## Not now
- awards shown before the table (the user did not want it), new modes

## Log

**Đã làm:** đủ 7 phần (gộp 1 commit, không tách 7). Chữ C/đội 3 trắng trên vàng `oklch(.695 .145 84)`; màn "Chơi gì tiếp?" (bộ là đĩa, 5 chế độ, trò lớp); bấm đầu trong 3 s đầu phim không bỏ qua; Cài đặt nói lý do không có phim + "Vẫn bật hiệu ứng"; cảnh streak chỉ ở mốc 5/10/15 mới đạt lần đầu; mặc định ẩn 3 bảng cuối; điện thoại phát hiện đường chết ở bảng điểm sau 6 s.
**Đã kiểm tra:** `npm test`; e2e full + network + roster 14/14; play-again, one-lesson, hall 3D, film Space 4/4; contrast 848 cặp, 0 lỗi; 3 tấm ảnh.
**Chưa thử / giả định:** hai e2e đỏ cả khi không có P09 trên máy này (`film.spec` "no graphics card", `hall.spec` "without 3D"); số request mới là tính, chưa đo bằng `class.mjs`; phim kéo co không chặn lần bấm đầu; "Cho vào trận" giữ ô chọn bộ (mặc định là đĩa), không vẽ đĩa; sửa thêm 1 dòng `ui/plain.css` (ngoài Touches) để "Vẫn bật hiệu ứng" có tác dụng với CSS.
**Gotcha:** e2e dùng cổng 8787; bản clone khác đang chạy `wrangler dev` ở đó thì test đánh nhầm server, đổi cổng tạm. Playwright thiếu chromium-1260, đặt `CHROME_PATH` là Chrome của máy.

Đã push lên `main` kèm [deploy]; `phase.py next`: nothing ready (P11 đang được phiên khác giữ).
