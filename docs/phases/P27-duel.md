Status: DONE
Needs: none
Touches: packages/core/src/modes/cup/**, packages/core/src/protocol.ts, packages/core/src/modes/{index,types}.ts, worker/src/room/**, apps/web/src/host/cup/**, apps/web/src/host/live/duel.ts, apps/web/src/host/live/scenes.ts, apps/web/src/play/cup/**, apps/web/src/sound/**, apps/web/public/sfx/**, apps/web/public/3d/**, apps/web/src/text/vi.json, apps/web/e2e/**, tools/**, docs/**
Model: Opus 5.6 · medium — stage, rhythm and sound decide whether this mode is good
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/protocol.md, docs/spec/sound.md, docs/spec/art-kit.md, docs/DESIGN.md

# P27 · Đấu loại: từng cặp lên sân khấu

Runs at the same time as P25 and P26. Replaces the present cup rules completely (qualifying round and parallel matches go).

## Goal
Two pupils stand in the light in a dark hall, the class holds its breath, and everyone always understands what is happening. The tension of the quick round in "Đường lên đỉnh Olympia", in our own look: no copied names, logos, music or set.

## Fixed: who fights
- In the lobby the host draws players: "Bốc ngẫu nhiên" with a number (2, 4, 6, 8 … up to 32), or tapping people, both can be mixed. A drawn person moves visibly from the waiting room to the line of fighters. **With an odd number the start button is off and says "Cần thêm 1 người".** Everybody else watches.
- 8 people = 4 duels, shown one after another. Setting "Đấu tới khi có vô địch" (default on): winners meet in the next round; if their number is odd, the best loser of the round comes back (score, then total time). Off: one round, all winners are honoured.
- Between duels: who meets whom, results so far, next pair; readable from the last row, and on an upright screen too.

## Fixed: a duel
- Both get the same questions at the same time and answer on their own phone (setting "Lần lượt": one after the other with different questions, each with a full clock). Only `choice` questions; the lobby says how many of the quiz fit and refuses under 5. Unused questions first, then again from the start.
- Clock of the duel: 15 s, 30 s, 45 s, **1 minute**, 2 or 3 minutes. A question that has begun before zero is finished.
- **Rhythm of one question:** question appears (quick motion, "boop") → reading time without answers → answers appear one after another within 0.4 s → answering time → result 1.4 s → next.
  - Reading time: 1.2 s + 0.055 s per character of the question, between 1.5 and 6 s, + 1.5 s with a picture. Setting: nhanh ×0.75, vừa, chậm ×1.35.
  - Answering time: 3, **5**, 8 or 10 s. Its ring starts after 0.5 s + 0.03 s per character of all answers over 40, at most 3 s, so nobody loses time by reading; answering is allowed from the moment the answers stand.
  - When both have answered the result comes at once.
- Right +1. Wrong or too late −1 (setting "Sai bị trừ điểm", default on; off = 0). Scores may go below zero. Answering first gives nothing.
- What each one chose is shown only at the result, with the right answer. Equal at the end: up to 3 more questions, the first difference decides, then lower total answering time.
- A fighter who is offline when their duel starts gets 20 s, then the other wins; the host can swap in somebody else.
- Host: pause (also between two steps of a question), skip question, next duel (by itself after 5 s or by hand, setting), stop. All settings in one clear panel in the lobby with the defaults above; the last ones are remembered.
- Watchers back one of the two before each duel (one tap, until the first answers appear) and cheer with the present emotes; a right guess is 1 supporter point with its own small ranking.
- ×2, ×3, ×4, guess and streaks are off here.

## Fixed: stage, projector
- A dark space in the quiz's own colour, 3D: two desks turned to each other and to the class, a warm spot on each figure, a wide quiet light behind; large names and scores at the desks, the question between and below in our type, 2D and razor sharp. Entrance of a pair about 3 s: walk into the light, name, look at each other. Skippable.
- Figures live: think, tense up in the last seconds, react to right, wrong, too late, win, lose (nobody is mocked). They never cover text. Reuse clips, faces and `kit.mjs`; new files ≤ 60 KB in total (the 3D budget may go to 8.2 MB).
- One thing changes at a time; nothing important within 0.3 s of another important thing.
- **No stutter:** the stage is built while the bracket shows; steps are clocked by the server and drawn with transform and opacity; no loading inside a duel. `tools/slow.mjs` gets this walk. Flat version with the pictures of both.
- Phone of a fighter: A–D pads as usual, dark until the answers stand, the ring, own score, "Đến lượt bạn" clearly before the duel. Phone of a watcher: who fights, score, backing.

## Fixed: sound (this mode may be louder and clearer than the rest)
Load the sound-design skill. Cues: question in (a short, round, low "boop"), answers in (four light ticks, rising a little), somebody has locked, last 3 seconds, right, wrong, too late, duel start, duel won, champion. Real recordings or built from them as in sound.md, no arcade, no bells, no drums of the folk kind. Each cue lands on its frame. Add them to `/sfx.html`; the user judges them there. Say which you are least sure of.

## Order and pictures
Reducer with tests → plain screens playable → stage → sound → polish. Push after each. Budget: 8 sheets, critic included; one duel as 8 frames on one sheet.

## Done when
- [x] core tests: odd refused, 2, 6, 8 and 32 fighters to a champion, best loser, both kinds of turns, every timing formula, minus and no minus, below zero, tie-break, offline, swap, pause in every step, skip, supporters, secrecy of answers and of the other's choice
- [x] `tools/class.mjs`: 42 phones, 8 fighters, to the champion, 0 errors; rows and requests written into architecture.md; 200 players in the room stay under 50 ms per event
- [x] e2e: a duel with two phones from the draw to the result; `slow.mjs` at 6×: no task over 200 ms inside a duel; step times on screen within 100 ms of the server's
- [x] sheets: draw, bracket, entrance, reading, answering, result, champion at 1600×900 and 1024×768, upright, phone; `critic` pass, defects fixed
- [x] modes.md, protocol.md, name and description in vi.json describe the new rules only; the old cup code and its bracket canvas are gone, and so is their note in INBOX

## Not now
- spoken questions, buzzer, music

## Log
### Built (2026-12-24)
- The cup is a mode of its own now (`core/modes/cup/reducer.ts`, `timing.ts`), no longer a wrapper of the classic flow; a question is one phase whose steps are server times, so it costs 2 saves and the class gets no message per step. Host screens `host/cup/*`, scene `host/live/duel.ts`, phone `play/cup/Cup.tsx` (lazy). The old reducer, canvas, cues, award `supporter` and the INBOX note are gone.
- Tools: `tools/3d/duel.mjs` (one duel as pictures, plus a check that no text meets a face), `tools/slow.mjs --only duel…`, `SWEEP=cup` for the layout sweep.
- Numbers: core 43 cup tests; `class.mjs cup`: 42 phones, 7 duels, 0 problems, largest phone frame 537 B; 39 rows for a duel of 8 questions; 200 people: slowest event 2 ms; at 6×: longest task inside a duel under 200 ms; steps on screen < 100 ms after the server's time.
- Pictures: 5 sheets opened by me, 1 by the critic (6 of 8). All 8 defects fixed; for the missing tag "Đáp án đúng" a tick on the letter block, because long answers fill the tile.
- Chosen where the phase was open: the clock of the duel runs through reading and results; the ring's delay counts from the moment the answers stand; a deciding question goes to both also in "Lần lượt"; both absent = who stands first in the line goes on; "Dừng đấu" returns to the lobby with the same line; the lock of the first is shown and heard, the result never within 0.3 s of it; the cup has no ending film (nothing to load after the last duel).
- Not tried: a real projector, a real phone in Zalo, and how the ten new sounds really sound. Least sure: `duel.ask` (the "boop"; a bubble boop was rejected before), then `duel.wrong` on small speakers.
- No new file under /3d; the budget stays at 8 MB (7.95 used). Phone JS is at 89.7 of 90 KB: the next phase that adds to the phone must make something lazy.
