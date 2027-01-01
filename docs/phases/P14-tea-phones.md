Status: CLAIMED 2027-01-01T06:45Z
Needs: none
Touches: apps/web/src/three/tea/**, apps/web/src/play/station/**, apps/web/public/3d/tea/**, tools/3d/tea/**, apps/web/e2e/station.spec.ts
Model: Opus 5.6 · high — objects people hold in front of their face for two minutes; the user threw away the first cup
Chain: no
Deploy: yes
Read: docs/spec/tea.md, docs/design/tea/README.md, docs/spec/art-kit.md, docs/DESIGN.md, apps/web/src/three/README.md

# P14 · Trà sữa: ly, máy, ba căn phòng trên điện thoại

## Goal
A cup of bubble tea one wants to drink, and three rooms on the phone that feel like one shop. The play of the prototype stays; everything one sees is made new.

## Order of work, push after each
1. **The cup, alone**, until it is right. 2. Packing machine and hands. 3. The three rooms. 4. Wire to the room (contract of P13, pushed early; until then a fake room like `game.js`). 5. Drink screen.

## Fixed: the cup
- Look at real ones first (at most 5 web calls: how product renders and stylised food are built). What makes it believable: **the liquid fills the cup to the wall everywhere**, the wall is thin, the surface is level. In the prototype a narrow column stood in a wide empty cup: never again.
- Toppings lie inside, heaped on the ground or held in the drink, and one sees them because they press against the wall from within: they come out of the liquid's surface a little and stay behind the wall. Nothing outside the cup, nothing cut by it. Pearls are round, soft and shiny, pudding has its caramel, jelly lets light through, strawberries are slices with a pale heart.
- Milk tea has a soft gradient, the cover sits on the liquid with a soft edge and runs down inside. Three outlines: wedge, round cookie, swirl. One big highlight along the wall, a rim, a dome or flat lid with the straw through it. Big simple shapes, rounded edges, few details in the right place (big, middle, small in about 70 / 25 / 5).
- All 48 recipes checked side by side, small as on the last row's TV and large. Half-filled stages look right too.
- ≤ 2,500 triangles and ≤ 4 draw calls a cup on phone and TV. From Blender by script, or code; no transparency that flickers by sorting.
- Pictures of all 48 and of the 11 ingredients rendered from the same models (WebP, for notes, order screen and flat version).

## Fixed: the packing machine
One must understand it without a word: the cup stands on a small lift; a paper bag hangs open below it; the lift lowers the cup into the bag, two soft grips fold the top over, a stamp presses the shop's sticker on. Window in front, light inside, small lamps count up. Wrong: it shakes, coughs smoke, the lift brings the cup up again. The clear bag goes the same way.

## Fixed: hands
Mitten hands like a good toy: **one thumb, the rest one soft shape**, a clear wrist and a sleeve in the colour of the player's outfit. They take, hold, pull and press what the finger does, arrive just before the thing moves, and rest at the lower edge. Poses are few and clean; no fingers.

## Fixed: the rooms
- One shop: same wall, counter, belts and steel in all three; what leaves one room enters the next from the right side. Walls with a quiet pattern (tiles, a painted band, a shelf with two or three things), nothing loud behind what one works with. Colour of the quiz is the wall, in light and dark of one tone.
- Amounts are seen: tanks, bowls, bottles go down; small digits only on the tea machine.
- Orders are notes on a string with a peg, they swing when one is added and run off when done. Clock with hands. Own count of cups. Nothing else on the screen, no labels, no hints; the first time a station is played, a hand shows each movement once, without words.
- Three handles: wooden pump, lever with a ball, round button.
- Right and wrong are seen and felt: green or red at the edge, the machine lives or jams. No words. Sounds from the kit of sound.md: no beeps, no bells.
- Everything that moves starts soft and ends soft, small overshoot only on things with weight; the camera leans with the hand, about 2 % of the picture, never in the way. Fast players are never made to wait for an animation.
- Reach: what is used most lies in the lower two thirds; the questions cover the lower half and leave the work in sight. 360 × 640 up to tall phones; also with mouse on a laptop.

## Fixed: it runs
An exception to "no 3D on phones", only for the six players, in chunks of its own, loaded while the teams name their shops. Budget: ≤ 60 draw calls, ≤ 60k triangles, resolution adapts; at CPU 4× no task over 100 ms while playing, median ≥ 40 fps on the test machine without a graphics card is not expected, so measure work per frame (≤ 6 ms at 1×) and say so. No WebGL, or too slow for 3 s: the flat version with the same pictures and the same rules, without a word.

## Done when
- [ ] cup sheet (48) and rooms seen by one critic, one round of fixes; at most 10 sheets in all
- [ ] script plays all three stations by touch at 360 × 640 and 390 × 844, through right, wrong, empty tank, wrong customer, clear bag, closing
- [ ] nothing outside the cup or through another thing in any recipe and stage (script); load and frame numbers in the Log
- [ ] drink screen: straw in, hold to drink, level sinks, done
- [ ] art-kit.md (section "tea") and DESIGN.md true; `scripts/check.sh`. Over 2.5 h: push, write PARTIAL

## Not now
- the TV, customers in 3D on the phone of Giao beyond three avatars standing and walking (take `three/avatars.ts`, lowest detail; pictures if the budget breaks)

## Log
