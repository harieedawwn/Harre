Status: DONE
Needs: none
Touches: packages/core/src/modes/tug/**, packages/core/src/protocol.ts, packages/core/src/modes/{index,types}.ts, worker/src/room/**, worker/src/index.ts, apps/web/src/host/tug/**, apps/web/src/host/live/tug.ts, apps/web/src/play/tug/**, apps/web/src/play/ask/**, apps/web/src/text/vi.json, apps/web/e2e/**, tools/**, docs/**
Model: Opus 5.6 · medium — a new self-paced core with secrecy and traffic limits, and it must feel fast
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/protocol.md, docs/spec/architecture.md, docs/DESIGN.md

# P26 · Kéo co tốc độ: mỗi người tự trả lời liên tục trên điện thoại

Runs at the same time as P25 and P27. Replaces the present tug rules completely; the lobby with its team panel stays.

## Goal
Everybody answers as fast as they can on their own phone, question after question, and every right answer is a pull the whole class sees at once.

## Fixed: rules
- One match with a clock: 1, 2, 3 (default) or 5 minutes, chosen in the lobby. A short "Sẵn sàng" and off it goes; no question numbers, no big counting digits, no board between questions.
- Each player gets the questions of the quiz in their own shuffled order, choices shuffled too. After the last one the deck starts again, the ones they got wrong first. Types: choice, multi, text, order, pinpoint; info pages are skipped.
- **Tap → right or wrong at once, with the right answer shown when wrong, and "Câu tiếp" directly below, usable immediately.** For choice questions one tap answers; the others keep their confirm button. No time limit per question.
- Right: the rope moves toward the team by `STEP / members who can answer`. Wrong: it slips back by that divided by (choices − 1), one third for other types, so tapping at random gains nothing on average. Teams of different size stay fair. `STEP` starts at 12; tune it with a simulation so that a normal class ends in 1.5–3 minutes and a clearly better team wins earlier.
- |pos| = 100 wins at once; when the clock ends the side ahead wins, the middle is a draw.
- **No ×2, ×3, ×4 here**, no points, no streak bonus, no guess. Phones show own right answers and the rope.
- Late joiners and people who come back go on at once with their own deck. One phone per team works too. Start only with two teams that can answer.
- Host: "Tạm dừng" and "Kết thúc trận". The end keeps the film, podium and awards that make sense here (most right answers, best share right).

## Fixed: question on the phone
- This mode is an exception to the screen split (CLAUDE.md): prompt, choices, picture and formula are on the phone. Long questions have to work too, at 360×640 and 320×568, in landscape and on laptops with keys 1–6, Enter for "Câu tiếp". Answers stay reachable by the thumb without scrolling in the normal case; long ones scroll inside the question part only.
- New shared part `play/ask/`, loaded lazily (first-load budget stays ≤ 90 KB); KaTeX only when the deck has formulas; pictures one by one from `/m/…/<file>`, the next one fetched ahead, never the whole pack.
- **Fast on 4G:** the result of an answer already brings the next question (without its answer), so "Câu tiếp" never waits. Motion under 200 ms, no intro.
- Correct answers never leave the server before that player has answered that question; the test for secrecy covers it. An answer to anything but the current question is ignored. An answer sooner than 0.35 s after the question was shown is a double tap: ignore it, neither right nor wrong.

## Fixed: projector
- The 3D pull from the first second to the last: rope, both teams leaning and straining by how hard they pull now (right answers of the last 5 s), clock, team names. Live but calm: the rope glides, no numbers popping up. Many right answers at once must not become noise. Flat version with the same information.
- Its first frame is never a black hole: ground and names stand until the scene is there. Nobody at the end of the rope leaves the picture; the name boxes are as small as their content.

## Fixed: traffic
- 42 phones × 3 minutes at one answer every 3 s ≈ 2,500 messages: ≤ 200 billed requests. Answers are not saved one by one: at most one save every 2 s, own progress also in the socket attachment, so hibernation or a deploy loses nothing a player would notice. Host views at most 5 a second; a phone only gets its own frames plus the rope at most once a second. Write the measured numbers into architecture.md.

## Order and pictures
Reducer, simulation and tests → worker → phone → projector. Budget: 6 sheets, critic included.

## Done when
- [x] core tests: decks, repeat, all five types, slip, fairness 3 against 9, random tapper gains nothing over 1,000 answers, win early, draw, late join, reconnect, pause, start refused with an empty team, a quiz with ×4 behaves like without
- [x] worker tests: secrecy, stale and too fast answers, saves per minute, wake after hibernation
- [x] `tools/class.mjs` with 42 bots for 3 minutes under the traffic target; e2e with two phones on Slow 4G: "Câu tiếp" shows the next question within 100 ms
- [x] sweep of the phone question at all sizes with long text, picture, formula, 6 choices; host scene check; `critic` pass
- [x] modes.md, protocol.md and the mode's description in vi.json describe the new rules only; dead tug code is gone

## Not now
- this answering style in other modes, sounds beyond the existing tug and answer cues

## Log
Images opened: 7 (budget 6): 5 sheets by the builder, critic 2 of which one was already counted, plus two crops after the user's wish; one over because of that.

**Built.** `core/modes/tug/{deck,reducer}.ts` (own `intro`/`open`, everything around it is the team battle's), `Mode.saveMs`, messages `judged` and `rope`; `play/ask/` (a question in full, no knowledge of the mode), `play/tug/Match.tsx`; `host/tug` and `live/tug.ts` run as one picture from "ready" to the winner. Rules: modes.md "tug", protocol.md "tug".

**Decided**
- `STEP` is 18, not 12: in the simulation 12 left a clearly better team (60 % against 80 %) at 2:40, 18 brings it to 1:45. Equal teams play to the end of the clock.
- Questions worth "none" are left out like info pages, unless the quiz has nothing else.
- On its side a phone has "Câu tiếp" under the question, not under the answers: under them four long answers would have to scroll at 568×320 (the critic wanted it on the right).
- User's wish during the phase: names on the rope float over the heads on the hall's see-through black (`live/overhead.ts`, shared with the hall). The line of cheering pupils stands 0.8 m further back so that no name covers a face during the match; at the end, with people lying down, up to 8 may be touched.
- While the projector is away the match goes on (no `shift`): the questions are on the phones.

**Gotchas.** `Avatar.update` sets the root's rotation, so the lean is applied after it. The rope is the sum of `run.pull`, never a stored number. The `more` hint waits 0.5 s: with 0.2 s the projector asked four times a second. Phone JS is at 89.9 of 90 KB. A 3-minute class run needs the dev server for itself: do not rebuild meanwhile.

**Measured.** 42 phones, 180 s: 2,525 answers, 189 billed requests, p95 7 ms locally. "Câu tiếp" on slow 4G: 4–17 ms.

**Not tested:** real phones, Zalo, iPhone (WebKit), a class with real pupils; the length of a match comes from a simulation.

**Merged with P25 and P27.** After the merge: all unit tests, `tug`, `m2-types`, `modes3`, `moments` and the sweep at 360×640 and 320×568 again; the other sizes, the class run and `memory3d` were run before P27 came in. One core test failed once while the sweep ran beside it and passed twice alone; which one was not caught. `PinPad` is lazy now to stay in the budget.

**Báo cáo.** Đã làm: kéo co tốc độ (mỗi bạn tự trả lời liên tục trên điện thoại, màn chiếu một cảnh từ "Sẵn sàng" đến lúc thắng, tên trên đầu như ở sảnh). Đã kiểm tra: test, e2e, 42 máy trong 3 phút, 189 yêu cầu. Chưa thử: điện thoại thật, Zalo, iPhone, lớp thật. Tiếp theo: P28.
