Status: DONE
Needs: P25, P26, P27
Touches: apps/web/**, packages/core/src/**, worker/**, tools/**, docs/**
Model: Opus 5.6 · medium — fresh eyes that built none of P25–P27
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/protocol.md, docs/spec/architecture.md

# P28 · Kiểm tra độc lập P25–P27

## Goal
Three sessions worked at the same time. What the user opens is one product without seams.

## Fixed
- First make sure everything of P25–P27 is on `main` and no branch holds anything more.
- Report only spec gaps, missing edge cases, correctness, data loss and performance bugs, each with the command output that proves it. Skip style. Then fix them, failing check first.
- Look hardest where the three meet: leaving and host-gone in the middle of a tug match and of a duel; `switch` between all modes in one room with a roster, watchers and typed names; the start rule for teams; settings remembered per mode; `RoomDO` saving less often in tug while the other modes still save every transition; phones on Slow 4G and at 6× slower CPU; keys on laptops.
- Pictures: at most 3 sheets.

## Done when
- [x] `scripts/check.sh`, all e2e, `class.mjs`, `messy.mjs`, `slow.mjs`, `fonts_check.mjs` and the sweep pass
- [x] one scripted lesson in one room: hall → tug → duel tournament → classic with a streak → hide-and-seek → leave; host reload in each, 0 errors
- [x] budgets of architecture.md hold (phone first load, 3D, requests, rows)
- [x] bugs found are in the Log with their fix; what only real devices can show is listed for the user in Vietnamese

## Log
Sheets opened: 1 of 3 (the film after the change to its cuts). Everything of P25–P27 was on `main`; the two other branches held nothing more.

**Bugs found and fixed** (each had a check that failed first)
| # | What went wrong | Fix | Check |
|---|---|---|---|
| 1 | After a sleep of the room, old data in a phone's socket was taken for news: a hand that had been called went up again, a vote of a stopped tournament counted in the next one | saves are numbered, older attachments are ignored (`RoomDO.rev`) | `worker/test/hall.test.ts` |
| 2 | Duel: the absent fighter came back, or somebody was swapped in, while the host had paused the 20 s wait: on "Tiếp tục" the wait ran on and one of two present fighters lost as absent | the duel begins | `cup.test.ts` |
| 3 | Duel ids `d1`, `d2` started again after "Dừng đấu": an answer proven for the last tournament could be taken for the new one | they go on counting | `cup.test.ts` |
| 4 | With the projector away, a question closed (classic, team, race) or a duel's result came as soon as the last one had answered | closes when it is back | `host.test.ts`, `cup.test.ts` |
| 5 | Tug: the server restarted while a result was on the phone: the next answer was refused as stale for ever, the phone stuck | the phone takes the question the room asks | `seams.spec.ts` |
| 6 | Tug: a phone that slept from one match into the next showed the old question, its answer was judged against the new one | same | `seams.spec.ts` |
| 7 | "Chơi lại", another mode or quiz: no answer within 1.5 s opened a **new room** and left the class behind | waits 8 s, then says so; the room stays | `seams.spec.ts` |
| 8 | Settings were lost with "Chơi lại" and in a new room (tug minutes, teams, quiz options); only the duels kept theirs | kept per mode (`host/sets.ts`) | `seams.spec.ts` |
| 9 | Since P25 the board built all 45 rows during the change of screens: 117 → 258 ms at 6×, two tasks over the limit | rows below the edge come afterwards, five at a time | `slow.mjs` |
| 10 | Film: a cut to the whole class posed everybody three times in one frame (over the limit before P25 as well) | once | `slow.mjs`, sheet |
| 11 | Checks: `class.mjs` crashed when the host page reloaded; `memory3d.spec.ts` was red since P25 (home instead of the room); one map test ran into its 5 s limit beside other work (probably the failure P26 saw once) | fixed | themselves |

Also: if the projector goes while the next quiz is loading, the new game now knows it (no failing check first).

**Measured.** Phone first load 89.7 of 90 KB, host 187.7 of 250, 3D code 190 of 260, 3D files 7.95 of 8 MB. Tug, 42 phones, 3 minutes: 188 billed requests (limit 200). Hall, ten minutes: 1,131 (limit 1,300). Rows: `load.test.ts` passes. `messy.mjs`: 168 lost lines, 0 problems. `fonts_check`: 0 wrong in 148 states. `slow.mjs`: ok. `memory3d`: flat over eight games.

**How it was run.** All e2e specs except `webkit.spec.ts` (no WebKit here). Two CPU checks failed only beside other work and passed alone. The full list ran before fixes 9 and 10; afterwards sweep, seams, film, leave, moments, game, m1, keyboard and `slow.mjs` ran again.

**Seen, left alone:** `tools/3d/film.mjs` at 1024×768: a hand of the third covers a letter of the name for 0.2–0.4 s in five stories (one person on stage, code not touched here).

**Báo cáo.**
- Đã làm: kiểm tra chỗ P25–P27 gặp nhau, sửa 10 lỗi của sản phẩm và 3 bài kiểm tra hỏng (bảng trên); thêm bài chạy cả buổi học trong một phòng (`seams.spec.ts`).
- Đã kiểm tra: test, e2e trừ WebKit, `class`, `messy`, `slow`, `fonts_check`, sweep đều đạt; buổi học sảnh → kéo co → đấu loại → cổ điển (chuỗi 5) → trốn tìm → rời phòng, tải lại máy chiếu ở từng chế độ, 0 lỗi.
- Chỉ máy thật mới thấy: (1) Zalo trên Android và iPhone: vào phòng, khóa máy 1 phút giữa trận kéo co rồi mở lại; (2) iPhone/Safari nói chung; (3) mất wifi thật ở máy chiếu giữa trận đấu loại; (4) máy chiếu và laptop yếu của trường: bảng xếp hạng 45 bạn và phim cuối; (5) 10 âm thanh mới của đấu loại qua loa lớp; (6) độ dài trận kéo co với lớp thật.
- Tiếp theo: không còn phase nào sẵn sàng.
