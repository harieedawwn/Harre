# DESIGN (locked target: docs/design/lookbook/index.html; 3D: docs/spec/art-kit.md)

## Concept
"Lookbook": a fashion shoot in class. The app is a dark, quiet gallery; each quiz is a colour. Opening a quiz floods the screen with its hue and backdrop, the pupils' 3D avatars are the models, type is wide and heavy, controls are square-shouldered and plain. Kahoot's energy without the kindergarten. Signature moments: colour spreading into the answers, the ×2 / ×3 / ×4 card, the rare moments.
| Surface | How loud |
|---|---|
| Home, creator, settings, class tools | charcoal; the only colour is the quizzes' own covers |
| Chooser, lobby, podium | the quiz's ground, large avatars, huge type |
| Question, reveal, board, explain | the ground darkened, colour only in the four answers. No 3D behind text |
| Picker, tug, race | the 3D yard is the screen; text sits on solid steps of the hue |
| Player (phone, tablet, laptop) | the quiz's hue, one thing per screen, no 3D engine; the pads take all the space there is |

## Fonts
- **Archivo** for everything (OFL, Vietnamese verified). Display, numbers, letters: wdth 118, wght 850, letter-spacing -0.025em, line-height ≥ 1.12. Text: wdth 100, wght 400–700. No round or bubbly face anywhere.
- Formulas: KaTeX + mhchem, with the text parts inheriting the host font and weight:
  `.katex{font:inherit;letter-spacing:0;white-space:nowrap} .katex .mathrm,.katex .textrm{font-family:inherit;font-weight:inherit}`
- Changing numbers use `font-variant-numeric: tabular-nums`.

## Palette (OKLCH; exact values in the preview's :root)
- One ramp `--g0…--g5` built from `--h` and `--c`, re-declared by the class `t`, so any part of a page can carry another quiz's colour. g0 darkest ground and dark ink, g1 quiet controls, g2 page, g3 surfaces and bars, g4 selected, g5 light tint. White is the primary button, the leader's row and the text.
- App: 262 / .014 (charcoal). Quizzes: ink 258/.105, sea 222/.08, emerald 172/.072, moss 132/.07, bronze 62/.075, brick 34/.095, wine 8/.105, plum 318/.09.
- **Grounds** `silk blocks class hill track`: grey pictures in `/ground/`, painted by the class `gr` (screen with g0, multiply with the hue). Made by `tools/ground.py`: silk and blocks from code, the other three from the user's Gemini pictures. Behind text they get the `dim` layer.
- Answers: A red (hue 25), B blue (262), C amber (78), D green (156), deeper than before; dark text on amber, white on the others, 4.5:1 at any size. Teams add teal (205) and orange (45–50).
- Deep is the default. The light theme is a switch for weak projectors: question, reveal, board and explain on a near-white sheet of the hue with dark ink.
- A score bar ends before the score column; only the leader's fills the row. A line never starts with a dash (`nb()` in `host/Words`). Posts waiting for approval are a number on the stage; their text shows only when the teacher opens the list.

## Layout
Host frame (`host/shell`): the screen on top, one bar below. In the bar: menu left, room code, actions right; the primary button is always the bottom-right one. Forms and editor share it.
Projector canvas (`Stage fluid`): at least 1600×900 and as wide or tall as the box, so 4:3 and 16:10 projectors have no dead bands; a phone held upright gets a 760-wide portrait canvas with one column of answers. The picker fills the screen above the bar with the 3D world.
Question screen at 1600×900:
- Header at top 40px: "Câu" (Archivo 650 30px, ink 82%), the number (Archivo display 44px, ink), "/12" (Archivo display 32px, ink 82%), all baseline-aligned; on the right, "x/42 đã trả lời", then the timer (Archivo display 56px, turning red with a 1.25→1 pulse in the last 5 s).
- Timer track: 8px, at top 112px.
- Question block from top 150px, height 250px: Archivo display 54px.
- Answers: a 2×2 grid, gap 18px, radius 11px, a full-height letter block 118px wide, text weight 700 33px.

Phone: body 15–16px, titles 20–24, controls 46–48 high, 10px gaps; only the pads are big (2×2 letters, Archivo display, 36–84px with the space). Counter top-left, seconds top-right, own name and connection state in one line at the bottom. Sideways, the width goes to the pads. No helper sentences. After a reload the chosen pad is ringed again.
Editor: question list, form, projector tile live beside it (the real component); under 1180px the tile moves above the form, under 760px the list becomes a row of numbers.

## Tile states
- Idle (before the fill): a tint of 16% colour mixed into bg, a 3px inset outline in the tile colour, ink text, and a solid badge.
- Filled: the solid colour plus an inset bottom shade (`inset 0 -8px 0 oklch(0 0 0/.2)`) and white text (--on3 on amber, --on4 on green).
- Wrong after reveal: the fill drained back to idle, then dimmed gently: brightness(.82) saturate(.7), opacity 1, a light inset shade.
- Correct: never scaled and no outer ring. It keeps the fill, lifts 3px with a soft shadow (0 10px 24px oklch(0 0 0/.18)) and gets an inset 3px light ring. The "Đáp án đúng" tag straddles the top-left edge and stays inside the grid gap.
- Distribution bar along the bottom with the count bottom-right (Archivo display 30px).

## Motion (GSAP on the projector only; times at level high; medium ×0.85)
Intro "Loang màu", about 2.1 s:
- Four soft colour pools (each answer colour at 42% fading to transparent, 1400px) grow from the four corners: scale .2→1, 1.1 s power2.out, stagger .08.
- A giant question number (display 420px) appears as an outline (an SVG filter on the solid glyph, never text-stroke; .5 s expo.out at .12), fills from the bottom with `clip-path inset` (.75 s power3.inOut at .38), and the outline fades at 1.1.
- The number flies onto the header counter number: x/y plus scale 44/420, .8 s expo.inOut at 1.25. It swaps for the real header number at 2.05. The pools fade out over .7 s from 1.3.
- The question starts at 1.35: words go from blur(12px) y18 to sharp, .7 s power3.out, stagger .035. The other header parts come in from y -14 at +.55.
- Tiles fade from scale .96 (.45 s, stagger .06). At +.55 all four fills spread at once: `clip-path circle(0→160%)`, starting from the inner edge (A and C at 100% 50%; B and D at 0% 50%), .95 s **expo.inOut** (slow, fast in the middle, soft landing). The text turns white at the midpoint.

Reveal:
- Hitstop 90 ms (medium 60, low 0).
- Wrong fills drain back toward their inner edge: circle 160%→0, .8 s expo.inOut. Text returns to ink at +.4. The tiles dim to brightness .82 and saturate .7 over .5 s.
- Correct tile: lifts 3px (spring .55 s), shadow and inner ring fade in .5 s. Tag pops with back.out(2) at +.55.
- Screen shake of 6px with trauma², 380 ms, at level high only.
- Bars: expo.out .8 s, stagger .06 at +.5. Counts roll .8 s power3.out. The phone result appears at +.75.

Rules kept from the draft: entrances ease-out, nothing scales from 0, press scale .97, exits shorter, no idle loops, bounce only on the correct answer, the podium and catches.

Levels:
- high: everything.
- medium: ×0.85, no shake.
- low: no intro, fades of 180 ms only, fills and states set instantly.
- off: instant.
- prefers-reduced-motion maps to low.

Between screens (View Transitions, `shell/vt.ts`; instant when motion is off): the old screen fades .16 s, the new one comes in .34 s, and shared elements travel .46 s ease-in-out: quiz cover home → chooser, mode cover → lobby backdrop, room code lobby → bar.
Board: rows come in at last question's order, bars and numbers grow, then rows climb to their new rank. A moment (`HostView.moment`) is one line with the pupil's figure under the title, staged before the climb; never a pop-up.
Podium: 3rd, 2nd, 1st rise in turn, confetti in the answer hues once, high level only.

Phone (motion 2/5): a tap gives a white 28% ripple from the touch point (.45 s), the chosen tile gets a ring, and the others drop to .35 opacity with saturate .5. Screens crossfade 200 ms with scale .98→1.

## Screens that carry the flow (learned from Kahoot and similar; patterns, not their artwork)
- One path: pick a quiz → pick a mode from illustrated cards with a one-line rule → lobby. Class tools skip the quiz step. Two clicks from home to a lobby.
- The lobby shows QR, short link and code huge, readable from the last row; each new player drops in with their avatar and name. In every later phase a slim strip keeps the code visible while the room is open.
- The host always has exactly one primary button, same corner on every screen; Space or → presses it. Rare controls (skip, kick, lock, settings) sit in one menu.
- Game over offers three next steps: play again, another mode, another quiz, with the same players still in the room.
- Remotes bounce: presses closer than 350 ms count once. The editor keeps Space and → for typing.
- Library cards show cover, title, number of questions, last played. Empty library: one button to make a quiz, one to import.
- Transitions between screens share an element (code, number, avatar, card) instead of cutting to a new page.

## ×2 ×3 ×4 moment (3.0 s, before the intro)
The screen that is there goes out of focus and nearly black at the edges, with a pool of the card's colour in the middle. One enamelled metal card, blue, violet or red, swings in from the right on a spring and turns once from back to front, less than a full turn. "Nhân Đôi Điểm" / "Nhân Ba Điểm" / "Nhân Bốn Điểm" pops over its lower edge word by word: white, heavy, with a coloured edge and a deep shadow. The card dips and is thrown up and out. A light in the card's colour stays on the frame of the screen for the whole question, on projector and phones, and goes when the board comes. This light is the one glow in the product; it always means "worth more". The violet is enamel, not the banned neon.

## Question to question
The projector blurs over: the old screen loses focus and swells a little (.42 s), the new one comes into focus (.7 s, starting .26 s in). Phones crossfade.

## Bans
- Flat drawn towns, clouds, houses, trees or little flat people as decoration; round bubbly type; pill buttons and thick bottom shades; pastel or cream pages.
- Emoji as UI, neon purple and glass cards, the AI landing-page look, Be Vietnam Pro, robotic linear slides, bounce everywhere, bells, folk drums and ASMR.
- Solid bright colour bars sweeping across the screen.
- Thin light-beam sweeps.
- Flashes, blinks or full-stage colour washes on reveal.
- Cringe helper sentences on the phone.
- Formulas in a different font or weight from the surrounding text.

## Mascot
The rabbit is used **only as the app icon** (traced from assets/brand/source/face-front.png into apps/web/public/icon.svg; maskable, apple-touch and og.png come from it). The logo beside the app name counts as the icon. It does not appear on any screen. The hide-and-seek seeker is a person, not the rabbit.
