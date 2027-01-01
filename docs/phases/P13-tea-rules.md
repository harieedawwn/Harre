Status: CLAIMED 2027-01-01T06:46Z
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
- [ ] tests: every row of tea.md, tie on cups, tie on tips, missing player and return, room from the version before, orders at the last second, kick, lock, late join
- [ ] secrecy test; `class.mjs tea` with 42 phones: 0 problems, numbers written down
- [ ] e2e: 4 teams, draw → names → match → tree → champion → "Chơi gì tiếp?"
- [ ] phone JS of the first load ≤ 90 KB; `docs/spec/protocol.md` true; `scripts/check.sh`; 1 sheet at most

## Not now
- 3D, cutscene, polish of any screen

## Log
