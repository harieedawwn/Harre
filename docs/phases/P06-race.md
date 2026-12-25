Status: DONE
Needs: none
Touches: packages/core/src/modes/race/**, packages/core/src/protocol.ts, apps/web/src/host/race/**, apps/web/src/host/live/race.ts, apps/web/src/play/race/**, apps/web/src/host/music/bed.ts, apps/web/src/host/music/question.ts, apps/web/e2e/race.spec.ts, docs/spec/modes.md, docs/spec/protocol.md
Model: Opus 5.6 · medium — new rules, a live 3D run and a camera that has to feel right
Chain: no
Deploy: yes
Read: docs/spec/modes.md#tug, docs/spec/modes.md#race, docs/spec/modes.md#cup, docs/spec/art-kit.md, docs/DESIGN.md

# P06 · Đường đua chạy thật

The race stops being "a quiz with a board". Up to eight people run on the projector the whole time, questions come on their own phones one after another as in tug, and their speed is how well they answer right now.

## Goal
A class looks at the screen and shouts. Anybody sees within a second who leads, who is catching up and who has just stumbled.

## Fixed: the run
- **Runners**: 1–8, each on a lane. The host draws them in the lobby as in the cup (random fill, press to add or send back; reuse its line, code and look). Everybody else watches from the edge of the track and cheers with the hall's emotes. After a race: "Lượt tiếp" draws eight who have not run yet, then those who ran least; and "Chạy lại".
- **Questions**: `tug/deck.ts`, `play/ask`, the `judged` answer and the whole secrecy of tug, used and not copied. Switch "Xáo thứ tự câu hỏi" (on by default). No clock per question, no ×2 ×3 ×4, guess or streak. Rule of the screen split: this mode is the second exception after tug; write it into CLAUDE.md where the first one stands.
- **Speed.** Every runner has a power p from 0 to 1; speed = `base + (top − base) × p`, base = 0.35 × top, start p = 0.35.
  - Right: p rises by 0.25 when it came quickly (up to 5 s after the question was shown, plus the time to read it, 0.03 s a character), falling to 0.1 at 15 s.
  - Wrong: p × 0.45 and a stumble of 0.8 s.
  - Waiting: after 6 s without an answer (plus reading time) p sinks with a half-life of 5 s, and the runner is "cold": the next right answer counts half, the one after it fully again when it is quick.
  - Nobody ever stands still or runs backwards.
  - These numbers are a start. They live in one file and are tuned by a simulation and by looking at it, not by more phases.
- **Length**, chosen in the lobby, each with the number of right answers an average pupil needs, taken from the simulation (an answer every 5–8 s, 75 % right) and shown in brackets: "Ngắn (khoảng 5 câu đúng)" ≈ 30 s, "Vừa (khoảng 12 câu đúng)" ≈ 90 s, the default, "Dài (khoảng 20 câu đúng)" ≈ 150 s. The three texts take the number as a placeholder.
- **End**: when everybody has crossed the line, or 15 s after the third (after the last but one with fewer than four), or at 2.5 × the length. Places by the time of crossing, then by distance. Then the film and the table as today; "Bảng xếp hạng" lists place, time, right, answered.
- **Free plan**: position is a pure function of (state at the last answer, now), solved in closed form in core. The room does not tick: it speaks when somebody answers, and one alarm waits for the next crossing. Projector and phones compute the same function. A sleep of the room, a reload and a pause lose nothing.

## Fixed: the picture
- The track is as long as the race: the world goes by. Three stretches that differ (school yard, a street of trees, the ground with stands before the line), distance marks, something to pass every two seconds. Instanced and cheap: 60 fps on an ordinary laptop, checked with `slow.mjs`.
- Running follows the speed: jog, run, sprint blend with the pace and feet do not slide. High p shows in the body (lean, longer steps, hair and cloth) and a little dust, not in neon. Stumble, getting going again, a look at the one beside you when two are close.
- **The camera is a director.** Shots: `side` (travels with the leading group), `front` (three quarters from ahead, faces), `chase` (behind the pack), `high` (all lanes, everybody in the picture), `duel` (two who are less than 1.5 m apart), `line` (at the finish). It chooses by what happens: start → `high` for a moment → `side`; a new leader, a catch-up from far behind, a duel near the end, the finish. A shot holds at least 5 s unless something bigger happens; cuts between different angles, slow moves within one; the direction of running stays the same on the screen; nobody who is the point of the shot leaves the picture or is hidden by another or by a name.
- **The host can take over with the keyboard** (projector page only): 1–6 = the shots, ← → = follow the next or the one before, 0 = the director again. One quiet control in the bar, "Góc quay", shows the shots with their keys and does the same by mouse. After a choice by hand the camera stays there.
- Names over the heads, short; a thin strip at the edge shows all eight on the whole length, so nobody is lost when the leader is far ahead. No numbers popping up.
- Start (line-up in the dark, `tools/3d/cine/race.py`) and finish acts stay; adapt what they need. Without 3D: the flat lanes, moving live.
- Phone of a runner: the question in full, right or wrong at once, own place and a thin bar with the way so far. Nothing that costs time to read. Watchers: the leaders and the emotes.
- Music: `BEDS.race` through `MODES` in `host/music/bed.ts` (it needs `phase: "open"` and `openAt`); take `race` out of `question.ts`.

## Order and pictures
Rules and simulation in core → flat lanes and phones, playable end to end, push → the 3D run → the camera → one critic, one round of fixes. At most 8 sheets; whether feet slide, who is in the picture and what hides what is checked by script. If two hours are over, push what plays, write PARTIAL with the rest.

## Done when
- [x] simulation test: the three lengths within ±20 % for the average pupil; 90 % right beats 60 % in at least 95 % of the races; quick beats slow at equal share; always wrong comes last; idle never stands still; cold and warm as written
- [x] the closed form equals small steps within 1 cm; the room sends nothing between answers but the crossing
- [x] e2e: 8 phones and 4 watchers play a short race to the table; pause, reload of a phone and of the projector, a phone that dies; next heat; keys 1–6, ← →, 0
- [x] script on 3 recorded races × 16:9 and 4:3: the subject of every shot stays in the picture, no name on a face, no shot under 3 s, feet slide under 3 cm a step
- [x] `docs/spec/modes.md#race` and protocol rewritten, the old race code gone, a room saved by the version before goes back to its lobby; budgets hold; `scripts/check.sh`

## Not now
- team relay, items and traps, curves, commentary

## Log
- **Built** as specified: core `race/{pace,reducer}.ts`, projector `host/race/**` + `host/live/race.ts`, phone `play/race/Race.tsx`, `net/strides.ts` shared by both, `tools/3d/race.mjs` (whole races stepped in the real scene).
- **Chosen**: the seconds of the three lengths (30, 90, 150) fit together only with about 3, 10 and 17 right answers, not 5, 12 and 20 (an answer every 5–8 s, 75 % right, is one right answer in 8.7 s). The lobby shows the measured numbers; to get 5, 12, 20 the lengths would have to be about 45, 110 and 180 s: `LENGTHS` in `pace.ts`. "Lượt tiếp" and "Chạy lại" lead to the lobby with the line filled, so that it can still be changed. A race ends 3 s after the last crossing so that it is seen.
- **Gotchas**: a Durable Object that slept over the end must not decide anything in `wake` (what that step says reaches nobody): it did, and the race never ended when two runners had stopped answering for 10 s; now a test. A lazy component in the shell's bar needs its own Suspense, or the whole page unmounts in a loop. Quick presses in the lobby build on what was asked last, not on the last view.
- **Checked**: simulation and rules (vitest), rooms over sockets, `e2e/race.spec.ts` (8 + 4 people of whom two are real phone pages, pause, reloads, a phone that dies, table, next heat; keys 1–6, ← →, 0 and the panel), sweep of every race state in 9 sizes, `memory3d.spec.ts`, `race.mjs` on 3 races × 16:9 and 4:3 (subject always in the picture, no name on a face, first face hidden ≤ 6 % of the time, no shot under 3 s, 95 % of the steps slide under 1.3 cm, ≤ 240k triangles, ≤ 48 draw calls), `slow.mjs --only raceLobby,race`. 7 sheets opened, one critic, one round of fixes.
- **Not tested**: a real graphics card (here WebGL runs on the processor, so 60 fps is inferred from triangles and calls), a real projector, real 4G. Hair and cloth do not move by themselves: the avatar has no springs for them; high power shows in the lean, the sprint and the dust.
- `play/ask/flow.ts` is the tug's question flow as a hook; `play/tug/Match.tsx` still has its own copy because P05 was running. Worth joining afterwards.

Báo cáo: đường đua chạy thật (1–8 bạn, tốc độ theo câu trả lời), cảnh 3D với đạo diễn góc quay và phím 1–6, ← →, 0, bản phẳng, điện thoại người chạy và người xem, "Lượt tiếp" / "Chạy lại". Số câu trong ngoặc là 3 / 10 / 17 vì đó là số đo được cho 30 / 90 / 150 giây. Chưa thử trên máy chiếu và card đồ hoạ thật.
