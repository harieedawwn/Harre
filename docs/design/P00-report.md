# P00 taste gate: report for the next manager (2026-12-20)

The user picked the winner. Your job is to lock it into the repo (github.com/harieedawwn/Harre): fill docs/DESIGN.md, write apps/web/src/ui/tokens.css and a few base components in apps/web/src/ui/base/, set docs/phases/P00-taste-gate.md to DONE, add the INBOX items below, and push to main. After that, P04 is unblocked.

Files in this zip:
- `taste-gate-final.html`: the approved prototype. It is self-contained apart from Google Fonts, GSAP 3.12.5 and KaTeX 0.16.11 loaded from jsdelivr. Open it in a browser to see everything. Its JS and CSS are the reference implementation for P04.
- `DESIGN.locked.md`: a draft ready to replace docs/DESIGN.md (check it against the html and then commit it).
- `tokens.css`: a draft ready for apps/web/src/ui/tokens.css.

## The decision
- Direction "Sân khấu" (stage) won over "Thẻ bài" and "Bảng tỉ số", which are dropped.
- Transition style "Loang màu" (colour spread) won over "Lật ô" (mosaic flip) and two earlier rejected attempts.
- For the answer fill, the user picked "Đối xứng" (mirrored): A and C (left column) fill from their right edge, B and D (right column) from their left edge, all four at once.
- The fonts are Unbounded 800 for display and numbers and Lexend 400/600 for body, both checked for the Vietnamese subset on Google Fonts. The user loves them.
- A faint top light gradient is kept on the background. The user liked it ("rất có tiềm năng") but asked for it reduced; the current values are the approved ones.
- Answers show the letters A B C D, not shapes, on both the projector and the phone.

## What the user rejected, and why (keep these out)
- Solid bright colour stripes sweeping across the screen. They felt cheap ("màu đặc quá sáng").
- A thin light beam sweeping back and forth. They called it "low effort".
- Any flash or blink: a white flash on reveal, or a coloured wash flooding the whole stage. They called it "chớp chớp tím tím, xấu".
- The rabbit mascot on screens. It is reserved for the app icon only, to be done later.
- "Cringe" helper lines on the phone, such as "Chốt rồi, ngước lên bảng thôi" and "Ngước lên bảng xem đáp án". The phone shows only what is needed.
- Wrong answers that are too faded or too dark. The approved state is opacity .7 and saturate(.6), with the fill drained, leaving the outline and tint.
- Formulas in KaTeX's serif font next to bold display text. A formula must take the surrounding font and weight (see the CSS in DESIGN.locked.md).
- An oversized counter number. The header counter is balanced as "Câu" 30px Lexend, the number 44px Unbounded, and "/12" 32px Unbounded.

## Known bugs to fix in P04 (not fixed in the prototype)
1. On reveal, the ring around the correct tile is misaligned and clipped on one side (the user sent a screenshot of the right edge of tile A). The cause is likely the `.ring` (inset -12px), which sits inside a tile that is scaled to 1.045 while the grid is tight (22px gap), plus the neighbour tile painting over it. To fix: give the correct tile `z-index` above its neighbours and render the ring with `outline` + `outline-offset` (or a box-shadow ring) instead of an inset element. Then check at 1600×900 and in fullscreen.
2. Under motion level "Ít" (low), the answer fill still sweeps at a shorter duration. Low should be fades only, with the fill set instantly.
3. The prototype still contains dead code for the rejected "Lật ô" style (introA, mosaic, confetti) and the `.wash` and `.flash` elements. Do not port them.
4. The timer track uses a 1s linear CSS transition. That is fine, but it must pause during hitstop.

## Things nobody has checked yet
- Real devices: a phone inside Zalo, an iPhone, and the projector laptop in Cốc Cốc or Firefox. Everything so far was checked only on the user's Windows desktop app.
- Light theme. The user only looked at dark. Check its contrast (amber tile text uses --on3).
- Performance of the GSAP intro on a weak office laptop.

## Tooling notes for whoever renders this
- The manager chat could not open claude.ai artifacts in its browser (blocked), and the cloud VM has no Chrome. A Chromium from npm `@sparticuz/chromium` launched with playwright-core, but evaluate calls hung while GSAP timelines were paused or seeked, so the visual check was abandoned at the user's request. In Claude Code, use `$CHROME_PATH` and the repo's contact_sheet.py.
