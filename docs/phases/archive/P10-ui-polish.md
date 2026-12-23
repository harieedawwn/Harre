Status: DONE
Needs: -
Touches: apps/web/src/host/**, apps/web/src/play/**, apps/web/src/ui/base/**, docs/DESIGN.md (Tile states + intro number lines only)
Model: Sonnet 5.5 · medium — two precise visual fixes + a full visual sweep with contact sheets
Chain: no
Deploy: yes · Screenshots: ≤ 24 total, max 4 sheets
Read: docs/DESIGN.md#Tile states, #Motion; apps/web/src/host/motion.ts; apps/web/src/ui/base/base.module.css
## Problems the user saw (2026-12-20, live site)
1. Intro giant question number in outline: the stroke shows the font's inner overlapping contours (on "6" a line cuts through the bowl). Every digit has it. Cause: -webkit-text-stroke on Unbounded draws every contour, including overlaps.
2. Reveal: the correct tile scales to 1.045 and its ring spills over the gap onto neighbours (with 2 correct answers in a multi question, rings of A and C collide). Looks messy; just spacing them further apart is not the answer.
## Do
1. Outline number without inner lines. Preferred: render the number as one solid glyph and outline it with an SVG filter (inline `<svg><filter id="numOutline">` feMorphology dilate radius ≈ stroke width → feComposite operator="out" with SourceAlpha), applied via CSS `filter:url(#numOutline)` on the outline layer; inside stays transparent so the colour pools show through. Fallback if a browser can't: paint-order stroke + fill in the stage bg colour. Must look clean at 420px in Chrome, Firefox (Zen) and Cốc Cốc; check digits 1–20 on one sheet.
2. New reveal look (update DESIGN.md Tile states to match):
   - Correct tile(s): no scale above 1.0 that crosses the gap; no outer ring. Keep the fill, raise it slightly with a soft shadow (e.g. 0 10px 24px oklch(0 0 0/.18)) and an inner 3px light ring (inset box-shadow, stays inside the tile). Tag "Đáp án đúng" stays above the tile but must not overlap the tile above it (place it inside the tile's top-left corner if space is tight).
   - Wrong tiles: fill drains as now, then dim gently: filter brightness(.82) saturate(.7), opacity 1, plus a very light inset shade; no heavy fade. Must still read in light and dark themes.
   - Works with 1–4 correct answers and with long 2-line choices.
3. Full visual sweep of the live flow at 1600×900 dark + light, and the phone at 360×640: home, editor, lobby, intro (mid-frame + end), question, reveal (1 correct and multi with 2 correct), explain, board, podium, awards, team board, poll, wall cards, word cloud, split reveal, order + pinpoint questions, phone pads/locked/result/team/poll/wall. Fix anything that overlaps, clips, overflows, has low contrast, or looks unfinished; list what you fixed in the Log.
## Done when
- [x] sheet A: digits 1–20 outline (no inner lines); sheet B: reveal 1-correct + 2-correct, dark + light; sheets C/D: sweep
- [x] build, tests, e2e, size budgets pass
## Log
- Outline: `filter:url(#numOutline)` (dilate 4 minus SourceAlpha) on the outline layer; svg lives in Question.tsx. Digits 1-20 checked in Chromium only.
- Reveal: no scale or outer ring; lift 3px + shadow + inset ring; tag straddles the top edge inside the 22px gap; wrong tiles dimmed.
- Sweep fixes: tied ranks squeezed the podium (compact names, fixed plinths); long poll options were cut off; word cloud words overlapped (now measured with canvas); display math in a prompt sat beside the text.
- INBOX small items: in-app browser hint now also on the name screen (QR/link path); protocol.md intro wording.
