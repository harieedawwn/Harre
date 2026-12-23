Status: DONE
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
- [x] tests green (core 37, worker 9, e2e 3); ai-guide example imports as json and inside a zip (import.test.ts)
- [x] a game with images: each phone makes exactly 1 media request (apps/web/e2e/media.spec.ts)
## Log
- Core: `quiz/import.ts` (json/zip via fflate, kept OUT of the index barrel: it added ~30 KB to the phone bundle), `quiz/export.ts` (quizToInput), `media.ts` (pack build/open, fitWithin, nextAttempt). Import from `@harre/core/media.js` / `@harre/core/quiz/import.js` in web code, never the barrel, for runtime values the phone needs.
- Worker: QuizDO image rows (SQLite), `PUT /api/quiz/<id>/img?path=`, `GET /api/quiz/<id>/media` → hash, `GET /m/<id>/<hash>` pack (Cache API + immutable). Old pack hashes are served from edge cache only; after an edit an uncached old hash gives 404.
- Outside Touches (needed for Done-when): `pack` field on Quiz/HostView/PlayerView (set in createRoom), QImage in host/play, host.html routing in host/main.tsx. Routes are query-based (`/host?edit=<id>`, `?copy=<id>`, `?view=<id>`), because the SPA fallback would serve the player page for `/host/edit/..`; `/q/<id>` redirects from the player entry.
- Image compression is canvas WebP (≤1600 px, ≤1 MB), only exercised in e2e with a 1x1 PNG; size-loop logic unit-tested via nextAttempt. Not tried: huge photos, SVG on a real phone.
- ai-guide.md wording was written by the executor (not Gemini acc 1); manager may want it reviewed. Phone shows only the question image (not choice images); host shows both.
- Editor is deliberately plain (no CSS module); P04 styles it.
