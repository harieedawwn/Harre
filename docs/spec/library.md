# Question library (`/host?library`)
Every question of every quiz made, uploaded or copied to edit in this browser, in one list; tick some, press "Chơi". Rules: `packages/core/src/quiz/library.ts` (pure, tested). Storage and requests: `apps/web/src/host/library/store.ts`. Screen: `Library.tsx`, `Panes.tsx`, `Save.tsx` beside it.

## Entries
- One entry = one content (`contentKey`: type, words, pictures, answers, explanation; not seconds, points or id). `src` lists the places it stands in (quiz id + question `id`), `from` the quiz on the server that holds its pictures.
- Saving a quiz (`noteSaved`, called by the editor) finds entries by place: changed content updates the entry, or splits it off when another quiz still has the old content; content that exists already is joined. A question taken out of its quiz stays. "Xóa khỏi thư viện" sets `gone`, so saving the quiz again doesn't bring it back; the same content in another new quiz does.
- A question without an `id` (older quizzes) gets one from its content (`withIds`), the same in the editor and in the library.
- The built-in sample, quizzes only played from a share link, and selections that were only played are not in it.

## Storage
- IndexedDB `harre-library`: `entries`, `quizzes` (title, look), `thumbs` (≤ 320 px WebP by path), `pics` (full pictures, only for questions that came in with a loaded copy). Every change is one read-and-write transaction, so two tabs don't overwrite each other.
- Opening fetches only quizzes of the home list that were never read (first visit, imported list). Browsing, searching and opening a question ask the server nothing.
- `harre.library` in localStorage is the number of questions: when it is there and IndexedDB is empty, the storage was wiped; the library is rebuilt from the quiz list and says how many questions are missing. Storage blocked: the library lives in memory and is rebuilt on every visit, and says so.
- Copy: a zip with `library.json` (questions in the quiz format), `images/` and `audio/`. Loading merges by content; where a question was changed here since, this computer wins.

## A selection
- `POST /api/pick {title, theme?, questions, from[], keep?}` → `{id, editKey, n, missing: [{i, why: source|image|too_many}]}`. The questions come from the browser and are checked like an upload; the new `QuizDO` fetches the pictures from the quizzes in `from` itself. What can't be put together is left out and reported before anything starts; nothing left = 404 `nothing_left`.
- Without `keep` the quiz deletes itself after 7 days (`until` + one alarm). `PUT /api/quiz/<id>/keep {title, theme?}` or an ordinary PUT keeps it. In the browser: `harre.picked` (not the home list) with the entries it came from, so "last played" goes to those; "Lưu thành bộ" is also offered on the end screen.
- The same selection pressed again reuses its quiz. Look and points: theme of the first question's quiz; seconds, points and explanation of each question.
- Pictures a quiz no longer uses stay in its `QuizDO` for the library, up to 120 per quiz, the oldest unused go first. Pictures only a loaded copy has are uploaded once, as a quiz that stands in no list.
- Full pictures and songs for the editor and for a copy come as the pack of a throw-away selection, 24 pictures at a time.

## Screen
Answers are not in the page until "Hiện đáp án" (order items are shuffled, nothing marked), and every visit starts hidden. Only rows in sight are rendered; row height is `--row`. Ticks live in sessionStorage until a lobby opens. The same component serves the editor (`onAdd`) and a running room (`Page "library"` in `host/App.tsx`).
