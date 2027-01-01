Status: DONE
Needs: none
Touches: apps/web/src/net/**, apps/web/src/play/App.tsx, apps/web/src/play/play.module.css, worker/src/room/**, worker/test/**, tools/messy.mjs, tools/load.mjs, apps/web/e2e/network.spec.ts, apps/web/e2e/weak.spec.ts
Model: Opus 5.6 · high — a bug seen in class and not yet reproduced, in code where every mode depends on being right
Chain: no
Deploy: yes
Read: docs/spec/protocol.md#Saving, docs/spec/protocol.md#Lost connections and limits, docs/spec/architecture.md#Request budget per game

# P08 · Điện thoại theo kịp TV

## Goal
In a class of 42 a pupil said: the TV already shows the next question and the phone still shows the one before; it goes away by itself after a few seconds. Others only feel a small delay. After this phase a phone is never seen behind the TV on a working line, and finds out within about 3 s when its line is dead.

## What is known (check it, don't trust it)
- Commit 7f8216e taught only the **projector** to notice a dead line quickly (`Conn.probe`, called from `host/App.tsx`). A phone still pings every 20 s (`PING_MS`) and waits 6 s (`DEAD_MS`): up to 26 s on an old question. When the page becomes visible again it also waits 6 s before it opens a new line.
- A phone knows by its own clock when something must happen (`openAt`, `closesAt`, the server's grace), but does nothing when the frame does not come.
- `RoomDO.run` saves before it delivers, so the frames of a phase change wait at the output gate until the write is durable. How long that is has never been measured.
- At a ×2 ×3 ×4 card the phone keeps the screen before under the card (`under` in `play/App.tsx`), and the pads of two questions look the same: part of the report may be this and not the network.

## Fixed
- **Reproduce first.** A script with real phone pages: a line that dies without a word at the end of a question, 400 ms round trip with jitter, 2 % loss, a screen switched off and on again, a slow CPU (4×). It prints for every phase change: ms from the projector's frame to the phone's painted screen (median, p95, worst). Those numbers are the "before" of the Log.
- **The phone looks after itself.** When a moment it knows of has passed and nothing came, it probes; no sign of life in 2.5 s = a new line, and the state comes with `welcome`. The same at once when the page becomes visible or the network changes. No fixed fast polling: phones that hear from the room stay silent.
- **What is over is gone.** At the local end of the question the pads stop, whatever the line does. A new question clears everything of the last one in the same frame (ring, typed text, picked order), and one can see that it is new. An older view never replaces a newer one, also when two lines overlap for a moment.
- **Shorter way.** Measure the time at the output gate and the order of sending. When it is worth it, let the frames of a phase change go out without waiting, but only where a lost write can do no harm (say in protocol.md why). Answers, receipts and secrecy stay exactly as safe as they are.
- **The phone's own work.** No task over 50 ms at a phase change at CPU 4×; code and pictures of the next screen are there before it is needed.
- **Something to look at next time.** In the projector's menu one quiet line: its own round trip and how many phones have a slow or lost line now. Data the room already has; no new messages from phones.
- Limits of the free plan hold: the budgets in architecture.md, checked with `tools/class.mjs`. Text of the phone in plain Vietnamese, no new explanations on its screen.
- You may look at how others do it (reconnecting sockets, state sync in game servers; at most 6 web calls). Take ideas, or code with an MIT-like licence that you name in CREDITS. No new dependency on the phone.
- **Better or unchanged.** What the table does not show to be better is taken out again.

## Done when
- [x] table before / after for the five conditions above; on the 400 ms line p95 of "phone behind projector" ≤ one round trip + 150 ms; dead line at the end of a question: the right screen within 4 s
- [x] a test that fails on the old code: silent death of a phone's line, then the next question
- [x] no answer lost, doubled or late because of it (`tools/messy.mjs`), secrecy test, `tools/class.mjs` within the budgets
- [x] phone JS ≤ 90 KB; protocol.md says what is true now; `scripts/check.sh`; at most 1 sheet

## Not now
- other servers, WebRTC, a service worker, changes to the look of the phone

## Log
2027-01-01, Opus 5.6. Sheets opened: 1.

ms from the projector's frame to the painted phone, median / p95 / worst (`node tools/lines.mjs`, 3 phones, 81 samples a line):

| line | before | after |
|---|---|---|
| dead at the end of a question | 1507 / 19822 / 22011 | 49 / 3298 / 3350 |
| 400 ms round trip | 212 / 252 / 272 | 227 / 264 / 295 |
| 2 % loss | 55 / 324 / 341 | 54 / 80 / 347 (chance: nothing changed here) |
| screen off and on | 52 / 6670 / 7703 | 50 / 433 / 451 |
| CPU 4× | 42 / 92 / 113, 3 tasks over 50 ms | 44 / 59 / 105, none (2 runs alone; 1 task of 71 ms in a run beside four other rooms) |

- Cause: the silent death of a line. On a line that works, however bad, a phone was never more than a round trip behind, and no older screen ever replaced a newer one (0 in all runs), so nothing was built for that.
- Changed: `net/socket.ts` (asks when `dueIn` has passed, page visible, network changed, or a tap on a still screen; 2.5 s limit), `RoomDO` (`dueIn`, `slow`), `play/App.tsx` (pads stop at `closesAt`; every question a new screen, also under the card; result of a question that ended on a dead line; both faces and lazy parts prepared in the lobby: result picture 340 → 12 ms), score without `toLocaleString` (it took 78 ms at the first result), menu line.
- Outside Touches, because "Fixed" asks for it: `cup/Cup.tsx` (pads stop), `host/App.tsx`, `host/shell/Menu.tsx` and its css, `vi.json`, `protocol.ts`, `load.test.ts`; `tools/lines.mjs` is new.
- Output gate: about 27 ms live (one room, 56 steps). Left as it is; reason in protocol.md.
- `network.spec.ts`: the two new tests fail on the old socket (14.9 s instead of 3.1 s) and pass now. `messy.mjs`: 0 problems, 11 of 228 answers missed (old code 35, drops are random); it had counted with 8 s questions that the quiz rounds to 10. `class.mjs`: tug 188 of 200 billed requests, hall 1131 of 1300; a duel of 12 questions adds 8 "p" from 10 phones.
- Not new, seen on the old code too: `class.mjs tug` expects another place of the rope; `tug.spec.ts:111` reads the projector's "q" as JSON (passes when "q" is left out); `cpu.spec.ts` at 6× is over its 100 ms on this computer. `class.mjs cup` failed once beside two other heavy jobs and passed alone.
- Gotcha: with `autocrlf` two core tests find no examples in quiz-format.md and ai-guide.md (they look for LF); both are LF in this checkout now.
- Not tried: real phones, Zalo. In the "screen" line the page's timers went on in the dark; a phone that freezes them asks when it lights up and needs about 3 s. A line that dies at reveal or board is found by a tap or within 23 s.

Báo cáo: Đã làm: điện thoại tự phát hiện mạng chết và vào lại đúng câu sau khoảng 3 giây (trước tới 22 giây); nút trả lời tắt đúng lúc hết giờ; câu mới là màn hình mới; menu máy chiếu có dòng tình trạng mạng. Đã kiểm tra: bảng đo ở trên, network.spec, messy, class, check.sh, bản live 2cffe78. Chưa thử: điện thoại thật, Zalo. Cậu cần làm: thử một tiết với lớp. Tiếp theo: P09 · Sonnet 5.6 · medium (song song với P10, P11, P12).
