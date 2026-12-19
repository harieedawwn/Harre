# Room protocol (source of truth: packages/core/src/protocol.ts must match this)

JSON messages over one WebSocket per client, shape `{ t: "<type>", ... }`. Unknown/invalid messages are ignored (zod-validated in the DO). Times are server epoch ms unless named `elapsed`.

## Identity
- Host: `hostKey` (128-bit random, from `POST /api/rooms`), kept in host localStorage. Host may reconnect any time.
- Player: `{t:"join", name, token?}` → `{t:"welcome", playerId, token, snapshot}`. Token (128-bit) stored in localStorage, sessionStorage AND the URL hash (`#<code>.<token>`), because Zalo can wipe storage. Rejoin with token restores name, team, score, streak, and the current question state (already answered → locked screen).
- Names: NFC, trim, collapse spaces, 1–20 chars, strip control chars; duplicates get " 2", " 3". Host can kick (kicked token is banned for the room).
- Room cap 80 players. `lockRoom` blocks new joins (rejoin with token still allowed). Late join allowed by default: enters with 0 points at the next question.

## Clock and fairness
- Clock sync: 3 `{t:"sync", c}` → `{t:"sync", c, s}` at join, 1 before each question. offset = s − (c + rtt/2), keep the sample with the smallest rtt of the last 5. Store per-player rtt on the server too.
- Question flow: `intro` (question visible on projector; phones show the prompt, pads disabled) → `open` with `openAt`, `closesAt`. Phones enable pads at `openAt` in their corrected clock.
- Answer: `{t:"answer", qid, value, elapsed}` where `elapsed` = phone-measured ms from pads enabled to tap (performance.now). Server: `serverElapsed = recvAt − openAt`; accepted elapsed = clamp(elapsed, max(0, serverElapsed − rtt − 300), serverElapsed). Late if recvAt > closesAt + min(1500, 500 + rtt/2). One answer per question, final. Server acks `{t:"locked", qid}`; the phone shows its locked screen immediately on tap (optimistic) and only reverts if the server rejects.
- Question closes when everyone connected has answered or at `closesAt` (alarm), or on host `endQuestion`.

## Secrecy ("cúi xuống chốt, ngẩng lên hóng")
- Question payloads to anyone contain `{qid, type, prompt, media, choices:[{id,text}], timeMs}` and never correctness. `reveal` carries `correct` and the answer distribution.
- Phones get no right/wrong at reveal. They show "look at the board". Personal result `{t:"you", correct, points, total, rank, streak}` is sent when the host advances to `board` (setting `phoneResult: "atBoard" | "never"`, default atBoard).
- The host receives answered counts only (`{t:"progress", answered, connected}`, throttled to 4/s).

## Classic phases (reducer in core/modes/classic)
`lobby → intro → open → closed → reveal → explain? → board → (next question) … → podium → awards → ended`
- `explain` only if the question has `explain`; the projector flips to it, host advances.
- `board`: leaderboard top 5 + biggest climbers; `settings.hideBoardBeforeFinal` hides it for the last 3 questions (Kahoot-style suspense).
- `podium`: top 3 reveal 3rd → 2nd → 1st. `awards`: host toggles fun titles computed from stats (fastest average, longest streak, biggest comeback, most accurate). Titles' text comes from vi.json.
Host commands: `start`, `next`, `endQuestion`, `skip`, `lockRoom{on}`, `kick{playerId}`, `settings{…}`, `end`.

## Scoring defaults (all configurable per game)
- Standard question: correct → round(1000 × (1 − (elapsed/timeMs)/2)); wrong/none → 0. `points: "double"` ×2, `"none"` 0 (info/poll-like).
- Streak: from the 3rd consecutive correct, +100 per extra step, cap +500. A wrong or missed answer resets.
- Checkboxes: all-or-nothing by default; `partial` setting gives points × (correctPicked − wrongPicked)/correctTotal, floor 0.
- Type answer: match after normalize (NFC, lowercase, trim, collapse spaces, strip trailing punctuation); `ignoreDiacritics` setting (default off) also strips Vietnamese marks; question may list several accepted answers.

## Durable Object rules
- Room state = one JSON row (`state`) + table `answers(qid, playerId, value, elapsed, points)`; written on every transition. Rebuilt in the constructor inside `blockConcurrencyWhile`.
- Socket identity via `serializeAttachment({role, playerId})`; recover sockets with `getWebSockets()` after wake.
- Timers only via `ctx.storage.setAlarm(nextDeadline)`. No setTimeout/setInterval.
- `setWebSocketAutoResponse(new WebSocketRequestResponsePair("p","q"))` for keepalive; clients ping every 20 s and reconnect with backoff (0.5, 1, 2, 4, max 8 s) when 2 pings get no answer or on `visibilitychange` back to visible.
- Per-socket rate limit 10 msgs/s; text fields capped (answers 80 chars, wall posts 140).

## Other modes
Each mode = `core/modes/<id>/` with its own phases and messages, sharing join/identity/clock. Planned: `picker` (hide-and-seek, P05), `team` (team scoring incl. one phone per team), `poll`, `wall`, `tug`, `tournament`. Specs are written into the mode's phase file when it is planned.
