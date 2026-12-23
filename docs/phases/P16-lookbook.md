Status: CLAIMED 2026-12-23T16:54Z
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
`docs/design/lookbook/index.html` is the locked target, approved by the user, and it is real code: tokens, themes, grounds, home, quiz creator, chooser, lobby, question, board, rare event, laptop player, phones. Port it; don't redesign it. The card is finished: `apps/web/src/host/boost/card.ts` (use as is; reworked on 2026-12-23 after the user's feedback, so pull if you read it earlier). Pictures are finished: `/ground/*.webp`, `/3d/cut/*.webp`. Screens the preview doesn't show (menu, settings, dialogs, question form, poll, wall, split, teams, cup, awards, podium) are built from the same tokens and parts.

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

## Fixed: the card on screen
- Projector: `createCard` during the screen before, so the first frame is ready; `render(t)` per frame, `dispose` after. The card has no stage of its own: the canvas is transparent over the screen that is already there, blurred and darkened toward the edges by one layer whose opacity follows `pose(t).veil` (`.boostVeil` in the preview; the blur radius never animates). Behind the veil the old screen (board, or the ground on question 1) gives way to the quiz's ground at t = 2.1 s; the question arrives with the normal intro. No words. Motion low or reduced: `render(1.9)` as a still for 1.5 s. No WebGL: the picture `/3d/cut/x2.webp`, `x3`, `x4`.
- Phone: `.flip` in the preview: two pictures (`xN.webp`, `xN-b.webp`, only the ones this quiz uses, fetched in the lobby), one CSS animation of transform and opacity. No WebGL, no blur, no script per frame. Low motion or pictures not loaded: the still, or a plain ×N. While answering, a small ×2 / ×3 / ×4 stays in the header on both screens.
- Sound: reuse existing sounds of `sound.md`: air on the way in, a soft solid card contact as the number faces the room (t = 1.2 s), air on the way out (2.3 s). No new sounds.

## Checks, and how many pictures
Budget: 8 sheets opened in the whole phase, critic included. Prove by text first (build, overflow sweep, contrast, console), look second. Suggested: 1 after step 2, 1 after step 3, 1 for the card in place, 2 for step 5, 1 critic, 1 after fixes. Don't re-check the card or the grounds themselves.

## Done when
- [ ] core tests: ×3 and ×4 score, boost timing, skip, reload, no leak during boost, race and tug rule, hidden board for 3, 4, 5 and a short quiz, no rank sent to phones while hidden, theme round trip through save, zip and share
- [ ] e2e: a classic game with one ×2 and one ×4 question; joining by invite link lands on the name; a 1366×768 player answers with the keyboard; `/` on wide and narrow screens
- [ ] sweep spec: 0 overflow in both themes at 1920×1080, 1366×768, 1024×768, 820×1180, 360×640, 320×568; contrast script passes for all themes; budgets pass
- [ ] `grep -rn "Unbounded\|Lexend\|--grass\|--sky\|--wall" apps/web/src` finds nothing (the picker's maps excepted)
- [ ] `critic` compares one sheet with a sheet of the preview, defects fixed; DESIGN.md describes the result in place, the old town is gone from it

## Not now
- 3D scenes in lobby and podium, wardrobe, big rare moments, ending film, uploading own backgrounds, new modes, new sounds

## Log
