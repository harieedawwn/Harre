Status: DONE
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
- [x] the scene runs at the end of a real game and alone at `/cine.html`, 16:9 and 4:3; file ≤ 250 KB
- [x] `smooth.mjs`, `check.mjs` (all outfits, tall hats, long names, every pair of natures), `load.mjs`: ok
- [x] a check that light, size and names of the two are equal until the lamp opens
- [x] the frequency table, e2e of the films, art-kit.md and DESIGN.md true, `scripts/check.sh`

## Not now
- rare moments, tug, race, duels, sound made new

## Log
2027-01-01, Opus 5.6. Sheets opened: 5. Critic: once; fixes: once.

- New scene `tools/3d/cine/duo.py` → `duo.glb` (203 KB), 10.6 s: both act the same until the lamp (at 6.0 s), then `win.*` or `other.*`, three of each, every pair fits. It replaces the two-glances scene, which is gone from `stories.py`.
- `host/live/film/pick.ts` chooses: what happened, then natures, then what the room saw last (kept in the tab). The table is in art-kit.md; `tools/3d/cine/often.mjs` counts 200 games and fails on a row twice running or a scene that never comes.
- Second place on the crate sits on the wood (0.2–0.6 cm over it, `check.mjs sit`); the shy one looks calm instead of worried.
- `check.mjs`: new parts `duo`, `side`, `equal`. Until the lamp the two differ by at most 12 of 255 in the picture, 2.2 % in size, 5.8 % in light (that much is skin tone); then the winner is 2.5 times as bright.
- Real games through the server with four scripted phones, two in one room: scores 7986 and 7980 gave `third duo klass`; the second (7986 and 7860) brought the third place on in the other way. The very same people with the very same scores count as one game opened again and get the same row.
- Outside Touches, because the scene needs it: `text/cine.json` (words of `/cine.html`), `three/README.md`, the two specs.
- Gotchas: wide hats met, so `Figure.span` gives each of the two its own half. The key light goes out before it turns, or it points at the winner 0.1 s early. `perform.py` `keys(i=…)` reaches one arm only: use `i_l`, `i_r`. Two browser runs at once on this computer fail on time, each passes alone. `tools/3d/page.mjs` cannot start vite on Windows (`spawn("npx")`): start it by hand on 5199.
- Assumed: two runaway games one after the other: the second gets an ordinary ending. Teams and the class photo have one staging each, so they do repeat.
- Not tried: a real projector or graphics card (all pictures were drawn on the processor), and the sound by ear.

Báo cáo: Đã làm: hai bạn đầu bảng bước ra, nhắm mắt chờ, đèn chọn người thắng; phim cuối không lặp y hệt hai ván liền; hạng nhì ngồi đúng trên thùng gỗ. Đã kiểm tra: check.mjs, smooth.mjs, load.mjs, often.mjs, film.spec, cine.spec, check.sh, hai ván thật qua máy chủ, bản live 420e537 (/thu có 24 người ảo chơi được). Chưa thử: máy chiếu thật, card đồ họa thật, nghe bằng tai. Cậu cần làm: xem /thu và /cine.html?scene=film.duo. Tiếp theo: P09 · Chữ C trắng, đĩa game, bớt lặp · Sonnet 5.6 · medium (song song với P10, P11).
