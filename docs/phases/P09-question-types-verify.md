Status: CLAIMED 2026-12-20T03:39Z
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
- [ ] tests + e2e green for all modes; every invariant proven or filed in INBOX with a reproduction
## Log
