Status: CLAIMED 2027-01-01T00:12Z
Needs: none
Touches: tools/3d/cine/**, apps/web/public/3d/cine/**, apps/web/src/three/cine/**, apps/web/src/host/live/film/**, apps/web/src/host/live/cine.ts, apps/web/src/host/film/story.ts, apps/web/src/host/film/cast.ts, apps/web/src/host/film/Cine.tsx, apps/web/src/host/film/page.tsx, apps/web/e2e/film.spec.ts, apps/web/e2e/cine.spec.ts
Model: Opus 5.6 · high — acting and light: no test says "beautiful", and the whole class looks at it
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md#Cutscenes, docs/DESIGN.md#Motion, apps/web/src/three/README.md

# P12 · Hạng nhất: hai người bước ra, nhắm mắt chờ

## Goal
The moment before the winner is told: two people walk slowly out of the dark, eyes shut, heads a little bowed, hoping. The class holds its breath because they do. And no two games end with the same film.

## What is wrong today
The scene of two (`duo` in `stories.py`, only when the scores are close) lets them look at each other, away, at each other again. The user finds it unnatural.

## Fixed: the scene
- First and second place walk out side by side, slowly, plain steps (hips nearly still, the user's rule), not in step with each other. They stop, one a moment later. **Eyes shut, head slightly bowed, arms hanging loose, no look at each other at all.** Shoulders sink with a breath; small signs of hope (lips, brows, fingers that close and let go), different in the two.
- Both are lit the same and equally large until it is told: nothing gives the winner away, not the order, the side (by chance), the light nor the names. A beat of silence.
- Then the lamp decides. The winner feels the light before the eyes open, looks, understands, and only then the joy. The other one breathes out, smiles, is glad with them; never crushed, no tears. Same score: the lamp takes both.
- **Characters show.** The winner in at least three ways by nature (proud, shy, bouncy), the other one in at least two, all of them combinable, faces by all five natures. The walk as well differs a little.
- About 9–11 s. Every outfit, hat and size of hair side by side without touching; eyes shut also with glasses and sunglasses (then the head tells it).

## Fixed: which film when (nothing we made is thrown away)
- Ordinary and close endings: this scene. `comeback` and `runaway` keep their own when that is what happened. Teams as today.
- The winner's walk alone and the second place on the crate stay in use: when the room's last film was the scene of two and the first is clearly ahead, the next ordinary ending takes them. The room never sees the same row of scenes twice running. Third place keeps both of its stagings.
- Only one with points: the walk alone.
- Write into art-kit.md one table: every film, act and rare moment we have, and exactly what makes it appear. A script plays 200 simulated games (20 and 42 people, 8–30 questions, and a race) through the choice and prints how often each comes; nothing that exists stays at 0 without a reason in the table.

## Also
- Second place on the crate (`places.py`) still floats: the seat of P04 (seat on the wood, knees over the edge, skirts over the thighs).

## How
Blender by script as art-kit.md says; clay first, then light, then the browser. One continuous performance per role, no clips glued together. `/cine.html` gets the scene with a choice of both natures and who wins. `smooth.mjs`, `cine/check.mjs` and `load.mjs` before anybody looks. At most 10 sheets, one critic, one round of fixes. If two hours are over, push what is good and write PARTIAL.

## Done when
- [ ] the scene runs at the end of a real game and alone at `/cine.html`, 16:9 and 4:3; file ≤ 250 KB
- [ ] `smooth.mjs`, `check.mjs` (all outfits, tall hats, long names, every pair of natures), `load.mjs`: ok
- [ ] a check that light, size and names of the two are equal until the lamp opens
- [ ] the frequency table, e2e of the films, art-kit.md and DESIGN.md true, `scripts/check.sh`

## Not now
- rare moments, tug, race, duels, sound made new

## Log
