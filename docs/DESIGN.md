# DESIGN (locked target: docs/design/lookbook/index.html; 3D: docs/spec/art-kit.md)

## Concept
"Lookbook": a fashion shoot in class. The app is a dark, quiet gallery; each quiz is a colour. Opening a quiz floods the screen with its hue and backdrop, the pupils' 3D avatars are the models, type is wide and heavy, controls are square-shouldered and plain. Kahoot's energy without the kindergarten. Signature moments: colour spreading into the answers, the ×2 / ×3 / ×4 card, the rare moments.
| Surface | How loud |
|---|---|
| Home, creator, settings, class tools | charcoal; the only colour is the quizzes' own covers |
| Chooser | the quiz's ground, large avatars, huge type |
| End of a game | three prints on a dark table in the hue, nothing else |
| Question, reveal, board, explain | the ground darkened, colour only in the four answers. No 3D behind text |
| Lobby | the 3D hall in the quiz's colour is the screen |
| Duels (cup) | a nearly black stage in the quiz's hue, two warm lights; the question in white between the two, the answers below |
| Picker, tug, race | the 3D yard is the screen; text sits on solid steps of the hue |
| Player (phone, tablet, laptop) | the quiz's hue, one thing per screen, no 3D engine except the figure you turn in the wardrobe; the pads take all the space there is |

## Fonts
- **Archivo** for everything (OFL, Vietnamese verified). Display, numbers, letters: wdth 118, wght 850 (`--font-display`, cut as its own family "Archivo Wide"), letter-spacing -0.025em, line-height ≥ 1.12. Text: wdth 100, wght 400 and 700. `tools/fonts.py` makes the static Latin and Vietnamese files, 54 KB in all on the phone. No round or bubbly face anywhere.
- **Who gets the display cut**: titles, numbers and letters. A title is the one line a screen or a card is about (its name, the question, the topic, a name on a print, the line of the film). Never a sentence, a hint, a label of a field, a counter with words ("40/45 đã trốn") or a button: those are Archivo 700.
- While the files load, text shows in a system face set to the same widths (`Archivo Fallback` in `ui/fonts.css`); the display cut waits for its file. Four files are preloaded. `tools/fonts_check.mjs` lists every glyph drawn by another font; text of ours never goes into a native `title` tooltip, which the system draws in its own font.
- Formulas: KaTeX + mhchem, with the text parts inheriting the host font and weight:
  `.katex{font:inherit;letter-spacing:0;white-space:nowrap} .katex .mathrm,.katex .textrm{font-family:inherit;font-weight:inherit}`
- Changing numbers use `font-variant-numeric: tabular-nums`.

## Palette (OKLCH; exact values in `ui/tokens.css`)
- One ramp `--g0…--g5` built from `--h` and `--c`. `data-color` and `data-ground` on `:root` (`useTheme`) paint the window; on any box they give that part another quiz's colour. g0 page, sheet and dark ink, g1 quiet controls and tiles, g2 raised or pressed, g3 bars, g4 strong, g5 light tint. White is the primary button, the leader's row and the text.
- App: 262 / .014 (charcoal). Quizzes: ink 258/.105, sea 222/.08, emerald 172/.072, moss 132/.07, bronze 62/.075, brick 34/.095, wine 8/.105, plum 318/.09.
- **Grounds** `silk blocks class hill track`: grey pictures in `/ground/`, painted by the class `gr` (screen with g0, multiply with the hue); an upright phone gets the `-m` cut. Made by `tools/ground.py`: silk and blocks from code, the other three from the user's Gemini pictures. Behind text they get the `dim` layer.
- Answers: A red (hue 25), B blue (262), C amber (78), D green (156), E teal (205), F orange-brown (50). White text on all six, 4.5:1 at any size, except amber: a deeper yellow-gold (never brown or orange) where white needs 4:1 on the solid letter block (a shade deeper than the tile) and 2.6:1 on the tile, with weight 700 and a very soft dark shadow. Teams use the same six.
- Deep is the default. The light theme is a menu switch for weak projectors: question, reveal, board and explain on a near-white sheet of the hue with dark ink (`.lite`), the ground stays around it. Home, lobby, the table and phones are always deep.
- `tools/contrast.mjs` reads real pixels in 8 colours × 5 grounds; run it after touching a token or a ground.
- A score bar ends before the score column; only the leader's fills the row. A line never starts with a dash (`nb()` in `host/Words`). Posts waiting for approval are a number on the stage; their text shows only when the teacher opens the list.

## Layout
Host frame (`host/shell`): the screen on top, one bar below. In the bar: menu and a quiet "Rời phòng" left (in every phase; asks once when people are in the room), room code, actions right (the address beside the code is there whole or not at all); the primary button is always the bottom-right one. Forms and editor share it.
Projector canvas (`Stage fluid`): at least 1600×900 and as wide or tall as the box, so 4:3 and 16:10 projectors have no dead bands; a phone held upright gets a 760-wide portrait canvas with one column of answers. The picker fills the screen above the bar with the 3D world.
Home: name, code field, "new quiz"; the latest quiz as one wide cover with two models, four more beside it, the rest in rows; class tools below. Question library: the editor's charcoal, a dense list, one question or the chosen ones in a pane beside it (over it on a phone); a pressed filter gets a ring, white stays for the primary button. Chooser: five posters with the marked mode's line beside the title, each a render of what the mode is (`tools/3d/covers.mjs`; the class tools have a wide one below their name), a click opens the lobby, the last mode is marked. Between two games: "Chơi gì tiếp?" with the quiz as a wide disc on top, the five mode posters, the class tools (modes.md "Same room, next game"). Lobby: the hall in the quiz's colour fills the screen; code 200px and QR 256px stand on its plain upper wall, the class below, names small over the heads on see-through black, like in Minecraft (white when the hand is up); one quiet button seats everybody. A speaker is shown from the front, the rest of the picture goes dark, the name in 104px beside them. Without 3D: the picture of the hall with portraits. Team lobbies: one column per team with − and + in its coloured head; pick up a portrait and every other team turns into one button in its colour.
Tug: the yard with the clock on a plate (72px) between the two team names, names over the heads on the same see-through black as in the hall, all members of a team in a plate as wide as its words; everybody on the rope up to 25 a team, hands closed round it, the rope always beside the bodies. Up to six a team one picture stands and goes along a third of the way; above that a director cuts between the whole row, the flag, a ride along the faces, the ground, the last one and single faces, with a thin strip below that always shows where the flag is. No numbers fly. It begins in the dark: seen from close by, the front two or three of both teams walk in with only edges of light on them and take the rope from the ground; it goes tight, a cut to the whole field, and the light opens (4 s). The plates with the members come with the light. At the end the rope gives way: one side goes over man by man, a cut, and the winners look at the rope in their hands before they understand it.
Race: the 3D run fills the screen above the bar, and nothing else is on it but short names over the heads and one thin strip at the lower edge with everybody on the whole way. They line up in the half dark, shake out their legs and go down into the start as the light opens. Then the world goes by: school yard, a street of trees, the ground with its stands, boards with the metres, and the class at the edge of the track, always a little further on. Power shows in the body (it leans, jog turns into sprint, dust), a wrong answer as a stumble; no numbers fly. The camera is a director: a shot holds at least 5 s unless something bigger happens, it cuts between different angles and only glides within one, everybody always runs to the right. The first ones over the line run out the farthest, so nobody stands before anybody.
Tea shop, the three stations on the phone: one shop in the quiz's hue (same tiles, cream boards, steel), seen with one's own eyes. Nothing is explained in words: orders are notes on a string, the clock has hands, amounts are seen, digits stand only on the tea machine, and a hand shows every movement once. Right and wrong: green or red along the edge, and the machine lives or coughs. **Hands** are mittens with one thumb and a sleeve of the own outfit. Arms have one fixed length and never stretch (the user's rule): the left hand does the left side, the right hand the right, a thing carried across goes from hand to hand, and for what is high the view rises a little (at most 3 % of the picture) and comes back. In front of a guest a bag is held below the face. Packing tells itself: lift down into the open bag, two grips fold it, a stamp puts the sticker on. Questions take the lower half at once.
Hide-and-seek: when hiding ends the light goes out for real. Whoever hides is only a pair of eyes that blink in the dark, all alike; with the computer as seeker there is one pair in every place, taken or not. The torch finds them, they go wide, and the pupil steps out of the dark into the beam: only there does one see who it is, then the day comes back. Nobody is ever painted black.
Question screen at 1600×900:
- Header at top: "Câu 3 / 12" 27px left, "31 / 45 đã trả lời" in the middle, the timer (display 64px, red with a pulse in the last 5 s) right. A ×2, ×3 or ×4 question keeps its small card beside the timer.
- Question: display 58px, 34px lines for the choices.
- Answers: a 2×2 grid, gap 18px, radius 11px, a full-height letter block 118px wide, text weight 700 34px.

Player (`play/`): the ground fills the window, side padding 14–48px with the width. Counter top-left, seconds top-right, name and score at the bottom. Fields and buttons are white blocks, 56 and 52px high; a model stands above the field before joining and on the result and end screens. In the lobby: the picture of the hall with your own portrait, twelve emotes as small figures, "Đổi đồ" for the wardrobe; while the class listens two large buttons. The result fills the screen green with the points at 54px. Pads take all the space left: 2×2, five or six pads three in a row when wider than tall. From 700 px everything grows with the window; there is no phone-shaped column. Keys 1–6 and A–F press pads, Enter sends. In tug and race the whole question is on the phone (`play/ask/`): question on top, answers and one button below, always in the same place; the question part alone scrolls when it is long, letters get smaller before anything else gives way. Right: ring and check on the tile, green bar around "Câu tiếp"; wrong: a cross on the own tile, the ring on the right one. New question in .14 s, no intro. On its side a phone has the question and the button left, the answers right. No helper sentences. After a reload the chosen pad is ringed again.
Editor: question list, form, and beside it the projector tile live (the real component) with the points as picture cards, 8 colour tiles and 5 ground tiles under it, no names; under 1180px these move above the form, under 760px the list becomes a row of numbers.

## Tile states
- Before the fill, and wrong after reveal: drained to g1; only the letter block keeps the (muted) colour.
- Filled: the solid colour, white text (on amber with the soft shadow `--ts3`).
- Correct: never scaled, no shadow. It keeps the fill and gets a 5px inset ring in the ink colour, with the "Đáp án đúng" tag in its top-right corner.
- In a duel the tag is a white tick on the corner of the letter block: long answers fill the tile.
- Distribution bar along the bottom with the count bottom-right (display 30px).

## Motion (GSAP on the projector only; times at level high; medium ×0.85)
Intro "Loang màu", about 2.1 s:
- A giant question number (display 420px) appears as an outline (an SVG filter on the solid glyph, never text-stroke; .5 s expo.out at .12), fills from the bottom with `clip-path inset` (.75 s power3.inOut at .38), and the outline fades at 1.1.
- The number flies onto the header counter number: x/y plus scale to the header's size, .8 s expo.inOut at 1.25. It swaps for the real header number at 2.05.
- The question starts at 1.35: words go from blur(12px) y18 to sharp, .7 s power3.out, stagger .035. The other header parts come in from y -14 at +.55.
- Tiles fade from scale .96 (.45 s, stagger .06). At +.55 all four fills spread at once: `clip-path circle(0→160%)`, starting from the letter block (0% 50%), .95 s **expo.inOut** (slow, fast in the middle, soft landing). The text turns white at the midpoint.

Reveal:
- Hitstop 90 ms (medium 60, low 0).
- Wrong fills drain back into the letter block: circle 160%→0, .8 s expo.inOut. Text returns to ink at +.4.
- Correct tile: the ring fades in over .5 s, the tag at +.4.
- Screen shake of 6px with trauma², 380 ms, at level high only.
- Bars: expo.out .8 s, stagger .06 at +.5. Counts roll .8 s power3.out. The phone result appears at +.75.

Rules kept from the draft: entrances ease-out, nothing scales from 0, press scale .97, exits shorter, no idle loops except the flame, bounce only on the correct answer and catches.

Levels:
- high: everything.
- medium: ×0.85, no shake.
- low: no intro, fades of 180 ms only, fills and states set instantly.
- off: instant.
- prefers-reduced-motion maps to low.

Between screens (View Transitions, `shell/vt.ts`; instant when motion is off): the old screen fades .16 s, the new one comes in .34 s, and shared elements travel .46 s ease-in-out: the quiz's ground home → chooser → lobby, room code lobby → bar.
Board: rows come in at last question's order, bars and numbers grow, then rows climb to their new rank. Five rows fill it; the rest is below (wheel, finger, arrow keys). **Flame** (`ui/Flame`, also on the phone's own result): from 3 right in a row, "+n" beside the name; three painted layers in a lopsided shape, bright red-orange outside so that it holds on dark, warm and white rows; bigger at 5 and 8 with a growing white-hot heart, one more tongue and sparks at 8. It sways on transform only, flares after the climb when the streak has grown, sinks and fades after a miss; a still picture at low. The one idle loop allowed on the projector, wanted by the user. A common moment (`HostView.moment`) is one line with the pupil's portrait in the header, staged before the climb; never a pop-up.
Rare moment (3 s before the board): the name as large as the wall allows in the light tone of the hue, people in 3D, one white line; the light comes up on them as they begin. Seven small ideas, each with its own way of looking: `solo` looks left and right, nobody else, me; `streak` brushes the dust off both shoulders; `jump` falls into the picture and lands on one hand, under the name; `lastUp` climbs over the lower edge of the picture; `close` two measure themselves back to back, as close as hair, hats and bags allow, and both cheat on their toes (each name on one line above them); `noneRight` five heads tipped to the question, then the same shrug (it is the question that was hard); `allRight` a wave through the whole class, then the photo with a white edge and one soft flash. Everything stands still at low.
**The final film** (14–24 s, classic, race and teams; `host/live/film/reel.ts`): an empty stage at night, acted in Blender (art-kit.md). Every place has a staging of its own: third runs past the light and has to come back into it, or looks round a curtain first; second sits on a crate in the dark and jumps down when the lamp finds them. What happened picks the winner's scene (the table in art-kit.md says exactly when): `duo`, the usual one: first and second walk out side by side, slowly, eyes shut, heads a little bowed, and do not look at each other; they stop, one a moment later, a breath, a small sign of hope in each; the light goes out, a beat of silence, the lamp opens on one of them (same score: on both), who feels it before the eyes open, looks, understands, and only then is glad; the other one breathes out, smiles and is glad with them, never crushed. Until the lamp nothing tells who it is. `winner`, the walk alone, in turn with it: steps in the dark, the shoes stop, the lamp opens on the face, then they understand it; `comeback` a run from far behind, hands on the knees, the head comes up: me?; `runaway` has been sitting on the edge of a crate for a while, legs over the front, when the other two come running in from outside the picture, out of breath; `team` three walk in together. Then the class photo: people who belong together, one too late, one with the eyes shut, and the picture goes in on the winner, who stands well before the others so that their head is clearly the largest; tall hats stand at the back. Nobody scored: only the class photo. A name stands beside the person as a title (in `comeback` on the other side than elsewhere; `runaway` gets no paper from above), or low under them, all on one line and the reason below it, when several are in the picture; never on a face. The line tells the rise ("Từ hạng 45 lên hạng 1"), never only the low place. Not at low or off, nor without 3D: those go straight to the table.
**The end is a photograph** (`host/film/Table.tsx`, for every quiz mode but the duels): the last picture freezes (shutter, one soft flash), shrinks into a print with a white border and is laid on a wooden table in the quiz's hue, a little crooked; the prints of second and third follow, smaller, each in a pose from their own scene. Sizes follow the place, the same place has the same size (`lay.ts`); faces and names are never covered. Then everything lies still and nothing runs behind it: the class takes a picture of this screen. Tug: one print per team, taken together. The only thing beside the photos is a tab at the right edge, 4 px wide to the eye and 48 × 96 px to the finger; click or Space opens "Chơi lại", "Màn hình chính" (asks once), "Bảng xếp hạng" (all places, scores and awards) and, smaller, the other mode, the other quiz (both lead to "Chơi gì tiếp?"), keeping the quiz. Space on the open tab closes it, so nobody starts a new game by accident. Without 3D, at low and off: the same table with flat portraits, no flash, no movement.
Duels (`host/cup/`, `host/live/duel.ts`): one stage from the first duel to the champion, built while the tree covers it. Entrance 3.2 s: the first walks into the light with their name on the other half, cut, the second, cut, both at their desks with a look at each other. In a question figures, name and score stand left and right, the ring turns where the four answers meet, and after it the faces of who chose what appear in that gap, so no text ever moves. One thing changes at a time. Between duels the whole tree (modes.md "cup"): portraits in thick mitred frames like a picture's, two halves running to the middle, one thing moving at a time, the only bounce where the winner lands; from the semi-finals on slower and darker around. The champion lands in the middle, then lifts the trophy on the stage. The camera only cuts or pushes in slowly.
Phone (motion 2/5): a tap gives a white 28% ripple from the touch point (.45 s), the chosen tile gets a ring, and the others drop to .3 opacity with saturate .5. Screens fade in 200 ms.

## Screens that carry the flow (learned from Kahoot and similar; patterns, not their artwork)
- One path: pick a quiz → pick a mode from five posters → lobby. Class tools skip the quiz step. Two clicks from home to a lobby.
- The lobby shows QR, short link and code huge, readable from the last row; each new player drops in with their avatar and name. In every later phase a slim strip keeps the code visible while the room is open.
- The host always has exactly one primary button, same corner on every screen; Space or → presses it. The table of photos is the exception. Rare controls (skip, kick, lock, settings) sit in one menu.
- Game over: the photos first, everything else behind one tab; the same players stay in the room.
- Remotes bounce: presses closer than 350 ms count once. The editor keeps Space and → for typing.
- Library covers show title, number of questions, last played. An empty library still has the sample quiz.
- Transitions between screens share an element (code, number, avatar, card) instead of cutting to a new page.

## ×2 ×3 ×4 moment (3.0 s, before the intro)
The screen that is there goes out of focus and nearly black at the edges, with a pool of the card's colour in the middle. One enamelled metal card, blue, violet or red, swings in from the right on a spring and turns once from back to front, less than a full turn. "Nhân Đôi Điểm" / "Nhân Ba Điểm" / "Nhân Bốn Điểm" pops over its lower edge word by word: white, heavy, with a coloured edge and a deep shadow. The card dips and is thrown up and out. A light in the card's colour stays on the frame of the screen for the whole question, on projector and phones, and goes when the board comes. This light is the one glow in the product; it always means "worth more". The violet is enamel, not the banned neon. Nothing is built when it starts: the card is a set of pictures on real planes moved by the compositor (`host/boost/`; pictures from `tools/3d/boost-cards.mjs`), and `weak()` machines get the dark without the blur.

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

## The hare
Below the end of the home of `/host` and of the phone's join page lies a plain encyclopedia infobox about hares, in English, white with a thin grey border and serif title: the one thing allowed to look like that. Nothing hints at it; a quick pull past the end opens it (`src/hare/`), scrolling to the end never does.

## Mascot
The rabbit is used **only as the app icon** (traced from assets/brand/source/face-front.png into apps/web/public/icon.svg; maskable, apple-touch and og.png come from it). The logo beside the app name counts as the icon. It does not appear on any screen. The hide-and-seek seeker is a person, not the rabbit.
