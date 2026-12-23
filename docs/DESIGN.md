# DESIGN (base locked 2026-12-20, extended 2026-12-23 with the 3D world; reference: docs/design/taste-gate-final.html for the question screen, docs/spec/art-kit.md for 3D)

## Concept
"Sân khấu" (stage): a quiz show set seen in calm light. The background is flat, with one faint light from above. On the question screen colour lives in the four answer tiles and nowhere else. The signature moment is colour spreading into the answers and draining from the wrong ones.

Around the questions there is one world: a small, bright toy town (art-kit.md) where everyone's avatar lives. It carries home, lobby, mode screens, picker and podium, and it is what makes Harre recognisable.
| Surface | How loud |
|---|---|
| Question, reveal, board, explain | calm stage, exactly as locked below. No 3D behind text |
| Lobby, podium, tug, race, cup, picker | the 3D world is the screen; text sits on solid surfaces from tokens.css, never on glass |
| Home, mode chooser | flat page; each mode and quiz has a cover rendered from the same world |
| Editor, settings | quiet tool, dense and clear, same type and controls |
| Phone | no 3D engine; avatars are pre-rendered layers of the same models |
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
- Answer colours: A red (hue 25), B blue (258), C amber (78, with dark text --on3), D green (152). Correct badge: --win green.
- Ink and muted text are tinted toward the hue of the indigo, never pure grey.

## Layout (projector canvas 1600×900, scaled to fit, letterboxed)
- Header at top 40px: "Câu" (Lexend 600 30px, ink 82%), the number (Unbounded 800 44px, ink), "/12" (Unbounded 600 32px, ink 82%), all baseline-aligned; on the right, "x/42 đã trả lời", then the timer (Unbounded 800 56px, turning red with a 1.25→1 pulse in the last 5 s).
- Timer track: 8px, at top 112px.
- Question block from top 150px, height 250px: Unbounded 800 54px.
- Answers: a 2×2 grid, gap 22px, radius 22px, 68px letter badge, Lexend 600 32px.
- Phone: a 2×2 pad of letters (Unbounded 800 64px), counter "Câu 3/12" top-left, seconds top-right. No helper sentences.

## Tile states
- Idle (before the fill): a tint of 16% colour mixed into bg, a 3px inset outline in the tile colour, ink text, and a solid badge.
- Filled: the solid colour plus an inset bottom shade (`inset 0 -8px 0 oklch(0 0 0/.2)`) and white text (--on3 on amber).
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

Rules kept from the draft: entrances ease-out, nothing scales from 0, press scale .96–.97, exits shorter, no idle loops, bounce only on the correct answer, the podium and catches.

Levels:
- high: everything.
- medium: ×0.85, no shake.
- low: no intro, fades of 180 ms only, fills and states set instantly.
- off: instant.
- prefers-reduced-motion maps to low.

Phone (motion 2/5): a tap gives a white 28% ripple from the touch point (.45 s), the chosen tile gets a ring, and the others drop to .35 opacity with saturate .5. Screens crossfade 200 ms with scale .98→1.

## Screens that carry the flow (learned from Kahoot and similar; patterns, not their artwork)
- One path: pick a quiz → pick a mode from illustrated cards with a one-line rule → lobby. Class tools skip the quiz step. Two clicks from home to a lobby.
- The lobby shows QR, short link and code huge, readable from the last row; each new player drops in with their avatar and name. In every later phase a slim strip keeps the code visible while the room is open.
- The host always has exactly one primary button, same corner on every screen; Space or → presses it. Rare controls (skip, kick, lock, settings) sit in one menu.
- Game over offers three next steps: play again, another mode, another quiz, with the same players still in the room.
- Library cards show cover, title, number of questions, last played. Empty library: one button to make a quiz, one to import.
- Transitions between screens share an element (code, number, avatar, card) instead of cutting to a new page.

## Bans (unchanged, plus what the gate taught)
- The original bans still hold: emoji as UI, neon purple and glass cards, the AI landing-page look, Be Vietnam Pro, robotic linear slides, bounce everywhere, bells, folk drums and ASMR.
- New from the gate:
  - Solid bright colour bars sweeping across the screen.
  - Thin light-beam sweeps.
  - Flashes, blinks or full-stage colour washes on reveal.
  - Cringe helper sentences on the phone.
  - Formulas in a different font or weight from the surrounding text.

## Mascot
The rabbit is used **only as the app icon** (assets/brand/source/face-front.png). It does not appear on any screen. The hide-and-seek seeker is a person, not the rabbit.
