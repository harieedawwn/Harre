Status: CLAIMED 2026-12-24T10:58Z
Needs: none
Touches: apps/web/src/host/**, apps/web/src/editor/**, apps/web/src/text/vi.json, apps/web/e2e/**, packages/core/src/quiz/**, worker/src/**, docs/**
Model: Opus 5.6 · medium — new storage, a small server contract and one new screen
Chain: no
Deploy: yes
Read: docs/spec/quiz-format.md, docs/DESIGN.md

# P24 · Thư viện câu hỏi: lưu mọi câu, chọn câu để chơi

## Goal
Every question the teacher ever made is in one place. Before a lesson they open the library, tick the questions they want from any quiz, and press "Chơi". No new quiz has to be made first.

## Fixed: what is in the library
- Every question of every quiz made, uploaded (JSON, ZIP), or copied to edit in this browser is in the library by itself, without a "save to library" step. Quizzes that exist already are brought in on the first visit. The built-in sample and quizzes only played from somebody's share link are not.
- One question, one entry: saving a quiz again updates its entries, moving a question inside a quiz changes nothing (give questions a stable optional `id`; format version stays 1, old files stay valid), and the same content in two quizzes is shown once.
- Taking a quiz off the home list keeps its questions. A question leaves the library only by "Xoá khỏi thư viện", with undo; that never changes a quiz.
- Kept in IndexedDB (text and small previews), so opening and searching 2,000 questions needs no request. When storage is blocked or was wiped, rebuild from the quiz list; say so plainly if something can't be found again.
- "Tải bản sao" and "Nạp bản sao": the whole library as one file with its pictures, for another computer. Loading merges, never doubles.

## Fixed: the screen
- "Thư viện câu hỏi" on the home page, one press away. Same charcoal, dense and quiet, like the editor.
- A row: tick, question (formulas drawn, small picture), type, the quiz it comes from, last played. Pressing the text opens the whole question. **Answers are hidden until "Hiện đáp án" is pressed**, because this screen is often on the projector; every visit starts hidden.
- Search while typing, with or without Vietnamese marks, over question, choices and quiz title. Filters: quiz, type, "Chưa chơi". "Chọn tất cả" acts on what the filter shows; "Lấy ngẫu nhiên" picks a number from it. Ticks survive searching and filtering.
- A bar at the bottom once something is ticked: number of questions, rough minutes, "Xem đã chọn" (order by dragging or by buttons, remove), "Lưu thành bộ", "Chơi" (the primary one). Limit 100, as for a quiz.
- "Chơi" goes to the mode chooser, then the lobby, as with any quiz. Time, points and explanation of each question come along; colour and ground come from the first one and can be changed when saving as a quiz.
- The same picker opens in the editor ("Lấy từ thư viện", adds copies after the current question) and where a running room chooses its next quiz.
- Works with mouse, finger and keyboard, 1366×768 and 360×640. Empty library: one action, "Tạo bộ câu hỏi".

## Fixed: server
- One request turns a selection into an ordinary quiz, pictures included, whatever quizzes they come from; the server copies the pictures itself. Validate like an upload; a source or picture that no longer exists is reported by question, the rest still plays.
- A selection that was only played deletes itself after 7 days unless "Lưu thành bộ" is pressed, and doesn't show up in the home list. Its questions are the old ones, not new entries in the library; "last played" goes to the originals.
- Stay inside the free plan: no polling, no request while browsing, and state in architecture.md what a selection of 30 questions with 30 pictures costs in requests and rows.

## Fixed: small, same screens
- The odd font the user saw is the system's own tooltip: replace the `title` hints on home tools, mode posters and editor buttons as noted in `docs/INBOX.md`, then remove that note. `node tools/fonts_check.mjs --title` finds none.

## Checks, and how many pictures
Storage, merge and server by tests first. Budget: 4 sheets, critic included.

## Done when
- [ ] tests: bringing in old quizzes, update after saving, move, same question twice, delete and undo, copy out and in twice, rebuild after a wipe
- [ ] worker tests: selection from 3 quizzes with pictures, a missing source, 100 questions, deletes itself, kept when saved
- [ ] e2e: make two quizzes (one from a ZIP with pictures), tick 3 questions across them, play them with a bot in the classic mode with the right pictures, points and order; the home list still has two quizzes
- [ ] e2e: answers are not in the page before "Hiện đáp án"
- [ ] typing in the search with 2,000 questions answers within 100 ms at 4× slower CPU
- [ ] sweep: 0 overflow at both sizes with long questions and formulas; `critic` pass done

## Not now
- accounts, sync between computers, sharing a library, AI writing questions, folders and tags

## Log
