Status: TODO
Needs: P11, P12, P13, P14, P15
Touches: apps/web/src/**, apps/web/public/**, apps/web/e2e/**, packages/core/src/**, worker/src/**, tools/**, docs/**
Model: Opus 5.6 · medium — whole-app restyle from a locked, working preview, plus one small game rule
Chain: no
Deploy: yes
Read: docs/DESIGN.md, docs/spec/quiz-format.md, docs/spec/protocol.md

# P16 · Giao diện Lookbook và màn Nhân Đôi / Nhân Ba Điểm

## Goal
Harre stops looking like a kindergarten app. Every screen looks like a fashion lookbook: one deep hue, a studio backdrop, big wide type, square-shouldered buttons, the 3D avatars as the models. And a question worth ×2 or ×3 gets a three-second entrance the class waits for.

## The look is already decided
`docs/design/lookbook.html` is the locked target and it is real code: tokens, layouts, buttons, tiles, board, phones and the whole GSAP timeline (`boost()`). Port it; don't redesign it. Skip its base64 `.a-…` lines when reading (`grep -v base64`). It shows home, chooser, lobby, question, board, phone join, pads, result, ×2 on the phone. Screens it doesn't show (editor, menu, settings, dialogs, poll, wall, split, teams, cup, awards, podium) are built from the same tokens and parts.

Work in this order, because each step makes the next one mostly free:
1. `tokens.css` and `ui/base`: colours, font, radii, buttons, tiles, pads. Most screens change by themselves.
2. Ground image and covers: `<Backdrop>` and `<Cover>` lose the flat town.
3. Home, chooser, lobby, board, phone screens.
4. Everything else, from one sheet of all states: fix only what looks wrong.
5. ×2 / ×3.

## Fixed: look
- One hue from `--h` and `--c`; no second place holds a colour of that ramp. Default is Xanh mực (258, .105).
- Ground: `/ground/host.webp` and `/ground/phone.webp` (already there; the user will replace the files later with the same names, so no code may depend on the picture). Never an SVG scene.
- Type: Archivo, one family. Display = wide and heavy (wdth 118, wght 850); text wdth 100. Self-hosted, Latin + Vietnamese. Phone fonts total no more than today: subset static instances with fonttools.
- Deep is the default for everybody. The light theme stays as the menu switch for weak projectors: ground stays, but question, reveal, board and explain sit on a near-white sheet of the same hue with dark ink.
- Buttons: radius about 8px at 1080p, weight 800, no bottom shade, no pill. White = the one primary action, dark step of the hue = the rest. Same corner rules as now.
- Answer tiles: full-height letter block, radius as buttons, no inset bottom shade. The reveal logic of DESIGN.md stays, re-expressed for the deep ground.
- Covers are avatars on a step of the hue: cut-outs in `/3d/cut/*.webp`, more with `tools/3d/cut.mjs` (one line per picture). Each mode and class tool gets a pose that says what it is. Flat `Figure` people disappear from home, chooser and front pages; P17 replaces them inside the game.
- Contrast 4.5:1 for text (`tools/contrast.mjs`), 320 px phones, 4:3 and portrait keep working. Phone JS and first-load budgets hold.

## Fixed: ×2 / ×3
- `points` gains `"triple"` (score ×3) in schema, protocol, editor, `quiz-format.md`, `ai-guide.md`, sample quiz. Format version stays 1; old files stay valid.
- WHEN a scored question has `double` or `triple` THE SYSTEM SHALL run a boost step of 3.0 s before its normal intro, in every quiz mode. The answer clock starts after the intro as today. The host's advance key skips it. No question text or media goes to anyone early because of it. A reload in the middle lands in the right place.
- Projector: the `boost()` timeline: curtain in the hue, one "1000" card drops, splits into two or three, dark band, letters rise, ×2 stamp, cards fly off into the question. Title exactly "Nhân Đôi Điểm" / "Nhân Ba Điểm". Motion low or reduced: a still for 1.5 s. Improve its beauty if you see how; keep its length and idea.
- Phone: ×2 or ×3 with the title, still image, no GSAP. While answering, a small ×2 / ×3 stays visible in the header on both screens.
- Sound: reuse existing sounds from `sound.md` on card drop, split and stamp. No new sounds.
- Race reads speed from points ÷ 1000, clamped at 1 (`race/reducer.ts`), so today a double question only looks "fast". Take speed from the unboosted points, then multiply the step by 2 or 3; the finish stays at 100. Tug keeps its ±40 clamp.

## Checks, and how many pictures
Budget: 8 sheets opened in the whole phase, critic included. Prove by text first (build, overflow sweep, contrast, console), look second. Suggested: 1 after step 1, 1 after step 3, 2 for step 4, 1 for the boost (6 frames across 3 s on one sheet), 1 critic, 1 after fixes.

## Done when
- [ ] core tests: ×3 score, boost step timing, skip, reload, no leak of the question during boost, race and tug rule
- [ ] e2e of the classic game passes with one double and one triple question; the sweep spec has 0 overflow in both themes at 1600×900, 1024×768, 360×640, 320×568
- [ ] `grep -rn "Unbounded\|Lexend\|--grass\|--sky\|--wall" apps/web/src` finds nothing (P12's maps excepted)
- [ ] contrast and budgets pass; `critic` compares one sheet with a sheet of the preview, defects fixed
- [ ] DESIGN.md describes the result in place (question sizes, tile states, theme rule); the old town is gone from it

## Not now
- 3D scenes in lobby and podium, wardrobe, cutscene, new modes, new sounds

## Log
