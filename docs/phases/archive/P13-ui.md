Status: DONE
Needs: none
Touches: apps/web/src/host/App.tsx, apps/web/src/host/home/**, apps/web/src/host/shell/**, apps/web/src/host/Screens.tsx, apps/web/src/host/Question.tsx, apps/web/src/host/Pin.tsx, apps/web/src/host/host.module.css, apps/web/src/host/motion.ts, apps/web/src/host/settings.ts, apps/web/src/host/team/**, apps/web/src/host/split/**, apps/web/src/host/poll/**, apps/web/src/host/wall/**, apps/web/src/play/App.tsx, apps/web/src/play/play.module.css, apps/web/src/play/team/**, apps/web/src/play/split/**, apps/web/src/play/poll/**, apps/web/src/play/wall/**, apps/web/src/editor/**, apps/web/src/ui/**, apps/web/index.html, apps/web/host.html, apps/web/public/icon.svg
Model: Opus 5.6 · medium — first-time look for most screens and the whole flow, with a locked design language
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/product.md, docs/spec/modes.md#Registry and #Same room, next game, docs/INBOX.md, skills art-direction and web-ui-multidevice when available

# P13 · Giao diện: luồng chơi, trang chủ, phòng chờ, soạn đề, điện thoại

## Goal
Someone who has used Kahoot opens Harre and knows what to do at once, and the class notices how good it looks. Today only the question screen has real design; home, lobby, board, tools, editor and phone look like forms. Bring every screen to the level of the question screen, in one style, with transitions that carry elements from screen to screen.

## Fixed
- DESIGN.md: the flow, the loudness table, the bans and the motion levels. The signature stays (colour spreading into the answers). Otherwise the user wants no old frame to limit you: improve layout, type scale, colour use, components and transitions wherever you can make them clearly better, on the question screen too, and rewrite DESIGN.md to match.
- Between questions the class should react: show `HostView.moment` from P14 (only one person right, everyone right, new leader, long streak…) as short, well-staged beats, not pop-ups.
- First step, pushed to main within your first half hour so other phases can add to it: `apps/web/src/host/modes.ts` (registry as in modes.md) with home, mode chooser and routing reading from it. Modes `tug`, `race`, `cup` come from P14; hide a mode whose core entry doesn't exist yet.
- Two clicks from home to a lobby. Every host screen has one primary button in the same corner, also on Space and →. Same-room actions (play again, other mode, other quiz) use the `switch` command from modes.md; if P14 hasn't pushed it yet, build against the spec.
- Mode covers and lobby backdrop: leave one clear component (`<Cover id>`, `<Backdrop>`) that P16 fills with renders of the 3D world; until then a composed flat illustration from tokens, not an empty box.
- Phone: the user finds today's UI too big. Tighter scale: body 15–16 px, titles 20–24, controls 44–48 px high, compact spacing; only the answer pads stay large. Comfortable one-hand layout at 360×640 up to tablets, portrait and landscape, inside Zalo. Someone running a room from a phone also gets a working host view; visible connection state; after a reload the pad chosen earlier is ringed (`PlayerView.myAnswer`, sent by P14). No new weight: budgets hold.
- Editor: question list beside the question being edited, live preview of the real projector tile, autosaved draft, undo for delete, import by drop or button, AI guide in three clear steps (copy prompt, ask the AI, drop the file). Our own Vietnamese file button instead of the browser's.
- Text for the back row: lobby code and QR, board names and tool results readable at the largest text scale without overflow.
- App icon from assets/brand/source/face-front.png as clean SVG, plus favicon, apple-touch and maskable; share preview (title, description, image) for links sent in Zalo.
- Dark theme passes contrast everywhere; fold the local green fix into tokens.

## Done when
- [x] e2e specs updated to the new flow and passing; a keyboard-only run from home to podium passes
- [x] an automated sweep (axe or tools/contrast.mjs plus the overflow fixture) over every host and phone state in both themes at 1600×900, 1024×768, 360×640 and 640×360: 0 contrast failures, 0 overflow, 0 console errors, also host screens at 390×844, with 45 players and long Vietnamese names and questions
- [x] sheets: home, chooser, lobby, board, podium, team, poll, wall, split, editor (light and dark); phone states; one sheet of 3 transitions at 5 frames. `critic` pass done, defects fixed
- [x] `python3 tools/slop_scan.py apps/web/src` clean when the tool is available (2 findings left, both in `host/picker/`, which P12 owns)

## Not now
- 3D scenes, avatars on phones, picker screens (P12, P16); sound (P15), except the mute and volume control in settings

## Log
2026-12-23
- Host: `shell/` (bar, Space/→, menu, view transitions), `home/` (home, chooser, covers, backdrop), lobby, board with moments, podium, awards, team, poll, wall, split. Phone, editor, icon set and share preview are new. DESIGN.md rewritten.
- Evidence: sweep 32/32 (tug, race, cup and the class guess included) (`e2e/sweep.spec.ts`, states mocked in `e2e/states.ts`: axe colour contrast and rules, cut text, overflow, blank screens, console errors); keyboard-only home→podium (`e2e/keyboard.spec.ts`); all other specs pass, memory included. Phone 83.6 KB JS, host 147.7 KB.
- `critic` found 10 defects, all fixed. The worst: posts waiting for approval were readable on the projector; dark tints turned purple; the reveal clock showed 0 over a bar that wasn't empty. The sweep then found wall posts cut off with 20+ long ones: the type now shrinks and the row scrolls.
- Outside Touches, needed by the phase: `apps/web/vite.config.ts` (page titles and share tags come from vi.json; `SITE_URL`), icons in `apps/web/public/`, `@axe-core/playwright` (dev only), `tools/slop_scan.py`, `tools/ui_shots.mjs`, e2e specs, `sound/sound.module.css` (phone speaker button lines up with the new footer), P15's spec clicks the new flow.
- Not checked: a real phone, Zalo, Safari, a real projector; how Zalo renders the share image.
- The e2e fixes were partly in the tests: a room code ending in 4 beside "2 người chơi" read as "42 người chơi"; a reload before the server had the answer.
- Merged with P14 and P15 while finishing: tug, race and cup run in the new shell, from the chooser. `host/Options.tsx` is gone; speed points and class guess are switches in the room menu.

Báo cáo: Đã làm: toàn bộ giao diện máy chiếu, điện thoại, soạn đề theo một phong cách; chuyển cảnh; icon và ảnh chia sẻ; kéo co, đua, cúp chạy trong khung mới. Đã kiểm tra: quét tự động mọi màn hình ở hai nền và năm cỡ, e2e, chơi chỉ bằng bàn phím, check.sh. Chưa thử: điện thoại thật, Zalo, Safari, máy chiếu thật. Cần làm: thử link trên điện thoại qua Zalo, thử máy chiếu; giao diện máy chiếu kéo co và cúp còn nhỏ trên điện thoại dựng đứng (P16). Tiếp theo: P12 đang chạy, rồi P16.
