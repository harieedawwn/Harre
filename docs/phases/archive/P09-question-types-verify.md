Status: DONE
Needs: P07, P08
Touches: packages/core/src/quiz/**, packages/core/src/modes/classic/**, apps/web/src/host/Question.tsx area for new types, apps/web/src/play/** pads for new types, apps/web/src/editor/** for new types, docs/spec/ai-guide.md, tests
Model: Sonnet 5.5 · high — new question types touch the scoring core, then the milestone-2 evaluator pass (verify pattern)
Chain: no
Deploy: yes (milestone) · Screenshots: ≤ 8, one sheet
Read: docs/spec/quiz-format.md#Fields (pinpoint, order), docs/spec/protocol.md
## Do
1. `order`: 3–6 items; projector shows items with letters A–F in shuffled order; phone shows the letters as pads and the player taps them in order (tap again to undo the last one), then confirm. Scoring: full points only if fully correct (setting "partial": points × longest correct-position run / n).
2. `pinpoint`: image + regions (0–1 rects, one or more correct). Exception to the screen split: for this type only, the phone shows the image (one request for that single image, not the media pack) and the player taps a point; correct if inside any region; reveal shows regions and a heat of taps on the projector. Editor: draw rectangles on the image. Location questions = pinpoint on a map image.
3. Update quiz-format.md (remove "reserved"), schema, ai-guide.md (with one example each), editor support.
4. Evaluator pass for milestone 2: report only spec gaps, missing edge-case tests, correctness or data-loss bugs; paste command output as proof; fix them. Cover: team/split/poll/wall/order/pinpoint invariants, no answer leak in every mode, reconnect in every mode, 42 bots in team mode, budgets, motion off.
## Done when
- [x] tests + e2e green for all modes; every invariant proven or filed in INBOX with a reproduction
## Log
- Built `order` and `pinpoint`: schema/export/judge in core (`quiz/order.ts` new; per-room shuffle stored in state as `question.shown`), single-image route `GET /m/<quiz>/<hash>/<file>` for the phone's pinpoint, host `Pin.tsx`, phone `play/pin/Pin.tsx` + order pads in `play/App.tsx`, editor (items list, drag-to-draw regions). Specs: quiz-format, ai-guide (order example in the full JSON; pinpoint inline because JSON-only import needs the image), protocol "As built in P09".
- Evaluator pass (proof: `npm test` core 93 + worker 27 pass; `npm run e2e` 13 pass before the editor test, `m2-types` 2 pass after; `npm run size` phone 77.7/90 KB, host 89.0/250 KB). New tests: core `m2-types.test.ts`; worker `m2.test.ts` (42 phones order+pinpoint with DO eviction and wire-leak scan; team 42 phones; poll/wall anonymity + reconnect; picker/split reconnect after eviction); e2e `m2-types.spec.ts` (host + 3 phones, one image request per phone and no pack, editor draw+save). Motion off and 360px phones already covered by `m1.spec.ts`; `webkit.spec.ts` not run here.
- Bugs found and fixed: (1) team `welcome` frame carried a plain classic view (no team/cfg) until the next `view`; (2) phone that had answered saw "too late" at reveal/explain because `answered` was false after close — now true until next intro, phone shows `q.phoneLookUp`.
- Gotchas: stage is 1600x900 (pin area 1472x432); a playwright mouse needs `scrollIntoViewIfNeeded` before drawing in the editor; host pushes of poll are throttled via the alarm (tests call `runDurableObjectAlarm`). pinpoint in an inline (unsaved) quiz has no pack, so phones show `q.pinNoImage`.
- Not done / filed: webkit run, real-device Zalo test.
