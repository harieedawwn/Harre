Status: DONE
Needs: none
Touches: packages/core/src/modes/cup/**, apps/web/src/host/cup/**, apps/web/src/host/live/duel.ts, apps/web/src/host/live/duel-times.ts, apps/web/src/play/cup/**, apps/web/e2e/modes3.spec.ts, docs/spec/modes.md
Model: Opus 5.6 · medium — the look and the motion of one screen everybody stares at
Chain: no
Deploy: yes
Read: docs/spec/modes.md#cup, docs/DESIGN.md, skills art-direction and gsap-timeline when listed

# P07 · Đấu loại: nhánh đấu hai bên

## Goal
Between duels the class sees a real tournament tree and understands it without a word: who meets whom, who is out, who is two wins from the title. The user's sketch, only for the kind of thing: `docs/ref/bracket-sketch.jpg` (two halves run towards the final in the middle, losers struck out). Don't copy its look; make it Harre.

## Fixed: the tree
- **One whole tree from the first draw to the champion.** Left half runs to the right, right half to the left, the final stands in the middle and is the largest thing on the screen. The same place always means the same person, so the eye learns it.
- **Any number from 2 to 32.** The tree has the next power of two; the free places are byes, spread evenly over both halves and never two in one pair; whoever has one stands in the second round from the start. This replaces the best loser who came back: with him the tree could not be drawn ahead. An odd line can start now; the text about a missing fighter goes.
- Order of duels: round by round, left and right half in turn. "Đấu tới khi có vô địch" off = the first round only, in the same layout.
- **Portraits: head and shoulders in a frame**, never a whole body, on every place of the tree, with the short name. One frame shape in Harre's own language (thick, slightly bevelled, colour by state): waiting, next, winner, out. Out = the portrait loses its colour and a line is drawn through it; still readable who it was.
- Lines join the places; the way of a winner is filled in the colour of the quiz and stays.
- Sizes: 2–8 people large; 16 comfortable; 32 still readable from the last row on a 1280 × 720 projector: names at least 16 px there, rounds already played get narrower to give room to the present one, and the final keeps its place. Script check: no overlap, nothing cut off, for 2–32 at 1280 × 720, 1024 × 768 and 1920 × 1080, with the longest names.

## Fixed: what happens on it
- After a duel the screen goes to the tree, not to the celebration there was (`won` and its scene go, with what only they used). About 4.5 s: the camera of the page is close on that pair → the loser is struck out → the winner's frame travels along its line into the next place and lands with weight → the view opens → the next pair lifts and is named. The host can go on at once; `auto` waits as before. Nothing moves while people read.
- Last four, final: the same grammar, slower and darker around, the middle grows. The champion lands in the middle; that is the celebration (the existing champion pose may stand behind it), then the usual ways on.
- First time: the drawn portraits fly from the line of the lobby into their places, the lines draw themselves outward to the middle, about 3 s.
- **The entrance of the two fighters at the start of a duel stays as it is**, and so does the duel.
- Easing by DESIGN.md: strong ease-out for arriving, no bounce but the landing, one thing at a time, everything can be interrupted. Motion low and off: the state, at once.
- The projector can look at the tree at any time in a duel pause; phones of the fighters see "gặp <name>" and the round as today.
- Settings stay few and in one place: clock, answer time, reading pace, minus point, one after the other, until a champion, go on by itself, and new: "Tranh hạng ba" (off by default; the two losers of the semi-finals before the final, drawn small under the middle).

## Done when
- [x] core tests: byes for 2–32, places never change, order of duels, third place, an absent or kicked fighter, a swap before a duel, a room saved by the version before goes back to its lobby
- [x] layout script as above
- [x] e2e: 5 and 8 people from the draw to the champion; reload in the middle shows the same tree without playing the motion again
- [x] two rounds of looking at most: a sheet of still states (2, 5, 8, 16, 32) and a sheet of 8 moments of one advance; then one critic, one round of fixes. At most 6 sheets
- [x] `docs/spec/modes.md#cup` rewritten, dead code and texts gone, `scripts/check.sh`

## Not now
- double elimination, seeding by score, teams, music for duels

## Log
- `docs/ref/bracket-sketch.jpg` is a black picture (every pixel 0): built from the words of this file; the picture has to be sent again if its look matters.
- Core: `modes/cup/tree.ts` (plant, duelOrder, duelAt) is shared by reducer, host and the check scripts; `won` became `advance` (4 s, 5.4 s from the semi-finals). A room of the version before is known by its missing `cfg.third` and wakes in its lobby with the same line.
- Host: `layout.ts` (pure, takes a `measure`), `Tree.tsx`, `tree-motion.ts` (the page draws the result, GSAP shows how it came about; `data-hold` hides the end until its moment, cutting off = the result). A page only moves what it has seen change, so a reload stands still.
- Chosen: byes go to the end of the line, so 1st–2nd, 3rd–4th … still meet and the lobby shows who waits; "Đấu tới khi có vô địch" off with 5 people is one duel (the first round of the tree); somebody who is out may be swapped back in; after the landing "Tiếp theo" shows the old champion pose with the supporters; the tree over a pause or over the champion by a button; trees of 17–32 write long names with initials.
- Critic (6 points, all done): next pair as a white row in long columns, the winner grows only after leaving the pair, no second name in crowded played rounds, darker waiting frames, third place hidden while the picture is close, score only after the strike.
- Checked: core and worker tests; `tools/tree_check.mjs` 945 trees ok, smallest name 16.2 px at 1280 × 720; e2e 5 and 8 people with a reload; cup states of the sweep; `tools/class.mjs cup` 7 duels, 42 phones, 0 problems. 4 sheets opened, one of them also by the critic.
- Not checked: a real projector and real phones, the sound by ear, the smoothness on a weak machine. In the 5 and 8 people e2e the first duel is fought, the later ones are walkovers (`class.mjs` plays all seven).
- A trap: `scripts/check.sh` (also run by the Stop hook) rebuilds `dist` under a running `wrangler dev`, and `/host` answers 404 until the server is started again. An e2e that fails with `not_found` in the middle is that.
