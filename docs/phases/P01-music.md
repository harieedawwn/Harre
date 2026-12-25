Status: DONE
Needs: none
Touches: apps/web/src/sound/**, apps/web/src/host/music/**, apps/web/src/host/App.tsx, apps/web/src/host/shell/**, apps/web/src/text/vi.json, apps/web/e2e/**, docs/spec/sound.md, docs/spec/architecture.md, assets/CREDITS.md
Model: Opus 5.6 · low — files, cuts and order are done and tested; this is wiring plus one small panel
Chain: no
Deploy: yes
Read: docs/spec/sound.md, docs/DESIGN.md

# P01 · Nhạc câu hỏi và nhạc phòng chờ

May run at the same time as P02 (other files).

## Goal
While the class thinks, music carries the seconds and lands its last hit exactly when the time is up. While the class waits, the host's own song plays.

## Ready
- `public/music/*.mp3`: ten countdown tracks made by the user, original files. Never re-encode or process them.
- `sound/music/plan.ts`, pure: which track for which question (`musicFor(seed, index, count, secs)`), where it enters, where pieces overlap, and the gain that evens out the loudness. The order is composed on purpose (one theme is home and returns, others answer it); keep it. All tracks end in the same closing hit, on which every cut is aligned.

## Fixed: question music (projector only)
- Plays in classic, team and race during `open`, for questions of 8 s or more. Not in tug, not in duels (5 s questions; the user wants to think about it later), not on info pages.
- Scheduled on the audio clock from the server's deadline: the closing hit within 40 ms of zero, also after a reload in the middle, a pause because the projector was away, or a tab that slept. `seed` = room code + game number, so a reload keeps the order.
- Pieces overlap with equal-power fades of `CROSS`; `gain` and `ride` by gain nodes only. The whole music bus sits about 9 dB under the reveal sound; question and answer cues duck it lightly. No compressor on it.
- Everybody has answered or the host moves on: the music goes within 0.35 s (a quick low-pass fall and out), no closing hit. At zero the hit rings on under the closing cues, 10 dB lower within 0.8 s, gone at the reveal.
- `q.last` stays silent when music plays: it already counts down.
- Files are fetched for the coming question only (at most two ahead), decoded before `open`; not loaded in time → no music for this question, never a late start in the middle of a bar. Decoded buffers of old tracks are let go.
- On by default; the panel below has its switch and volume.

## Fixed: the host's own music
- **The host picks audio files from the computer** (one or several, mp3, m4a, ogg, wav). Nothing chosen = nothing plays. Files stay on this computer (IndexedDB, so they survive a reload); never uploaded.
- Plays "Khi nào": Phòng chờ (on), Kéo co, Bảng xếp hạng và kết thúc, Công cụ lớp học. Never together with question music: one fades out (0.6 s) before the other starts, and it goes on where it stopped. It ducks while the class sits and somebody speaks, and during films and rare moments.
- Loudness of a chosen file is measured once and evened gently (gain only, at most ±6 dB, peaks stay under −1 dBTP).
- Play, pause, next, volume, loop on or off (off: the list ends quietly), remove a file.

## Fixed: the panel
- A small button in a lower corner of the projector, next to the strip, never over the QR, the code, answers or names. It opens a small panel above itself: song name and play, volume, loop, "Khi nào", and one line for the question music (switch, volume). Nothing else.
- Untouched for 3 s it closes itself and the button fades to about 30 %; pointer near it, touch or focus brings it back at once. In films and duels it is gone.
- Looks like the rest: solid step of the hue, our icons, our sliders. A quiet moving mark while music plays (transform only, still at low motion). Keyboard and touch work.
- The first sound needs a click: use the existing unlock; no message about it.

## Checks, and how many pictures
Budget: 2 sheets (panel closed, faded, open on lobby, question, board, upright).

## Done when
- [x] tests of `plan.ts`: never the same family twice in a row, last question comes home, pieces close at `secs` for 8–240 s (the manager's one-off check found 0 violations)
- [x] e2e with an offline or recorded audio graph: hit within 40 ms of zero for 10, 20, 30 and 45 s, after a reload at half time, after an early close no hit
- [x] measured on the rendered mix: tracks within 1.5 LU of each other, no peak over −1 dBTP together with the cues
- [x] e2e: pick a file, lobby plays, question music takes over, the board gives it back when "Bảng xếp hạng" is on, reload keeps file and settings, remove
- [x] first load of the host grows by less than 5 KB; music loads only when a room needs it
- [x] sound.md describes both in place; CREDITS names the user's tracks

## Not now
- music in tug and duels made for them, music on phones, streaming services

## Log
Sheets opened: 1 of 2.
- `host/music/` (players, panel; lazy) and `sound/music/{score,loudness,carried}.ts`. `plan.ts` unchanged: its hits were checked against the files.
- Gotcha: `AudioContext.currentTime` runs ahead of the ear and slips when a buffer drops (seen: 66-150 ms while a page loads). Only `getOutputTimestamp`, read afresh, kept the hit in place.
- Gotcha: the music volume is linear, not squared: with the square the sum at full volume peaked at +4.8 dBTP.
- The button and its icons add width to the bar: the room code is 15-17 px on narrow upright screens so that it stays.
- The phone bundle holds all of vi.json: 89.8 of 90 KB. The next phase with new texts has to make room first.

Đã làm: nhạc câu hỏi (thường, đội, đua), nhạc riêng của người dạy, nút và bảng nhỏ ở thanh dưới.
Đã kiểm tra: nốt kết lệch tối đa 11 ms ở 10, 20, 30, 45 giây, sau khi tải lại và sau khi tạm dừng (phòng giả lập); một phòng thật tải lại giữa câu; trả lời xong sớm thì không có nốt kết; các bài lệch nhau 1,2 LU, thấp hơn tiếng mở đáp án 9,1 dB, đỉnh -1,2 dBTP khi mọi âm lượng ở mức cao nhất; chọn, phát, nhường, tải lại, bỏ bài; host tăng 0,5 KB.
Chưa thử được / đã giả định: chưa ai nghe bằng tai; chưa thử Safari, loa Bluetooth hay TV; chỉ thử tệp WAV; số thứ tự nhạc tính cả trang thông tin; phòng chờ của công cụ lớp học tính là "Phòng chờ"; tắt "Âm thanh" thì tắt cả nhạc, bấm Phát thì bật lại; ẩn tab thì nhạc dừng; tệp dài hơn 15 phút không đo độ to, chỉ giảm 3 dB.
