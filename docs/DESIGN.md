# DESIGN (reference: docs/design/taste-gate-final.html for the question screen, docs/spec/art-kit.md for 3D)

## Concept
"Sân khấu" (stage): a quiz show set seen in calm light. The background is flat, with one faint light from above. On the question screen colour lives in the four answer tiles and nowhere else. The signature moment is colour spreading into the answers and draining from the wrong ones.

Around the questions there is one world: a small, bright toy town (art-kit.md) where everyone's avatar lives. It carries home, lobby, mode screens, picker and podium, and it is what makes Harre recognisable.
| Surface | How loud |
|---|---|
| Question, reveal, board, explain | calm stage, exactly as locked below. No 3D behind text |
| Lobby, podium, tug, race, cup, picker | the 3D world is the screen; text sits on solid surfaces from tokens.css, never on glass |
| Home, mode chooser | flat page; each mode and quiz has a cover from the same world (`<Cover id>`: flat town drawn from tokens until the 3D renders replace it; `<Backdrop>` behind lobby and podium) |
| Editor, settings | quiet tool, dense and clear, same type and controls |
| Phone | no 3D engine; a light SVG figure (`ui/Figure`) stands in until avatars come as pre-rendered layers of the same models |
One set of colours joins 2D and 3D: map and outfits use the answer hues, softened, plus natural greens and warm wood.

## Fonts (Google Fonts, Vietnamese subset verified)
- Display, numbers and answer letters: **Unbounded** 600/800, letter-spacing -0.02 to -0.03em, line-height ≥ 1.2 when wrapping Vietnamese.
- Body, answers and labels: **Lexend** 400/600.
- Formulas: KaTeX + mhchem, with the text parts inheriting the host font and weight:
  `.katex{font:inherit;letter-spacing:0;white-space:nowrap} .katex .mathrm,.katex .textrm{font-family:inherit;font-weight:inherit}`
- Changing numbers use `font-variant-numeric: tabular-nums`.

## Palette (OKLCH, light / dark via light-dark(); see tokens.css)
- Page and stage: warm white (L .985, hue 85) / deep indigo (L .20, C .045, hue 275).
- Top light: a radial gradient (60% 45% at 50% -8%) of --light into transparent. This is the only gradient on the screen.
- Answer colours: A red (hue 25), B blue (258), C amber (78), D green (152); teams add teal (205) and orange (45–50). Text on them reaches 4.5:1 at any size: white on red and blue, dark on amber (--on3) and green (--on4); teal and orange carry white in light, --on4 in dark. Correct badge: --win-solid.
- Town colours (--sky, --grass, --leaf, --wood, --wall, --t1…--t4) are the answer hues softened; windows light up in the dark theme. Used only in covers, backdrop and figures.
- Tints of an answer or team colour on a surface are mixed `in oklab` (in oklch the hue drifts to purple on the dark page). Text plates standing in the town use --plate, not --surf.
- A score bar ends before the score column; only the leader's fills the row. A line never starts with a dash (`nb()` in `host/Words`). Posts waiting for approval are a number on the stage; their text shows only when the teacher opens the list.
- --soft is the fill of quiet controls, --lift the one shadow of floating panels.
- Ink and muted text are tinted toward the hue of the indigo, never pure grey.

## Layout
Host frame (`host/shell`): the screen on top, one bar below. In the bar: menu left, room code, actions right; the primary button is always the bottom-right one. Forms and editor share it.
Projector canvas (`Stage fluid`): at least 1600×900 and as wide or tall as the box, so 4:3 and 16:10 projectors have no dead bands; a phone held upright gets a 760-wide portrait canvas with one column of answers. The picker fills the screen above the bar with the 3D world.
Question screen at 1600×900:
- Header at top 40px: "Câu" (Lexend 600 30px, ink 82%), the number (Unbounded 800 44px, ink), "/12" (Unbounded 600 32px, ink 82%), all baseline-aligned; on the right, "x/42 đã trả lời", then the timer (Unbounded 800 56px, turning red with a 1.25→1 pulse in the last 5 s).
- Timer track: 8px, at top 112px.
- Question block from top 150px, height 250px: Unbounded 800 54px.
- Answers: a 2×2 grid, gap 22px, radius 22px, 68px letter badge, Lexend 600 32px.

Phone: body 15–16px, titles 20–24, controls 46–48 high, 10px gaps; only the pads are big (2×2 letters, Unbounded 800, 36–84px with the space). Counter top-left, seconds top-right, own name and connection state in one line at the bottom. Sideways, the width goes to the pads. No helper sentences. After a reload the chosen pad is ringed again.
Editor: question list, form, projector tile live beside it (the real component); under 1180px the tile moves above the form, under 760px the list becomes a row of numbers.

## Tile states
- Idle (before the fill): a tint of 16% colour mixed into bg, a 3px inset outline in the tile colour, ink text, and a solid badge.
- Filled: the solid colour plus an inset bottom shade (`inset 0 -8px 0 oklch(0 0 0/.2)`) and white text (--on3 on amber, --on4 on green).
- Wrong after reveal: the fill drained back to idle, then dimmed gently: brightness(.82) saturate(.7), opacity 1, a light inset shade.
- Correct: never scaled and no outer ring. It keeps the fill, lifts 3px with a soft shadow (0 10px 24px oklch(0 0 0/.18)) and gets an inset 3px light ring. The "Đáp án đúng" tag straddles the top-left edge and stays inside the grid gap.
- Distribution bar along the bottom with the count bottom-right (Unbounded 800 30px).

## Motion (GSAP on the projector only; times at level high; medium ×0.85)
Intro "Loang màu", about 2.1 s:
- Four soft colour pools (each answer colour at 42% fading to transparent, 1400px) grow from the four corners: scale .2→1, 1.1 s power2.out, stagger .08.
- A giant question number (Unbounded 420px) appears as an outline (an SVG filter on the solid glyph, never text-stroke; .5 s expo.out at .12), fills from the bottom with `clip-path inset` (.75 s power3.inOut at .38), and the outline fades at 1.1.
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

## Bans
- Emoji as UI, neon purple and glass cards, the AI landing-page look, Be Vietnam Pro, robotic linear slides, bounce everywhere, bells, folk drums and ASMR.
- Solid bright colour bars sweeping across the screen.
- Thin light-beam sweeps.
- Flashes, blinks or full-stage colour washes on reveal.
- Cringe helper sentences on the phone.
- Formulas in a different font or weight from the surrounding text.

## Mascot
The rabbit is used **only as the app icon** (traced from assets/brand/source/face-front.png into apps/web/public/icon.svg; maskable, apple-touch and og.png come from it). The logo beside the app name counts as the icon. It does not appear on any screen. The hide-and-seek seeker is a person, not the rabbit.
