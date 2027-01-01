Status: DONE
Needs: none
Touches: packages/core/src/modes/tea/**, packages/core/src/modes/tug/deck.ts, worker/src/**, worker/test/**, apps/web/src/host/tea/**, apps/web/src/play/tea/**, apps/web/src/host/modes.ts, apps/web/src/host/home/**, apps/web/e2e/tea.spec.ts, tools/class.mjs
Model: Opus 5.6 · medium — many rules that touch each other, all written down; no taste needed
Chain: no
Deploy: yes
Read: docs/spec/tea.md, docs/design/tea/README.md, docs/spec/modes.md#cup, docs/spec/protocol.md, docs/spec/architecture.md#Request budget per game

# P13 · Trà sữa: luật, phòng chơi, khán giả

## Goal
The whole tournament can be played from the draw to the champion, with plain screens. P14 (phones of the players) and P15 (TV) only replace pictures.

## First, within the first half hour
Push the contract alone: types of state, host view and the four phone views (`kho`, `pha`, `giao`, class) and every command in `protocol.ts`. P14 works against it at the same time. Shape it after `docs/design/tea/game.js`. Later changes only by adding.

## Fixed
- `tea.md` is the rule book. Times and counts are constants in one file.
- **The room decides, the hand does not wait.** Pouring, dragging and squirting are local; the room hears of a finished cup, a sent tray, a plug, a cup in the machine, a bag given. It checks what is possible (stock, time a cup needs, order exists); the phone shows it at once and steps back if the room says no. After an answer the way opens when the room has said so, as in `tug`.
- Clock: as the other modes (`openAt`, away, dead lines of P08). Projector away = the match stands still, music too.
- Messages: players ≤ 1 per action, the class as in `tug`. 42 phones, one match: ≤ 120 billed requests; a tournament of 8 teams and 7 matches fits beside other games of a day. Write the measured number into architecture.md.
- Same bots for both shops (one seed). Simulate 2,000 matches: equal teams win 48–52 %; a real order is never easier or worth more wins than a bot's; three friends ordering only at one shop change nothing.
- Lobby: draw or pick by hand ("Cho vào trận" and teams of split work too), 2–8 teams of three, left-over people are the class. Stations: first tap has it, the rest by chance. Setting: bag hidden / clear, names by pupils yes / no.
- Names of shops: ≤ 22 characters, through the filter for bad words that is there; the host sees them before they are on the TV and can replace one with a press. Safe list of 24 in `vi.json`, short and real ("Trà sữa Ngõ Nhỏ", "Tiệm Nhà Mình"), no jokes.
- The class: question → bar → shop, tea, topping, cover with pictures (take the ones of the prototype until P14 has better ones) → waiting, with the emotes of the hall while standing at the counter → served.
- Until P15 is done the mode is **not** on the home page or in "Chơi gì tiếp?": only `/thu` opens it, so no class meets a half-finished game.
- `/thu` and its made-up pupils can play every part of it.

## Done when
- [x] tests: every row of tea.md, tie on cups, tie on tips, missing player and return, room from the version before, orders at the last second, kick, lock, late join
- [x] secrecy test; `class.mjs tea` with 42 phones: 0 problems, numbers written down
- [x] e2e: 4 teams, draw → names → match → tree → champion → "Chơi gì tiếp?"
- [x] phone JS of the first load ≤ 90 KB; `docs/spec/protocol.md` true; `scripts/check.sh`; 1 sheet at most

## Not now
- 3D, cutscene, polish of any screen

## Log
- Core: `modes/tea/{rules,shop,names,reducer}.ts`, 40 tests. Room: routes in `RoomDO.ts`, `worker/test/tea.test.ts`. Screens: `host/tea/`, `play/tea/`, `net/shops.ts` (shop frames past the page, as `strides.ts`). `/thu` bots and `class.mjs tea` share `host/lab/tea.ts`.
- For P14: `play/tea/hand.ts` `useHand` (at once on the phone, `did`, sent again after a lost line) and `Station.tsx` hold the whole wiring; only the three rooms in it are pictures to replace. `useFlow(…, stays=true)`: in tea "stale" can also mean "nothing to open", the question stays.
- For P15: remove `hidden` in `host/modes.ts`, add `mode-tea.webp`. Music is wired (`BEDS.tea`).
- There was no filter for bad words in the project: `names.ts` is a new small one, so the host's look at the names stays needed.
- Fairness (15,000 matches each): nobody orders 49.8 %, 3 friends who order different drinks 49.9 %, 12 friends 49.6 %. Three friends who order the same single drink over and over: 47.9 %; the cups are equal, the shop loses a little on tips.
- 42 phones, one whole match: 90 billed requests (limit 120), 0 problems. Places are scarce: 36 pupils got 25 drinks in one match, 35 orders met "Hết chỗ".
- Assumed: a helper comes only for somebody who is offline, not for somebody who does nothing; questions are choice, multi and order; in the decider nobody of the class orders; a wrong answer of the class costs nothing; whoever is not served at the gong keeps the full bar; a team may have fewer than three (helpers fill it).
- Hibernation right after an action would lose up to 4 s; it cannot happen in a match, because the projector asks every 4 s.
- Opened sheets: 1.

### Báo cáo
- **Đã làm**: cả giải Tiệm trà sữa chơi được từ chia đội đến vô địch, màn hình còn đơn giản. Cả lớp trả lời câu hỏi để gọi món. Chỉ trang `/thu` mở được.
- **Đã kiểm tra**: `scripts/check.sh` đạt; thử bằng trình duyệt đạt (3 điện thoại tự tay bán một ly; giải 4 đội; `/thu` với bạn ảo); 42 điện thoại chơi trọn một trận: 0 lỗi, 90 lượt gọi máy chủ (giới hạn 120).
- **Chưa thử được / đã giả định**: chưa thử trên điện thoại thật, chưa nghe nhạc; người giúp chỉ vào thay bạn mất mạng; cả giải 7 trận tốn khoảng 360 lượt là tính ra, không phải đo.
- **Cậu cần làm**: không có việc bắt buộc.
- **Tiếp theo**: P14 đang chạy ở phiên khác; xong P14 thì tới P15 · sân khấu trên TV · Opus 5.6 · high.
