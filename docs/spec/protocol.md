# Room protocol (source of truth: packages/core/src/protocol.ts must match this)

JSON messages over one WebSocket per client, shape `{ t: "<type>", ... }`. Unknown/invalid messages are ignored (zod-validated in the DO). Times are server epoch ms unless named `elapsed`.

## Identity
- Host: `hostKey` (128-bit random, from `POST /api/rooms`), kept by the page, its tab and the browser (`apps/web/src/host/room.ts`). Host may reconnect any time until the room is closed.
- Player: `{t:"join", name, token?, avatar?, last?}` → `{t:"welcome", playerId, token, snapshot}`. Token (128-bit) stored in localStorage, sessionStorage AND the URL hash (`#<code>.<token>`), because Zalo can wipe storage. Rejoin with token restores name, team, score, streak, and the current question state (already answered → locked screen).
- Names: NFC, trim, collapse spaces, 1–20 chars, strip control chars; duplicates get " 2", " 3". Host can kick (kicked token is banned for the room).
- Avatar: 8-character code (art-kit.md). The server gives a random one, or keeps `avatar` from `join`; `{t:"setAvatar", avatar}` changes it in the lobby and changes nothing else. It is in every host view's `players` and in the player's `me`.
- Room cap 200 players. `lockRoom` blocks new joins (rejoin with token still allowed). Late join allowed by default: enters with 0 points at the next question.

## Leaving (core `modes/host.ts`, the same for every mode)
- **Opening the site shows home.** Only a reload of the same tab (sessionStorage + navigation type) goes straight back into its room. Otherwise home asks `GET /api/rooms/<code>` about the room this browser left open and shows one line: back in, or close it. 404 = forgotten without a word.
- **Closing**: `{t:"end"}` or `POST /api/rooms/<code>/end {hostKey}`; the projector always uses HTTP, and sends it later when there is no network. The room is `shut`: every view carries `shut: true`, commands and `switch` do nothing, `GET /api/rooms/<code>` and a host socket get 404, the code is free again. This is not the phase `ended`, after which the same room can play on.
- **Projector away**: when the last host socket goes, the state gets `away {at, endAt}` and phones `away: true` (shown after 2.5 s, so a reload is not seen). Closed page (close code 1000, 1001, 1005): the room shuts after 60 s. Lost line (any other code, also 4000 from a client that gave up, or a server restart): after 10 min. One storage alarm. Coming back clears it.
- **Clocks meanwhile**: classic, team and race stand still (`Mode.shift`): nobody can read the question, so nothing opens, closes or is revealed, also when everybody has answered; answers that arrive count with the time at which the projector left; on return all deadlines move by the time away. A mode without `shift` goes on without a projector (tools; tug and cup decide for themselves).
- **A player leaves**: `{t:"quit"}` → removed like a kick but not banned, socket closed, the phone forgets its token. Coming back means a new player with 0 points.

## Clock and fairness
- Clock sync: 3 `{t:"sync", c}` → `{t:"sync", c, s}` at join, 1 before each question. offset = s − (c + rtt/2), keep the sample with the smallest rtt of the last 5. Store per-player rtt on the server too.
- Question flow: `intro` (question visible on projector; phones show the letter pads only (no prompt or choice text), disabled) → `open` with `openAt`, `closesAt`. Phones enable pads at `openAt` in their corrected clock and stop them at `closesAt`, whatever the line does (not while the projector is away: no clock runs then). A new question is a new screen on the phone (`Game` is keyed by game and `qi`): number, picks, typed text and rings of the last one are gone in its first picture, also under a ×N card.
- Answer: `{t:"answer", qid, value, elapsed}` where `elapsed` = phone-measured ms from pads enabled to tap (performance.now). Server: `serverElapsed = recvAt − openAt`; accepted elapsed = clamp(elapsed, max(0, serverElapsed − rtt − 300), serverElapsed). Late if recvAt > closesAt + min(1500, 500 + rtt/2). One answer per question, final. Server acks `{t:"locked", qid, elapsed, sig}` (a receipt, see "Saving"); the phone shows its locked screen immediately on tap (optimistic) and only reverts if the server rejects.
- **Pause** (`pause{on}`, the same in every mode with a clock: classic, team, tug, race, cup, tea, and hide-and-seek while hiding or seeking): views carry `pausedAt` (server ms, null or absent = running). While it is set there is no alarm, no step moves on by itself, answers are refused as `closed`; `next` and a tick do nothing, `endQuestion` and `skip` go on first. At the end every time in the state moves on by the length of the pause, so points are those without it. It is saved state: a projector that reloads or goes away, or an object that slept, finds it again. Clients count with `pausedAt ?? now`. Steps that wait for the host have nothing to pause.
- Question closes when everyone connected has answered or at `closesAt` (alarm), or on host `endQuestion`.

## Secrecy ("cúi xuống chốt, ngẩng lên hóng")
- Question payloads to anyone contain `{qid, type, prompt, media, choices:[{id,text}], timeMs}` and never correctness. `reveal` carries `correct` and the answer distribution.
- Phones get no right/wrong at reveal. They show "look at the board". Personal result `{t:"you", correct, points, total, rank, streak}` is sent when the host advances to `board` (setting `phoneResult: "atBoard" | "never"`, default atBoard).
- Scores and team scores in host views stay at their old values through `closed` and move at `reveal`.
- The host receives answered counts only (`{t:"progress", answered, connected}`, throttled to 4/s).
- Class guess `{t:"guess", qid, band: 0–4}` after answering, until reveal: kept secret like answers; `reveal.guess = {avg, real, n}` in %.

## Classic phases (reducer in core/modes/classic)
`lobby → boost? → intro → open → closed → reveal → explain? → board → (next question) … → podium → awards → ended`
- `boost` only before a scored question worth ×2, ×3 or ×4, in every quiz mode but tug and race: 3.0 s (`BOOST_MS`, storage alarm), then `intro`; host `next` goes to `intro` at once, `skip` drops the question. Views carry `boost {x, at}` (`at` = server ms when it began, so a reload lands in the right place) and `question: null`. A player's view has `boosts`, the cards the quiz uses at all, in the lobby only (to fetch pictures early). The host view also has `nextBoost` (2, 3, 4 or null) from the screen before, so the projector can prepare the card.
- `explain` only if the question has `explain`; the projector flips to it, host advances.
- `board`: leaderboard top 5 + biggest climbers, everybody else in `rest` (the projector scrolls). A row has `streak` and `was` (right answers in a row now and before this question) when one of them is ≥ 3: the flame; `settings.hideBoardLast` (0, 3, 4 or 5) hides it for the last questions, never more than half the quiz. While hidden: `board {hidden: true}` without rows, no `leadChange` moment, `you.rank: null`. An old `hideBoardBeforeFinal: true` reads as 3.
- `podium`: the film, then the prints of the first three. `awards`: the host opens the ranking (`next`), fun titles computed from stats (fastest average, longest streak, biggest comeback, most accurate). Titles' text comes from vi.json.
`HostView.moment` at `board` and up to 6 `awards`: rules in modes.md.
Host commands: `switch{mode, quizId?, settings?, roster?, teams?}` (between games only; `quizId` "sample" = the built-in quiz; unknown quiz → `error noQuiz`; roster and teams: modes.md), `told` (podium: phones may say their place), `start`, `next`, `endQuestion`, `skip`, `lockRoom{on}`, `kick{playerId}`, `settings{…}`, `end`.

## Scoring defaults (all configurable per game)
- Standard question: correct → round(1000 × (1 − (elapsed/timeMs)/2)); wrong/none → 0. `points: "double"` ×2, `"triple"` ×3, `"quadruple"` ×4, `"none"` 0 (info/poll-like).
- Streak: from the 3rd consecutive correct, +100 per extra step, cap +500. A wrong or missed answer resets.
- Checkboxes: all-or-nothing by default; `partial` setting gives points × (correctPicked − wrongPicked)/correctTotal, floor 0.
- Type answer: match after normalize (NFC, lowercase, trim, collapse spaces, strip trailing punctuation); `ignoreDiacritics` setting (default off) also strips Vietnamese marks; question may list several accepted answers.

## Durable Object rules
- Storage keys: `state` (JSON without the quiz), `quiz` (once per game), `meta` (host key hash, receipt secret). Rebuilt in the constructor inside `blockConcurrencyWhile`, then the reducer gets `wake`.
- `switch` clears `soft` on every socket: answers of the last game must not come back after a sleep.
- Waking up, `presence` and alarms are not activity: a room expires 2 h after somebody last did something.
- Socket identity via `serializeAttachment({role, playerId, soft?})`; recover sockets with `getWebSockets()` after wake.
- One storage alarm for real deadlines; an earlier alarm that is already set is left alone. No setTimeout/setInterval.
- `setWebSocketAutoResponse(new WebSocketRequestResponsePair("p","q"))` for keepalive; clients ping every 20 s (not when a frame came within the last 5 s) and in the moments listed under "Lost connections".
- Per-socket rate limit 10 msgs/s (host 40/s); text fields capped (answers 80 chars, wall posts 140).

### Saving (every key put and every setAlarm is one billed row)
- A reducer step returns `persist`: `true` = save now (every phase or question change, commands, late joiners), `false` = nothing to save, `"soft"` = lobby joins, avatar, answers, class guesses.
- Soft data lives in memory and in the player's socket attachment (`Mode.soft`), which survives hibernation and is not billed. It reaches storage with the next transition, when the socket that held it closes, at most every 15 s in the lobby, and once per question after 2.5 s.
- Each save has a number (`rev`, in the stored state); an attachment carries the number it came after. On waking only those newer than the stored state count: anything older is in it already, or was undone since (a hand that was called, a vote of a stopped tournament).
- A server restart loses memory and sockets. `locked` therefore carries a receipt (HMAC over token, qid, value, accepted elapsed). The phone sends it back as `join.last` and the answer is restored with its original time. An open question waits at least 8 s after a restart. In the lobby a phone keeps its own token.
- An answer that got no ack is resent after `welcome`; the normal clock rules apply to it.

### Hall (lobby of every mode; rules in modes.md)
- Phone → `{t:"go", x, z}` (one byte each way over the hall's floor) and `{t:"emote", id}`. They skip the reducer: the DO checks phase, seated and rate, keeps the last place and dance in the socket's attachment (`at`), and forwards `{t:"go", id, x, z}` / `{t:"emote", id, emote}` to host sockets only. No row, no frame to a phone. While seated only `emote clap` passes.
- Limits: one `go` per 0.7 s, one emote per 1.2 s, the last tap wins; after 8 messages a phone sends one per 1.2 s (`Pace`). The DO lets one early message through and drops the rest.
- A host that connects gets `{t:"places", at: {playerId: {x, z, emote?}}}` after its view. The attachment follows a player to a new socket when the old one is still there.
- `{t:"hand", up}` is a reducer step, soft (hand kept in the attachment, saved with the next transition). Host: `hallSit {on}`, `hallCall {playerId}`, `hallBack {playerId?}`, saved at once. Views in the lobby: host `hall {seated, hands, speakers}`; phone `hall {hand, mic}`, only while the class sits.

### Sending
- `{to:"views"}` = phase change: host view at once, each phone its view unless identical to the last one. Joins, leaves and avatar changes only touch the host view, at most 5/s.
- `welcome` and `view` carry `dueIn`: ms until the room moves on by itself, from the real deadline of the mode; left out when the host decides. The shell adds it outside the view, so an unchanged view is still not sent again.
- Host frames carry `slow`, the connected phones whose best round trip is over 400 ms (left out at 0). The projector's menu shows it with its own round trip and the phones that are gone.
- Frames of a phase change wait at the output gate until the row is durable. Measured live from Vietnam (2027-01-01, 56 steps): 101 ms from the press to the phone against 74 ms for a bare round trip, so about 27 ms. Kept: too little to risk a phase that phones have seen and a restart takes back. Order: phones first, then the projector.
- A host update that was held back is announced with `{t:"more", ms}`; the host replies `{t:"flush"}` after `ms`. That replaces a timer or an alarm row in the object.

### Lost connections and limits (apps/web/src/net/socket.ts)
- Reconnect after a random delay: up to 2, 2, 4, 8 s, so that a deploy doesn't bring everyone back in the same second; at once when the page becomes visible or online. Close code 4001 (another tab took over) waits for visibility.
- A dead line often sends no close (a laptop that slept, a phone that changed networks). No sign of life within 2.5 s of a ping, join, answer, vote or hiding spot (4 × the best round trip if that is longer), or 10 s of opening = the client drops the socket and opens a new one; the state comes with `welcome`. Asking again never moves a limit that is running.
- A phone asks ("p", answered without waking the room) only when it has a reason: nothing came 500 ms after `dueIn`; the page became visible or online, or the kind of network changed; a tap in a game on a screen where nothing has come for 3 s. When a step brings no frame although the line is alive (somebody else's duel), it stops asking until a frame comes in time again. While the last view is `reveal`, `explain` or `board` (the room waits for the host, no `dueIn`) and the page is visible, a phone also asks 6 s after the last frame, so a line that dies there is replaced before the host goes on. Cost: at most ~130 billed requests a game of 42 (architecture.md, calculated).
- A line that closes within 5 s after the page became visible died in the dark: the next one opens at once, without the random delay.
- `node tools/lines.mjs` measures how far painted phones are behind the projector on five bad lines (70 s). 2027-01-01: median about 50 ms; dead line at the end of a question 3.4 s; 400 ms round trip p95 264 ms.
- After `welcome` the client also resends a vote or hiding spot that no view has confirmed, if the round is the same. An unacked answer is resent only when the question has the same `openAt`: ids start over with the next game.
- When a socket is refused, the client asks `GET /api/rooms/<code>` once: 404 = no room, 503 = overloaded screen.
- New rooms are refused first (`UsageDO`, 400 a day; 503 `overloaded`). One address (daily hash; IPv6 by /64) makes at most 40 rooms, 120 quizzes and 120 selections an hour, then 429 `slow`. Rooms are counted in the row that is written anyway, the others in memory with one row in ten. When storage refuses writes, a running game goes on from memory.

## Other modes
Each mode = `core/modes/<id>/` with its own phases and messages, sharing join/identity/clock. Rules: modes.md.

### race (its own pace)
People, lobby, podium and awards are the classic engine's; phases `lobby → intro (4 s, on the marks) → open (the run, openAt … closesAt at the latest) → podium → awards → ended`, and `raceAgain` leads back to `lobby`.
- Host view: `cfg {length, shuffle}`, `line` (ids), `ran` (heats per id), `track` (metres), `pausedAt`, `runners[] {id, name, k, done, place, x, low, right, n}` in the order of the lanes, at the end by place (0 before). `k {at, x, v, p, idle, trip, cold}` = the run since the last answer: `runAt(k, now)` in `modes/race/pace.ts` gives place and speed at any time; `done` = server ms of the crossing.
- Player view: `drawn`, `track`, `pausedAt`, `runners[] {id, name, k, done}` while they run, `run {n, right, ask?, was?}` for a runner (as in tug), after `told` `place`, `time` (ms, null = not home) and `top` (three names).
- `{t:"stride", id, k}` to everybody when somebody has answered; nothing else is sent between two answers but the views at a crossing. Phone → `answer` and ← `judged` exactly as in tug (`closed` also while the projector is away). `emote` is forwarded to the projector during the whole game.
- Host → `raceSettings{settings}`, `raceLine{ids}` (lobby; the browser draws), `start`, `pause{on}`, `endQuestion` (ends the race), `raceAgain{ids}` (at the end).
- **Saving** as in tug: answers are soft, one save per 2 s at most, every runner's `k` and deck also in their socket. A crossing is saved at once.
- Clients keep the strides since the last view beside it (`net/strides.ts`), so one that comes while the page still draws is not lost.

### team and what all quiz modes share
- Team and tug (lobby, teams, end) take `teamSettings`, `reshuffle`, `teamEven`, `teamSize{team, by: ±1}` and `teamMove{playerId, team}` in the lobby; the team count of tug stays 2. Phone → `pickTeam{team}` with one device per team or `cfg.self`; `free` in the player view = places nobody has chosen.
- `HostView.watchers` lists the people who only watch; their `PlayerView` has `watch {top}`, `eligible: false` and no question. `held` and `watch` are left out when they say nothing.
- `switch` starts question ids over: a phone drops everything it remembers about the last game when it sees `lobby`.

### cup (duels; rules in modes.md)
Phases `lobby → bracket → wait? → enter → turn? → open ⇄ result → tie? → advance → bracket … → podium → ended`. Views are its own (`CupHostView`, `CupPlayerView`), `players` are all people in the room.
- A question is **one** phase, `open`: `ask {at, ansAt, standAt, ringAt, closesAt}` carries the server time of every step and the projector shows each at its time. So a question costs two saves, and a step no message. `until` = when the phase ends by itself (null = the host).
- A pause sets `pausedAt`; when it ends every time in the state moves on by its length. Clients count with `pausedAt ?? now`. Without a projector the mode stands still the same way (`shift`).
- Host → `cupSettings{settings}`, `cupLine{ids}` and `cupKeep{levels}` (lobby; the browser draws and deals; `levels`: one of `quarter semi final tie` or null per question of `list`), `start`, `next` (bracket, wait = the other one wins, enter, advance), `skip`, `pause{on}`, `cupSwap{out, in}`, `cupHold` (the first bracket waits 2.5 s more for the stage, 15 s at most), `cupStop`, `end`.
- Phone → `answer` with `question.qid` (`d1`, `d2` … never repeated in a room, also after "Dừng đấu"), `back{side}` until `backUntil`; both soft. `emote` is forwarded to the projector during the whole game.
- `own` in the player view = the own points in the last duel this phone fought, once that is over (byes do not count); null before.
- A fighter's phone gets `question {qid, n}` (pads only), `openAt` = pads on, `ringAt`, `closesAt`; accepted from 0.25 s before `openAt`; in the result of a deciding question `ms`, the own time. The letters are places: `a` is what stands first this time. Everybody else gets phase `duel` from the first question to the last: with `all` on the same `question` and times and, in the result, `right` about the own answer; with it off a new frame only when a score moves.
- `duel.fans` = ids per side, `duel.ties` = which deciding question (0 = none). `sent` = which fighter has locked (an answer of the class sends the host nothing). Only in `result`: `result {correct, picks, right, gain, tie, crowd}`; `tie {ms, win}` after a deciding question (`win` null = another one), `crowd {n, right}` when somebody of the class has answered.
- `list` (host, lobby only): per usable question `k` (stays with it when the quiz is edited), `prompt`, `picture`, `points`, `secs`, `ring`, `mark` (of the quiz), `level` (now). Never which answer is right.

### tea (two bubble tea shops; rules in tea.md)
Phases `lobby → setup → tree → enter → open → closing → count → (enter → open → closing → count: the decider) → tree … → podium → ended`. Views are its own (`TeaHostView`, `TeaPlayerView`), `players` are all people in the room. Every number is in `core/modes/tea/rules.ts`, which phones may import at runtime (no zod).
- **Match time.** Every time inside a shop (`sat`, `readyAt`, `jam`, `left.at` …) is ms since `openAt`; a pause or a projector that is away only moves `openAt`. Clients count with `(pausedAt ?? now) − openAt`.
- **Shop** (`TeaShop`): what both shops, the three players and the projector see. `tanks` in portions, 0–3 teas, 4–7 toppings, 8–10 covers. A cup goes `tray → belt → mach → bag` and is gone when given. `{t:"shop", side, shop, did?, no?}` comes after every step of that shop, to the projector and its three players, always whole. In the last 24 s `sold` is null for the projector; `money` is null for everybody until `count`.
- **By hand**: phone → `{t:"tea", n, do}`, `n` from 1 up in every match (`did` of the view + 1). `do.a`: `plug {tank}` (kho), `pour {tea}` `cup {tea, top, cov}` `trash {tea, top?, cov?}` (pha), `pack {cup}` `give {cup, guest}` (giao). The phone shows it at once; the room answers with `shop`, `did` = the last one it has dealt with, `no` = why that one was refused, and then the shop in the frame is the truth. An `n` that was dealt with already changes nothing, so after `welcome` a phone sends again what is above `did`. A portion leaves its tank when the cup is finished or thrown away: in between the phone counts the cup in its hand itself. A tray holds three: `cup` with a full tray is refused (`busy`), so the phone keeps the finished cup in the hand until the lever has sent the tray.
- **Gates** (pump, lever, packing button): the question is `run.ask`, already on the phone; it is shown when the handle is pulled. Phone → `answer {qid: String(ask.n), value, elapsed}` ← `judged` as in tug, then `shop` with what the answer opened or jammed. The room takes the answer for what the station can do at that moment: kho +2 in the tank of the hose, pha the whole tray to the belt, giao the cup in the machine into a bag. Nothing to open → `rejected` `stale` `early` `closed` `invalid`; the question stays.
- **Class**: `guest {bar, free, order, drink}`. Right answers fill `bar` (`judged.bar`), then `{t:"teaOrder", shop, tea, top, cov}` → a view with `order`, or `rejected {qid: "order", reason: "cap"}` (no place; the bar stays full). `free` is what this phone may take: a place kept for others is not counted. `turn` true = one is kept for this pupil. Changes come as `{t:"free", free, turn?}`, at most one a second, `turn` at once. `order.sat` null = not at the counter yet. Served: a view with `drink` (`n` counts them) and an empty bar. Not served at the gong: the bar is full again. `emote` is forwarded to the projector during the whole game; here its id may also be `turn` (round to the class or back), dropped in every other mode.
- **End**: `team.cups` = sold in all matches together, null before `podium`.
- **Setup**: phone → `teaSeat{station}` (first one has it), `teaName{name}` (any of the three, last one counts; refused → `rejected {qid: "name"}` with `invalid` (bad words), `dup` (another shop has it) or `closed`; a station somebody has → `rejected {qid: "seat", reason: "dup"}`). A name `"#7"` is `tea.safe.7` of vi.json (`safeName`). What is missing at the end comes by chance.
- Host → `teaSettings{settings}`, `teaTeams{teams}` (lobby; the browser draws), `start`, `next` (setup, tree, enter, closing, count), `teaRename{team}` (in `setup` and `tree`), `pause{on}`, `endQuestion` (ends the match now), `teaStop`, `end`.
- **Nobody ticks.** Only the end of a phase is an alarm. The steps of a helper (`help`) wait for the next message of the shop, or the host is asked with `more`. All of it is soft: saved at most every 2 s (`saveMs`), the projector's own look every 4 s keeps the object awake, so a restart costs at most 2 s, which the phones send again.
- **Secrecy**: as in tug; `key` only after the answer. A phone hears only of its own shop, never of the other one's counts or who has won.

### tug (its own pace)
Lobby, teams and end are the team battle's; phases `lobby → intro (3 s, "ready") → open (the match, openAt … closesAt) → podium → awards → ended`.
- Host view: team view + `minutes`, `pos` −100…100 (**negative = left team, index 0, is ahead**), `right` [left, right], `winner` 0, 1, `"draw"` or null. Host → `tugSettings{minutes}` (lobby), `pause{on}`, `endQuestion` (ends the match).
- Player view: team view + `pos`, `winner`, `run {n, right, ask?, was?}`. `ask` = the current question in full `{n, type, prompt, media, choices, ahead?}` with letters shuffled for this player (`ahead` = pictures of the question after it); it already comes in `intro`. `was` = the last result, for a phone that lost its line before the result came.
- Phone → `answer{qid: String(ask.n), value, elapsed}`, `elapsed` since the question was shown → `{t:"judged", n, ok, key?, right, next}`: the result, the right answer (`key`: `ids`, `accept` or `regions`) only when it was wrong, and the next question, so "Câu tiếp" never waits. Otherwise `rejected`: `stale`, `early` (< 350 ms), `closed` (paused, over), `invalid`.
- `{t:"rope", pos, right}`: to the host at most 5 a second, to phones 1. A held-back one goes with the next answer; after 0.5 s without any the host gets `more`, and drops its `flush` when a rope comes first (`net/socket.ts`).
- **Secrecy**: `key` leaves the server only for a question that player has just answered. These frames carry whole questions and may be larger than 1 KB.
- **Saving**: answers are soft. One save per 2 s at most (`Mode.saveMs`); each player's `run` (deck, place, right, own pull) is also in their socket attachment. `pos` is the sum of all pulls, so waking up restores it exactly. A server restart loses at most the answers since the last save: a phone then goes on with the question the server knows, also from the result of a later one.
- A question on the phone is `play/ask/Ask.tsx`, which knows nothing about the mode.

## As built in P01 (packages/core/src/protocol.ts is the source of truth; deviations from the text above, with reasons)
- Phones get pads only (not in tug and race): `PlayerView.question` keeps qid, type, timeMs, points and one empty-text choice per pad; prompt, choice text, images and info body are projector-only.
- Views instead of per-phase messages: every phase change sends the host `{t:"host", view: HostView}` and each player `{t:"view", view: PlayerView}` (full snapshot, role-specific). `welcome` carries the same PlayerView. Quiz modes put `theme {color, ground}` in both views from the lobby on, resolved by the Worker from the quiz or its id. Reason: one shape for live updates and reconnects; no client-side state machine to drift. `reveal` data lives in `HostView.reveal` (`correct` choice ids, `accept` list, `distribution`, `correctCount`), present only in phases reveal/explain. PlayerView never contains correctness; personal results only via `you` (and `PlayerView.you` from board on).
- Host auth: `GET /ws/<code>?role=host&key=<hostKey>` (checked before the upgrade, SHA-256 compare). Room creation: `POST /api/rooms {quizId? | quiz?, settings?}` → `{code, hostKey, warn}`; no quiz = built-in sample.
- Client `sync` may carry `rtt` (the phone's best measured rtt): the server cannot measure rtt itself from a single sync, and needs it for the elapsed clamp and late grace. Default 200 ms until reported; kept in memory, saved with the next transition.
- Phase timing: `intro → open` is automatic after `settings.introMs` (default 3000, 0 = host only); `open` sets `openAt = now + 400 ms` so slow phones get the message before pads enable; `closed → reveal` is automatic after `settings.closedMs` (default 1500). The question really closes at `closesAt + min(1500, 500 + maxRtt/2)` of connected players so in-grace answers still count; info questions have no open phase (`next` goes to the next question).
- Late joiners get `PlayerView.eligible = false` until the next question; their answers are rejected with `lateJoin`. Answer rejections: `{t:"rejected", qid, reason: closed|stale|late|dup|invalid|lateJoin}` (phone reverts its optimistic lock).
- Errors: `{t:"error", code: locked|full|kicked|ended|started|name|…}`; all but `name` close the socket. Kicked sockets get `{t:"kicked"}` then close.
- Room state holds only the current question's answers plus per-player aggregates (score, streak, best streak, correct, answered, fastest sum, worst rank). No `answers` table: awards need only aggregates.
- Ended rooms still accept sockets (players see the final result) until 2 h after last activity; then the alarm deletes all storage.
- Host messages are rate-limited at 40/s (phones 10/s).
- Settings (all optional in `settings{}`): speed (false = full points for every right answer), guess, phoneResult, hideBoardLast, partial, ignoreDiacritics, lateJoin, introMs, closedMs.

## Songs ("Đoán nhạc", type `song`)
- Times in `core/quiz/song.ts`, T = `timeMs` = length of the cut. `closesAt = openAt + 2T + 2500` (play, 2 s, play, 0.5 s); speed points run over all of it. Nothing is added for slow phones after it: open → reveal in one step at `closesAt`. Everybody has answered, or `endQuestion`: `closed` for 900 ms (0.4 s fade, 0.5 s silence), never past `closesAt`, whatever `closedMs` says, then `reveal`.
- Host view: `question.audio` (path), `nextSong` (path of the next question's cut, so it is there in time). The file: `GET <pack>/audio/<hash>.mp3`, one request each, immutable, projector and editor only. Phone: a question of type `choice` with pads and `timeMs` = 2T + 2500, no path, no name.
- Every quiz mode but classic takes them out at `init` (`modes/host.ts`) and says how many: `songs` in its host view. With nothing else left `start` does nothing. A switch in the same room gives them back.

## As built in P09 (order + pinpoint)
- `PublicQuestion.type` adds `order` and `pinpoint`. `order`: `choices` are the items shuffled, ids a–f by display position; the correct sequence is secret until reveal (`reveal.correct` = letter ids in the right order, `distribution[letter]` = players who placed it right). Phones get empty-text pads. Answer value = all letters in tapped order.
- `pinpoint`: answer value = `"x,y"` (0–1, ≤ 6 decimals). The phone's question keeps `media` (image path) — the only type that does — and fetches `GET <pack>/<file>` (one image, immutable, not the pack). `reveal.regions` and `reveal.taps` (≤ 300) exist only at reveal.
- The per-room shuffle of `order` items is stored in the room state (`question.shown`), set at init from room code + qid.
