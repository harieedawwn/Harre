Status: DONE
Needs: P11, P12, P13, P14, P15
Touches: apps/web/src/**, apps/web/public/**, apps/web/e2e/**, packages/core/src/**, worker/src/**, tools/**, docs/**
Model: Opus 5.6 · medium — whole-app restyle from a locked, working preview, plus small and exact game rules
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/quiz-format.md, docs/spec/protocol.md

# P16 · Giao diện Lookbook, màu riêng từng bộ, thẻ ×2 ×3 ×4

## Goal
Harre stops looking like a kindergarten app. The app itself is a calm charcoal gallery; every quiz brings its own colour and backdrop, and opening one floods the screen with it. The 3D avatars are the models. A question worth ×2, ×3 or ×4 is announced by one heavy enamelled card turning over.

## The look is already decided
`docs/design/lookbook/index.html` is the locked target, approved by the user, and it is real code: tokens, themes, grounds, home, quiz creator, chooser, lobby, question, board, rare event, laptop player, phones. Port it; don't redesign it. The card is finished: `apps/web/src/host/boost/card.ts` (use as is; reworked on 2026-12-24, see "the ×2 ×3 ×4 moment"). Pictures are finished: `/ground/*.webp`, `/3d/cut/*.webp`. Screens the preview doesn't show (menu, settings, dialogs, question form, poll, wall, split, teams, cup, awards, podium) are built from the same tokens and parts.

## Order: commit and push after each step, so a lost session loses little
1. Core and worker: the rules below, with tests.
2. `tokens.css`, `ui/base`: ramp, themes, font, radii, buttons, tiles, pads. Most screens change by themselves.
3. Home, creator, chooser, lobby, board, phone and laptop player.
4. The card step, host and phone.
5. Everything else, from one sheet of all states: fix only what looks wrong.

## Fixed: rules
- `quiz.theme = { color, ground }`, both optional. Colours `ink sea emerald moss bronze brick wine plum`, grounds `silk blocks class hill track` (values in the preview and DESIGN.md). Missing or unknown: colour picked from the quiz id, ground silk. Saved with the quiz, in the zip format, in `quiz-format.md` and `ai-guide.md`. Host and phone get it in the views, from the lobby on. Class tools use the app's charcoal with silk.
- `points` gains `"triple"` (×3) and `"quadruple"` (×4) in schema, scoring, protocol, editor, docs, sample quiz. Format version stays 1; old files stay valid.
- WHEN a scored question is worth ×2, ×3 or ×4 THE SYSTEM SHALL run a boost step of 3.0 s before its normal intro, in every quiz mode. The answer clock starts after the intro as today. The advance key skips it. Nothing of the question reaches anyone early because of it. A reload in the middle lands in the right place.
- Race reads speed from points ÷ 1000, clamped at 1 (`race/reducer.ts`): take speed from the unboosted points, then multiply the step; the finish stays at 100. Tug keeps its ±40 clamp.
- The board comes after every scored question, in every mode that has one. Setting `hideBoardBeforeFinal` (boolean) becomes `hideBoardLast`: 0 (default), 3, 4 or 5 questions, never more than half the quiz; an old `true` reads as 3. While hidden: no ranking on the projector, no rank on phones (own right/wrong and points stay), no moment that gives away who leads.
- Moments on a visible board keep working as now (P17 makes the rare ones big).

## Fixed: one website
- One front door. `/` on a phone: code, then name. `/` on a wide screen (from 900 px, no code in the address): the home of the preview, which holds the code field, the quizzes and the class tools. From the phone page one tap leads to the same home. Old addresses (`/host`, `/q/<id>`) keep working. Phones still download only the light bundle.
- QR and invite link carry the room (`/#482951`, works today): opening one goes straight to the name, never to a code field; a known name on that device is prefilled. The lobby has "Chép link mời". A dead room says so and offers the code field.
- Players on a laptop or tablet: no phone-shaped column. Pads fill the window as in the preview, keys 1–6 and A–F answer, Enter confirms where a confirm button exists. Check 1366×768, 1920×1080 and 820×1180.
- Fewer clicks: from home, "Chơi" → mode → lobby. The last mode used for a quiz is preselected.

## Fixed: look
- Colour comes only from the ramp of the nearest theme (class `t`: `--h`, `--c`). Grounds are grey pictures painted by CSS blending (`.gr`), so 8 colours × 5 grounds need 5 files. Never an SVG scene.
- Archivo, one family; display wdth 118 wght 850. Self-hosted, Latin + Vietnamese; phone fonts total no more than today (subset static instances with fonttools).
- Deep is the default for everybody. The light theme stays as the menu switch for weak projectors: ground stays, but question, reveal, board and explain sit on a near-white sheet of the same hue with dark ink.
- Creator: colour and ground are small live tiles, no names or explanations, with the question preview changing at once. Points are the picture cards.
- Board portraits are the `-bust` pictures: hair to waist, some of the clothes always visible. Until P17 gives everyone their own, unknown looks map to the nearest of the eight by id.
- Flat `Figure` people disappear from home, chooser and front pages; P17 replaces them inside the game.
- Contrast 4.5:1 for text in all 8 colours × 5 grounds (computed by script on the real pixels), 320 px phones, 4:3 and portrait keep working. Phone JS and first-load budgets hold.

## Fixed: the ×2 ×3 ×4 moment (finished parts; the preview's version of it is out of date)
Built and looked at: `host/boost/Boost.tsx` (projector: card, blur and dark, title), `ui/BoostParts.tsx` (`PlayBoost` for players, `Aura` for both), `ui/boost.module.css`, `host/boost/card.ts`. See them alone at `/src/three/dev/boost.html?x=2`, `&player`, `&open`. Wire them in; don't restyle them.
- Projector, phase `boost`: keep the previous screen (the board, or the ground on question 1) mounted underneath, `<Boost x at>` over it, `at` = seconds since `boost.at` in server time. Swap the screen underneath to the quiz's ground at about 2.1 s, while it is blurred. Import `./card` during the board before (`nextBoost`) so nothing loads late. Parents need `position: relative; container-type: size`.
- Player, phase `boost`: `<PlayBoost x at quiet>`; preload both pictures of the ×N this quiz uses in the lobby. No WebGL, no blur, no script per frame on phones.
- `<Aura x>` is a layer above the screen on projector and players: mounted from `boost` through `intro open closed reveal explain`, `off` when the board (or the next question) comes, unmounted 0.5 s later. Not remounted between those phases, so it never blinks. Pads and text stay readable over it.
- A small ×2 / ×3 / ×4 stays in the header on both screens while answering.
- **From one question to the next the picture blurs over**: `vt(fn, "blur")` (`shell/vt.ts`, styles in `ui/plain.css`) on the projector for board → next question and boost → intro. Everything else keeps the present transition. Players keep the light crossfade. The intro must not start its own fade on top of it: let the blur bring the ground and header in, the intro the rest.
- Low motion: a still, handled inside. No WebGL: the picture, handled inside.
- Sound, existing ones of `sound.md`: air on the way in, a soft solid card contact at 0.9 s, a light tick per word at 1.02, 1.12, 1.22 s, air on the way out at 2.35 s.

## Checks, and how many pictures
Budget: 8 sheets opened in the whole phase, critic included. Prove by text first (build, overflow sweep, contrast, console), look second. Suggested: 1 after step 2, 1 after step 3, 1 for the card in place, 2 for step 5, 1 critic, 1 after fixes. Don't re-check the card or the grounds themselves.

## Done when
- [x] `Aura` is one and the same DOM node from boost to reveal and gone on the board (e2e), on projector and player
- [x] core tests: ×3 and ×4 score, boost timing, skip, reload, no leak during boost, race and tug rule, hidden board for 3, 4, 5 and a short quiz, no rank sent to phones while hidden, theme round trip through save, zip and share
- [x] e2e: a classic game with one ×2 and one ×4 question; joining by invite link lands on the name; a 1366×768 player answers with the keyboard; `/` on wide and narrow screens
- [x] sweep spec: 0 overflow in both themes at 1920×1080, 1366×768, 1024×768, 820×1180, 360×640, 320×568; contrast script passes for all themes; budgets pass
- [x] `grep -rn "Unbounded\|Lexend\|--grass\|--sky\|--wall" apps/web/src` finds nothing (the picker's maps excepted)
- [x] `critic` compares one sheet with a sheet of the preview, defects fixed; DESIGN.md describes the result in place, the old town is gone from it

## Not now
- 3D scenes in lobby and podium, wardrobe, big rare moments, ending film, uploading own backgrounds, new modes, new sounds

## Log
- Result: tokens, home, creator, chooser, lobby, question, board, podium, awards, class tools and player pages are ported from the preview. The flat `Figure` people are gone; every player gets one of the avatar cuts by id until P17.
- The light theme covers question, reveal, explain and board only. `light-dark()` is turned into variables by the build, and those follow `color-scheme` on the same element only: a rule that sets the ramp must also match `.lite` and `.lite .gr`. `tools/contrast.mjs` checks that the switch really switches.
- ×N moment: `ui/BoostLayer.tsx` is the one layer over both screens (card from the finished parts, `Aura` for the whole question). Under it the projector keeps the screen before until 2.1 s, then shows the bare ground; a player keeps the screen before. Player views carry `boosts` in the lobby, so the pictures are fetched early.
- Race, tug and cup ignore `hideBoardLast`; the hidden part is at most half of the questions.
- Timer track and pools of colour in the corners are gone. Home: Space or → plays the first quiz. A new quiz gets a random colour.
- After a build, `wrangler dev` loses its assets (404): restart it. Never build while Playwright runs.
- Tests that click "next" until the result is gone must also stop at the card: the screen before stays under it.
- A click on the bar during the blur between two questions (under 1 s) does not land, because the browser does not hit-test a page in transition; Space and → work. Test helpers click with a short timeout for this reason.
- Sheets opened: 6 of 8.
- Left for P17: tug and cup boards still sit in the fixed frame (INBOX). `slop_scan` still lists gradients without `oklch` in masks and the ground.

### Báo cáo
- Đã làm: giao diện Lookbook cho trang chủ, soạn bài, phòng chờ, câu hỏi, bảng, bục, công cụ lớp và máy người chơi; màu và nền theo từng bộ câu hỏi; khoảnh khắc ×2 ×3 ×4 lắp từ phần làm sẵn, viền sáng giữ suốt câu.
- Đã kiểm tra: 191 test core + worker; mọi test e2e trừ webkit; quét 56/56; tương phản 624 cặp, thấp nhất 5.20; 6/8 sheet.
- Chưa thử được: iPhone/Safari, máy chiếu và điện thoại thật; độ mượt của thẻ 3D (máy ở đây dựng 3D bằng CPU).
