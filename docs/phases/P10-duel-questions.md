Status: DONE
Needs: none
Touches: packages/core/src/modes/cup/**, packages/core/src/modes/tug/deck.ts, packages/core/src/quiz/**, apps/web/src/host/cup/**, apps/web/src/play/cup/**, apps/web/src/editor/**, apps/web/e2e/modes3.spec.ts, docs/spec/ai-guide.md, docs/spec/quiz-format.md
Model: Opus 5.6 · medium — rules that have to be fair, on one stage and one screen that exist
Chain: no
Deploy: yes
Read: docs/spec/modes.md#cup, docs/spec/modes.md#tug, docs/spec/quiz-format.md, docs/spec/ai-guide.md

# P10 · Đấu loại: để dành câu, hết học vẹt, hòa tính từng phần trăm giây

## Goal
The final of a tournament is played with questions nobody has seen, repeating never pays off for the memory of "it was B", and a tie between two quick ones is settled by the clock in front of everybody.

## Fixed: which question comes
- Today the cup walks through the quiz in a fixed circle and the answers keep their letters.
- **Pick** (pure, in core, seeded, stored in the room): the question that was shown least often comes first, among those the one that was longest ago, ties by chance. Never the same twice in one duel while another one is left. Questions dropped by the host count as shown.
- **Letters move** every time a question is shown, on projector and phones alike. Not when an answer speaks about the others ("Tất cả các đáp án trên", "Cả A và B", "A và C đúng"): one helper in `core/quiz` decides, with tests, and tug and race use it too.
- **Tug and race** (`tug/deck.ts`, with "Xáo thứ tự câu hỏi" on): what somebody got wrong comes back to them after 6 to 10 other questions, what was right goes to the end of the next round. Short quizzes degrade sensibly. The balance simulations of tug and race still pass.

## Fixed: questions kept for later
- A question can be kept for **Tứ kết, Bán kết, Chung kết** or **Câu phụ khi hòa**; without a mark it is ordinary. An optional field in the quiz format, forgiving on import, ignored by every other mode. A quiz without marks behaves as today.
- Set in the **editor** (one small control per question, quiet) and in the **lobby of the cup**: the switch "Để dành câu hỏi" (on when the quiz has marks), a list of the usable questions with their level, one press to change it, and "Chia giúp tôi", which keeps the hardest ones (×4, ×3, ×2, long time) for late rounds and leaves enough for the first. Changes in the lobby hold for this room and are remembered for this quiz in this browser; they do not rewrite the quiz.
- While the switch is on a kept question never appears before its round. The questions of a round are **shared out between its duels**: what the class has just seen in the first semi-final must not decide the second. The duel for third place counts as a semi-final.
- When a duel has used up its share, the pick above goes on with questions of its own and earlier levels, never with later ones.
- The lobby says in one line whether it is enough: about how many questions a duel needs with these settings (computed from the times in `timing.ts`, not guessed), how many are kept for the final, how often questions will repeat with so many people.

## Fixed: a tie
- In a deciding question the grades +3 +2 +1 do not count. One right, one wrong: decided. Both right: who was faster by 0.10 s or more wins. Nearer than that, or both wrong: another one, three at most, then the lower total time as today.
- The times are the ones the phones measure (`acceptedElapsed`), so a slow line costs nobody anything. In deciding questions the ring runs with hundredths and the result shows both times large, "5,12 s" and "5,70 s", the winner's in white, for long enough to be read aloud.
- After any duel, on the tree: the loser is struck out, then everything stands still for **1.5 s**, then the winner goes on.

## Fixed: the class answers too
- Who only watches gets the pads as well (switch "Cả lớp cùng trả lời", on). The duel never waits for them. Nothing of it is seen before both fighters are done; then one line on the projector, "Lớp đúng 64%". Backing a fighter stays. Supporters are ranked by right backings (3 each) and right answers (1 each). It costs a fighter or the clock nothing, and fits the request budget with 200 people.

## Fixed: the guide for the AI (`ai-guide.md`, the file people download)
- Before it writes, the AI **asks back once**, everything in one message, only what the person has not said: which mode mostly, how many pupils, how long. "Cứ làm đi" or no way to ask: it makes a quiz for the ordinary mode and says so in one line.
- A small table, one row per mode: how many questions it eats and how many are good (ordinary and teams 10–20; tug, race and duels many more; take the numbers from the simulations and `timing.ts`), which types it can use (duels only `choice`), how long a question may be.
- For duels it marks questions to keep, hardest for the final, and knows how many each level needs.
- When an exam has too few questions for the mode it keeps the exam as it is, says how many are missing and offers to write more; new ones are listed as its own.
- Short orders as now, one valid example with the new field, the check list at the end extended.

## Done when
- [x] tests: no kept question before its round for 2–32 people, shares of two semi-finals do not overlap, least-shown first, nothing twice in a duel, letters move and "all of the above" stays, ties at 0.09 / 0.10 s, both wrong, three ties, a room saved by the version before
- [x] secrecy: what the class or the other fighter chose is on no wire before the result
- [x] e2e: 4 people from the draw to the champion with a forced tie; watchers answer; reload in the middle
- [x] import and guide tests; every example in the guide parses
- [x] `docs/spec/modes.md` (cup, tug), protocol.md and quiz-format.md are true; `scripts/check.sh`; at most 5 sheets, one critic

## Not now
- other duels rules, seeding by strength, a change of the entrance, the stage or the look of the tree

## Log
- Rule and shares: `modes/cup/pick.ts`; lobby forecast and "Chia giúp tôi": `plan.ts`; `keep`: `quiz/keep.ts`; which answers may move: `quiz/movable.ts`, used by duels, tug and race. New room state moves rooms of the version before (`fromCircle`).
- Gotchas: the letters a phone sends are places, so scripts find the right one by its words (`eye` in `modes3.spec.ts`, `class.mjs`). Port 8787 may belong to another checkout (`Harre`): `class.mjs` and the e2e then test that one's code without a word. Here they ran from a copy with port 8788.
- Checked: core and worker suites; e2e: all duels of modes3, seams (the whole lesson, cup), full (music of a duel), music, editor, tug; sweep of the duel screens (overflow, contrast); 42 phones: 7 duels, 40 questions, 11 of them deciding, 0 problems, largest phone frame 592 B. Sheets opened: 4 of 5. Critic: 1 pass, 6 points, all done.
- Tests found and fixed on the way: the keep sheet took presses for the wrong row; fans beside the times stood outside the screen; rows of the lobby line ran over the draw button. Two slips of older tests: `seams.spec.ts` could press "Kết thúc câu" by accident, `tug.spec.ts:111` read the keepalive as JSON (the second half of P11's point; the rope in `class.mjs` is still open there).
- Left as they were (older): `cupBracket5` and `cupEnd` at 1024 px in the sweep (a name outside the zoomed tree, contrast of a waiting frame, "Chơi lại" cut).
- Assumed: letters are drawn by chance and may stay; switching on with no mark deals by itself; question texts stay hidden in the lobby until the host shows them; one round only ignores the marks; fewer than 5 questions for the first round = no start; the ring on the phone stays in whole seconds.

**Báo cáo.** Đã làm: để dành câu hỏi cho tứ kết, bán kết, chung kết, khi hoà (trình soạn và phòng chờ đấu loại); câu ít gặp nhất ra trước, đáp án đổi chữ; câu quyết định phân thắng thua từ 0,10 giây; cả lớp cùng trả lời; kéo co và đường đua hỏi lại câu sai sau 6–10 câu; hướng dẫn cho AI. Đã kiểm tra: check.sh, e2e, lớp 42 máy giả. Chưa thử được: máy chiếu và điện thoại thật. Cậu cần làm: chơi thử một giải 4–8 bạn; gửi file hướng dẫn mới cho AI với một đề thật. Link: https://harre.mi-makase24.workers.dev/host. Tiếp theo: P09 · Chữ C trắng, đĩa game, bớt lặp · Sonnet 5.6 · medium (song song với P11).
