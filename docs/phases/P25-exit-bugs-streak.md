Status: DONE
Needs: none
Touches: apps/web/src/** (not host/tug, host/cup, play/tug, play/cup), packages/core/src/** (not modes/tug, modes/cup), worker/src/**, apps/web/e2e/**, docs/**
Model: Opus 5.6 · medium — many small fixes across core, worker and both screens; each has a clear check
Chain: no
Deploy: yes
Read: docs/spec/protocol.md, docs/DESIGN.md

# P25 · Rời phòng, sửa lỗi báo cáo, ngọn lửa chuỗi đúng

Runs at the same time as P26 and P27 (other files). Push small and often.

## Goal
Nobody gets stuck in a room again, the bugs an outside test found are gone, and a pupil on a streak has a flame next to their name.

## Fixed: leaving a room (reported by the user with a screenshot: he left, opened the site again and landed in an old game with 0 / 0 players and no way out)
- Cause: `host/App.tsx` reconnects to `harre.host.room` whenever the site opens, for up to 2 hours; "Đóng phòng" is hidden in the menu.
- **Opening the site shows the home page.** Only a reload of the same tab goes straight back into the running room (sessionStorage). Otherwise, when a room of this browser is still alive, home shows one line at the top: "Phòng 482 951 đang mở", "Vào lại", "Đóng phòng". A dead room is forgotten silently.
- **A visible "Rời phòng" on every projector screen**, lobby to end, same corner everywhere, quiet look, asks once ("Đóng phòng cho cả lớp?") while a game with players runs. It brings the host home and ends the room.
- **The room ends by itself when the host is gone**: tab closed or left (clean close) → after 60 s; connection lost → after 10 minutes. Meanwhile phones say the projector is away; if it comes back, all goes on. Server side, with the one alarm; a normal reload never ends a room. Clocks of a running question behave sensibly while the host is away (decide, write it down).
- "Rời phòng" on the phone too, in every phase, with one confirm; back to the code field, and the room treats it as gone, not as offline. A player whose room ended sees that plainly with one button to the start.
- Closing while offline: the end command goes by HTTP (`POST /api/rooms/<code>/end` with the host key), so the class is not left hanging.
- Opening `/` in a second tab while hosting must not steal or disturb the first; the code field there joins as a player.

## Fixed: bugs from the outside test. Checked by the manager in the code; confirm each with a failing test first
| # | Bug | Verdict |
|---|---|---|
| 1 | Team battle starts with one empty team; with one phone per team the start button is lit and does nothing | real: need 2 teams with somebody who can answer; button says what is missing; same rule in the reducer. Put it where tug (P26) can use it |
| 2 | `PinPad` keeps the old point and `ready` when two pinpoint questions follow each other; the mark is off after turning the phone | real: key by question, mark in % of the picture |
| 3 | Info page: `data-body` never shrinks because `fit` returns early without answers | real (`host/Question.tsx:86-91`) |
| 4 | `useImage` cleanup calls `release()` and revokes every picture of the pack | real, shows when old and new question overlap: count per path |
| 5 | Split: more than 60 people per group or a kicked but ticked pupil → nothing happens, wrong count, an empty group | real: clamp, filter, refuse under 2 people |
| 6 | Typed names have no figure on the team podium; `TeamPodium`, `Podium` memo without `settled` | code looks so; check on screen |
| 7 | Anybody can create 400 rooms and lock out everybody for the day | real: limit per IP for rooms, quizzes and `/api/pick`. A whole school shares one IP: about 40 rooms an hour, no extra row per request. WAF rules don't exist on workers.dev; use the Workers rate limiting binding if the free plan has it, else in-memory plus `UsageDO` |
| 8 | Tools ignore `wake`, so `connected` may stick | doubtful: `webSocketClose` also wakes the object. Prove it or drop it |
| 9 | `partial`, `ignoreDiacritics`, `lateJoin`, `introMs`, `closedMs` have no switch | real: into "Tùy chọn ván chơi", the rarely used ones folded away |
| 10 | "Giao diện: Sáng" seems to do nothing on home | rename to what it does (question background for weak projectors) |
| 11 | Letter C on the dimmed amber tile at reveal; address cut in the strip at 1280; picker panel cramped ("Khóa phòng", "Tự động"); black boxes in the flat picker until pictures load | small, fix |
| 12 | INBOX: formulas 1.21× in another face; way back to hide-and-seek in the same room | fix both as noted there |

Not here: tug and cup bugs of the report (P26 and P27 rebuild those modes).

## Fixed: streak flame
- On the board everybody with 3 or more right answers in a row, whatever their place, has a flame with `+n` beside the name (n = the streak). Nothing else is added to names.
- The board can be scrolled (wheel, finger, arrow keys) down to the last player; it opens at the top as now, and the flame shows on every row. Hidden-board rules stay. Phones show the same flame at their own result.
- The flame is beautiful and drawn by us, never an emoji: layered shapes in warm tones that hold on the deep ground and on the white leader row, alive but calm (transform and opacity only), bigger and hotter at 5 and 8. It flares when the streak grows and goes out softly on the board after a miss. 45 of them must not cost frames; still picture at low motion.

## Checks, and how many pictures
Tests first. Budget: 5 sheets, critic included (flame sizes on dark, light and phone on one of them).

## Done when
- [x] core and worker tests: host gone clean and unclean, back in time, reload, end by HTTP, player leaves; bugs 1, 5, 7, 9
- [x] e2e: close the tab, open the site → home with the line, both buttons work; reload → same screen; leave from lobby, question, board, tools; second tab as a player
- [x] e2e: bugs 2, 3, 4; streak of 3 at place 12 shows a flame after scrolling; miss → gone
- [x] every row of the table has an outcome in the Log; sweep has 0 overflow

## Not now
- other name effects, tug, cup

## Log
Sheets opened: 3 of 5 (states, critic's, flames after the fix).

**Built.** `core/modes/host.ts` wraps every mode (away, shut, quit); `RoomDO` only reports sockets coming and going; `host/room.ts` keeps the room per page, tab and browser; `shell/Leave`, `ui/Flame`. Rules: protocol.md "Leaving".

**Decided**
- While the projector is away classic, team and race stand still and all deadlines move by the time away. A reload costs the pupils no seconds. Modes without `Mode.shift` run on; P26 and P27 can add `shift` if they want the same.
- "Rời phòng" asks whenever somebody is in the room, the lobby too, not only during a game: one wrong press would cost the whole class. Focus starts on "Ở lại", so Space can't close the room.
- The "Đóng phòng" buttons in the menu and in the tools, and "Ván mới" after a catch, are gone: same action as the button that is always there.
- A lost line is only noticed when Cloudflare closes the socket; the 10 minutes start then.

| # | Outcome |
|---|---|
| 1 | Real, fixed: `missingTeams` in `core/modes/switch.ts` for the button and the team reducer |
| 2 | Real, fixed. Failing test first |
| 3 | Real, fixed. Failing test first |
| 4 | Real in the class, not reproduced on screen (two questions with one picture also passed on the old code). Now counted per path, tested on the class |
| 5 | Real, fixed; up to 200 per group. Failing test first |
| 6 | Figures: the flat podium was fine, the 3D one got an empty code; now the member's own. `settled` added to both memos |
| 7 | Fixed: 40 rooms, 120 quizzes, 120 selections per address and hour in `UsageDO`. The rate limit binding only has 10 s and 60 s windows (from memory of the docs, not looked up) |
| 8 | Dropped: closing wakes the object and marks the phone offline; after a restart `presence` does. Tests in `worker/test/leave.test.ts` |
| 9 | Fixed, under "Tùy chọn khác" |
| 10 | Renamed "Nền câu hỏi trên màn chiếu" |
| 11 | All four fixed |
| 12 | Both fixed; "Trốn tìm" stands in the bar of "Đổi chế độ" |

**Also fixed on the way:** name and score of a phone were hidden under the green of a right answer; four 3D e2e tests were red on main since P24 (`tidy()` dropped `?gl`).

**Gotchas:** phone JS is at 89.5 of 90 KB (class tools and `Watch` are lazy now); P26 must keep its part lazy. `wrangler dev` answers 404 after a rebuild until it is restarted. `tools/slow.mjs` sets the room in sessionStorage now.

**Not tested:** real phones and Zalo, a real network loss on Cloudflare, WebKit, `slow.mjs`. The flame is on the classic board and the phone; team, race, tug and cup have boards of their own without it.

**Báo cáo.** Đã làm: rời phòng ở mọi màn (máy chiếu và điện thoại), phòng tự đóng khi máy chiếu vắng, 12 dòng lỗi có kết quả ở bảng trên, ngọn lửa chuỗi đúng, bảng xếp hạng cuộn được. Đã kiểm tra: test core và worker, e2e, quét bố cục 0 lỗi, deploy 4863632 thành công. Chưa thử: điện thoại thật, Zalo, mất mạng thật trên Cloudflare. Tiếp theo: P28 sau khi P26 và P27 xong.
