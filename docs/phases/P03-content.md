Status: CLAIMED 2026-12-19T18:47:07Z
Needs: P02
Touches: apps/web/src/editor/**, apps/web/src/import/**, worker/src/quiz/**, packages/core/src/quiz/**, docs/spec/ai-guide.md
Model: Sonnet 5.5 · medium — CRUD + parsing against a precise format spec; tests check it
Chain: no
Deploy: yes · Screenshots: ≤ 3, one sheet
Read: docs/spec/quiz-format.md, docs/spec/architecture.md#Durable Objects
## Do
1. Import JSON or ZIP (fflate): validate with core schema, show errors as a list `path: message` with a "copy error report" button so the user can paste it back to the AI; missing image paths reported.
2. Browser-side image pipeline: decode, resize ≤ 1600 px, WebP ≤ 1 MB (canvas), keep aspect; SVG rasterised.
3. QuizDO: store images as rows; editKey on writes; media pack endpoint `/m/<quizId>/<hash>` (one binary: JSON index + concatenated bytes, immutable cache); host and phones load the pack once per game and slice Blobs per question (revoke object URLs after use).
4. Plain editor (functional, not styled beyond basic tokens): list, reorder (buttons), add/edit/delete questions of all M1 types, image picker, live preview with KaTeX, save, play, share `/q/<id>`, duplicate. "My quizzes" from localStorage + export/import of that list.
5. AI guide: write `docs/spec/ai-guide.md` (a prompt users paste into ChatGPT/Gemini/Claude with their material: format rules, one full example, self-check list, "output only JSON" / zip naming rules) and show it in the editor with a copy button. Human-facing intro sentences use vi.json keys (placeholders).
6. Tests: import round-trip for every example in quiz-format.md; shorthand forms; zip with missing image; oversize image recompressed; media pack slice integrity.
## Done when
- [ ] tests green; a zip made by following ai-guide.md imports cleanly
- [ ] a game with images: each phone makes exactly 1 media request (checked in e2e network log)
## Log
