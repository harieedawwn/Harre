# Game modes added in milestone 3
All quiz modes except tug reuse the classic question flow, secrecy, clock, scoring and phone pads (protocol.md). A mode only adds its own state, host view and screens. Rule of the house: you rise by your own answers; nobody is pushed down by someone else.

## Registry
`apps/web/src/host/modes.ts`: one entry per mode `{ id, group: "quiz" | "tool", needsQuiz, load }`; names and descriptions are `mode.<id>.name` / `mode.<id>.desc` in vi.json. Home and the mode chooser render from it. Core registry: `packages/core/src/modes/index.ts`.

## hall · Sảnh lớp
The lobby of every mode with a crowd (classic, race, cup, poll, wall; in the cup the drawn leave it for the line) and a class tool of its own (`mode: "hall"`, only a lobby; "Chơi gì tiếp?" goes on to a quiz or a tool with the same people). Team battle, tug, group splitter and hide-and-seek keep their own lobbies. One place for everybody, watchers included; it survives `switch`.
- Data: `core/modes/hall/map.ts` (floor, steps, stage, block, lamp, seats, microphones, and the picture ↔ floor mapping), `flock.ts` (who stands where and how they get there), `pace.ts` (constants, emotes, the phone's limits), `hall.ts` (`inHall` wraps every mode of the registry with sitting, hands and speakers). What a tap means is in `apps/web/src/host/hall/plan.ts`, shared by the 3D scene (`host/live/hall.ts`) and the flat picture (`host/hall/Flat.tsx`).
- WHEN a pupil taps the picture on the phone THE SYSTEM SHALL walk their figure to the nearest free place. On a step they sit down, on the stage they face the audience, at the lamp and the block they turn to it. A place is taken when somebody sets out for it; whoever stands in the way steps aside and back.
- Emotes: eight dances (go on until the next tap; three or more doing the same within 2.6 m of each other keep time), wave, clap, jump, laugh.
- WHEN the host presses "Cho cả lớp ngồi nghe" THE SYSTEM SHALL seat everybody within 6 s, latecomers at once. Phones show only "Giơ tay" and "Vỗ tay". Raised hands are white names on the figures and buttons for the host, in the order they went up. A press on a name, a figure or a portrait calls up to 4 people to the microphone; "Về chỗ" or a second press sends them back. "Cho cả lớp đứng dậy" sends all back to where they stood.
- The teacher zooms with the wheel, two fingers or + and − (up to 5×, the point under the cursor stays put), drags to move, and a double click or the third button shows everybody. While zoomed in the camera does not follow the class; sitting down, getting up and a new speaker show the whole picture again.
- A hand goes down when its phone leaves. A speaker whose phone goes dark keeps the microphone; a kicked one does not. When a game starts everybody is on their feet.

## tug · Kéo co
One match with a clock (1, 2, 3 or 5 minutes, chosen in the lobby; 3 by default). Everybody answers question after question on their own phone; right answers pull the rope, wrong ones let it go. Two teams, one phone per team works too. Code: `core/modes/tug/{deck,reducer}.ts`.
- **Questions**: each player has all scored questions in an order of their own, with the letters shuffled; info pages and questions without points are left out (a quiz with nothing else plays those). After the last one a new order is drawn: not the one just played, never the same question twice in a row ("Xáo thứ tự câu hỏi" in the lobby, on by default and kept like the minutes; off = everybody in the order of the quiz, again and again). No time limit per question.
- WHEN an answer is right THE SYSTEM SHALL move the rope toward the player's team by `step × late`, `step = STEP / members`, members = phones of that team that are connected, `STEP` = 14. WHEN it is wrong the rope goes the other way by `step × w × late`, for every type, w = 0.6 for the first wrong answer, 0.8 for the second in a row, 1 from the third on (`Run.miss`; a right answer sets it back). No points, ×2, streak or guess.
- `late` (`tugLate` in `protocol.ts`) is 1 until 30 s before the end (20 s in the one-minute match), then rises in a line to 2 at zero, by the match clock (a pause stops it).
- Nothing says so: no word, sign or sound tells that wrong answers cost more, that the end counts double, or who pulls the wrong way. In these last seconds the 3D scene only gets tenser (more lean and tremble, the camera up to 7 % nearer).
- With 3 or more choices tapping at random pulls the own team back. With two choices it does not: half the taps are right, the rest cost 0.75 on average.
- `STEP` comes from the simulations in `tug.test.ts` (3 minutes, an answer every 3–8 s). A class of 2 × 15 whose pupils differ in skill and pace: equal teams mostly play to the end of the clock, 60 % against 80 % right ends after about 1:45, 50 % against 85 % after about a minute, and under 8 % of the matches between equal teams end with |pos| < 5. Where everybody else is 75 % right, the team with one who is always wrong loses at least 95 % (15 a side) and 99 % (4 a side).
- |pos| = 100 wins at once; when the clock ends the side ahead wins, 0 is a draw. The host can stop the clock and end the match.
- The phone shows right or wrong at once, the right answer when it was wrong, and "Câu tiếp". An answer to another question than the current one, or sooner than 0.35 s after it was shown, counts for nothing.
- Starts only when both teams have a connected phone and there is something to ask. Latecomers and people who come back go on at once with their own deck.
- Projector: one picture from "Sẵn sàng" to the winner. Each team leans as hard as its right answers of the last 5 s per head (one every 4 s = full strength); the rope glides.
- Awards: most right answers, best share of right answers (from 5 answers on).
- "Bảng xếp hạng" in the menu of the end: all players by team with right answers, answered and share right, sorted by right answers or by the column head that is pressed. One colour, no places, no comment. The numbers (`TugHostView.tally`) exist from `podium` on; before that every `players[].score` the projector gets is 0. No phone gets them.
- Music: `rope` under the match (`host/music/bed.ts`), fetched whole in the lobby because the server sends no parts of a file; it follows the match clock over a pause or a reload and starts anew after 2:54.

## Teams (team, tug)
- **A team's points (team) are per member who could answer**: the mean over its phones that were online when the question opened or answered it anyway (a miss = 0). One against five, all right on both sides, is a draw. Names without a phone stand in the team and count for nothing.
- Lobby, everyone on their own phone: the host has one panel with the number of teams, − and + per team, "Chia đều", "Xáo lại" (keeps the sizes the host made), and portraits that move by dragging or by press and press. − and + keep the total: the biggest other team gives, the smallest takes, none drops below 1. Sizes the host made are never levelled again, not by the start either.
- `cfg.self` ("Cho học sinh tự đổi đội", off by default): everybody is dealt as usual, and a pupil may enter any place nobody has *chosen* yet; whoever was dealt there takes the place left behind. So sizes never change, and a team is full when all its places are chosen. The host may still move anyone.

## race · Đường đua
Everyone runs toward a finish line; progress 0–100, never backwards.
- WHEN an answer is correct THE SYSTEM SHALL add `step × (0.7 + 0.3 × speed)`, with speed = points before ×2, ×3 or ×4, over 1000, in 0–1 and `step = 100 / max(3, 0.75 × scored questions)`; a boosted question multiplies the whole step, the finish stays at 100; wrong or missed adds 0. Streak adds nothing here.
- Finish order: by question, then by overshoot (exact progress), then by lower total time. The race ends when 3 have finished and the question is over, or after the last question.
- Projector: the 12 leaders as runners in lanes, the rest as a pack with a count; every phone shows its own place and distance.

## cup · Đấu loại (duels)
Two fight on a dark stage, the class watches. Its own flow, not the classic one: no ×2 ×3 ×4, class guess, streaks, board, film or awards. State and phases: `core/modes/cup/reducer.ts`; every length: `timing.ts`.
- **Line.** In the lobby the host draws: "Bốc ngẫu nhiên" fills the line up to an even number of 2–32 (pressed again at that number it draws everybody anew), a press on somebody in the hall adds them, a press in the line sends them back. Drawn portraits fly from the hall into the line; 1st meets 2nd, 3rd meets 4th. An odd line, an empty one, or a quiz with fewer than 5 `choice` questions cannot start, and the bar says why. People brought by a roster (caught list, split) are the line.
- **Tournament.** Duels are shown one after another. With "Đấu tới khi có vô địch" (`champion`, on) winners meet in the next round; if their number is odd, the best loser of the round comes back (score, then total time, whoever was absent last). Off: one round, all winners are honoured. Between duels the bracket shows the next pair large, and the round with its results; it goes on after 5 s, or by hand (`auto`).
- **Duel.** Both get the same questions, unused ones first, then from the start again. Clock 15, 30, 45, **60**, 120 or 180 s from the first question on; a question begun before zero is finished. "Lần lượt" (`turns`): one after the other, different questions, a full clock each; the other one waits.
- **A question.** Question → reading → answers one after another within 0.4 s → answering → result 1.4 s. Reading: 1.2 s + 0.055 s a character, 1.5–6 s, + 1.5 s with a picture, × 0.75, **1** or 1.35 (`pace`). Answers count from the moment they stand; the ring of 3, **5**, 8 or 10 s starts 0.5 s + 0.03 s per character of all answers over 40 later, at most 3 s. A formula counts by the letters one sees. When all who are asked have answered the result comes at once, but never within 0.3 s of the first lock.
- **Points.** Right +1; wrong or too late −1 (`minus`, on; off = 0); below zero is possible. Equal at the end: up to 3 more questions for both, the first difference decides, then the lower total answering time (a miss counts the whole time).
- **Away.** Offline when the duel starts: 20 s, then the other one wins; in the middle: the duel goes on and misses count; kicked in the middle: the other one wins at once. Until a duel begins the host can swap somebody in who is not in this round.
- **Host.** Pause and go on (at any step, all clocks move on), skip a question (no points, not counted among the deciding ones), next, stop (back to the lobby with the same line; asks once more). The settings of the last time are kept in the browser (`harre.cup`).
- **Watchers** back one of the two, changing their mind until the first answers of the duel appear, and cheer with the hall's emotes: small faces above the fighter they back. A right guess is 1 point; the five best stand beside the champion.
- What somebody chose, and who was right, is on no wire before the result; a phone never hears what the other one does.

## guess · Đoán lớp (inside classic, team, race; setting `guess`, default on)
After locking an answer, a phone may tap one of five ranges (0–20 … 80–100%) for "how many of the class are right". WHEN the answer is revealed THE SYSTEM SHALL show the class's average guess next to the real share. No points. Never sent to anyone before reveal.

## Moments and awards
`HostView.moment` at `board`: one at most, rarest first, never the kind of the previous board (`pickMoment` in `classic/fun.ts`).
- Rare (`rare: true`), never on two questions in a row: `close` (the last scored question, first place decided by 1–49 points), `lastUp` (last place climbs ≥ 10), `jump` (from outside the top 10 into the top 3), `solo` (exactly one right, ≥ 8 answered), `noneRight`, `allRight` (≥ 8 answered), `streak` at 5, 8, 12, 16 …
- Common: `leadChange`, `streak` of 3 or 4, `fastest`.
- `close`, `lastUp` and `jump` exist only in the plain quiz; they and `leadChange` never while the board is hidden.
Data `{id, rare?, playerId?, name?, rivalId?, rival?, n?}`; texts `rare.<id>` and `moment.<id>` in vi.json.
On the projector a rare one fills the screen before the board (`host/rare/Rare.tsx`; 2.5 s from the first 3D frame, at most 1.2 s of waiting for it; the primary button or Space goes to the board, not past it). A common one is a line on the board.
Awards in addition to fastest, streak, comeback, accurate: `allAnswered` (no missed question), `guesser` (best class guesses), `lastSprint` (biggest climb in the last question), `calm` (accurate and slow), `pillar` (most points for the team), `hardest` (right on the question fewest got), `steady` (smallest rank swings). At most 6 per game, each person once, spread so different people win. Text `awards.<id>`.

## Accuracy setting
`settings.speed: false` gives full points to every correct answer regardless of time.

## Same room, next game
Host command `{t:"switch", mode, quizId?, settings?}` from lobby, podium, awards or ended: the room keeps code, host key, players, tokens, avatars and bans, and opens the new mode's lobby. Phones follow without rejoining. Scores start fresh. Without an answer within 8 s, or when the quiz is gone, the room stays as it is and the projector says so; it never opens another room by itself.
- The projector remembers the settings of each mode in the browser (`harre.sets`, the duels `harre.cup`) and sends them with `switch` and with a new room. Teams the host brings count more than the remembered device.
- `roster` (ids) says who plays a quiz mode, `teams` their team in the same order. Everybody else, and whoever joins later, **watches**: a watcher is not in `players` at all, so no count, ranking, moment, award, film or wait can include one. Their phone says so and follows the question number; the three leaders appear once the projector has shown them. The next switch has everybody again unless it brings a roster. Tools always have everybody.
- Names typed by the host (picker, split) have no phone. They go along through every switch, stand in the teams of team and tug, and play only in the picker.
- Minimum phones: team, tug and cup 2, the others 1 (`missingPlayers`); the start buttons say how many are missing.
- "Cho vào trận" (`host/roster/Sheet.tsx`) opens from the caught list and from a finished split, whose teams come along.

## The end on the phone
At `podium` a phone keeps still (`held`, no `you`, no winner) until the host sends `told`: when the prints lie still on the table. Without a host the reducer tells after 45 s (`TELL_MS`); `next` and `end` tell at once.

## picker additions
- `seeker: "bot" | "manual"`. Manual: after hiding closes, hidden players are identical pairs of eyes in the dark, one pair each, spaced so each can be clicked at 4:3 with 45 players; slots are shuffled so position doesn't reveal the spot chosen. The host clicks a pair (`{t:"seekPick", slot}`), the seeker runs there with a torch, the eyes go wide, and with the name from the room that person steps into the beam. Until picked, no frame says whose eyes they are.
- Host can type names (one per line, remembered in this browser) for classes with few phones; typed names hide at random spots.
- Two maps, `yard` and `home`, 12 spots each (6–12 in use). Geometry, obstacles and spots live in `core/modes/picker/maps.ts`; routes and speeds in `nav.ts`, shared by the reducer and the 3D world. Phones choose from numbered pictures of the real spots (`/3d/map/<id>-spots.webp`, one sheet per map).
- The seeker's path is a list of stops (`glance search listen fake catch`); `listen` = it sets off, stops halfway and doubles back. The projector replays it from `seekAt`, so a reload lands in the right place.
- Hiding, computer seeker: it draws by itself (`planSeek`), so the host view carries the choices (`hides`) and every character runs to the place its owner chose, again after a change of mind; who has not chosen waits in the yard. While it seeks there is a pair of eyes in every place in use, taken or not.
- Hiding, manual seeker: the choice shows only on its owner's phone and `hides` is null. Everybody waits in the yard; when hiding ends all scatter, the light goes out, and the eyes open one after the other.
- `bag`: everybody caught since the room opened or the host cleared the list, once each, over rounds and other games. It grows when a catch is shown, not before.
- Fairness, durations, sit-out and secrecy stay as they are.
