Status: PARTIAL
Needs: none
Touches: tools/3d/cine/stories.py, tools/3d/cine/moments.py, tools/3d/cine/perform.py, tools/3d/cine/scene.py, apps/web/public/3d/cine/stories.glb, apps/web/public/3d/cine/moments.glb, apps/web/src/three/cine/**, apps/web/src/host/live/film/**, apps/web/src/host/live/moment.ts, apps/web/src/host/film/**, apps/web/src/host/rare/**, apps/web/src/editor/**, apps/web/src/host/home/**, apps/web/src/hare/**, apps/web/src/play/App.tsx, packages/core/src/quiz/import*.ts, docs/spec/ai-guide.md, docs/spec/quiz-format.md
Model: Opus 5.6 · medium — several causes to find in scenes made by script, each small
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md (cutscenes), docs/DESIGN.md

# P04 · Sửa cảnh phim, file hướng dẫn cho AI, thỏ rừng

Three separate parts. Push after each. Aim for about an hour in all; when part A eats more than half of it, do B and C first.

## A. Goal: the bugs the user saw in `/cine.html`
His screenshots, tiled: `docs/ref/cutscene-bugs-2026-12-25.jpg` (names of the scenes are readable under each picture). For each one: cause first, a check in `tools/3d/cine/check.mjs` that fails, then the fix, for every outfit and not only the one in the picture.
1. **"Phim cuối: bỏ xa"**: the second and third place stand at the left edge from 1.3 s to 5.2 s although they arrive later (`stories.py`, the `runaway` edit: `late.a` at x −0.2 and `late.b` at −0.84 are placed from the start). Nobody is visible, not even a shadow, before their own entrance; they come in from outside the picture, in 16:9 and 4:3. Check: before the entrance no bone of theirs projects into the frame.
2. **Same scene, sitting**: the winner floats over the crate. He sits the way one sits: the seat rests on the top face near its front edge, thighs forward, knees bent over the edge, lower legs hanging down before the front face, hands where hands go. Check: height of the seat above the top 0–1.5 cm, no foot or shin inside the crate, for the whole wait and through standing up.
3. **Skirts and dresses** (the green dinosaur suit of outfit "Thuỳ Dương" in that scene, and every outfit with `drapes`): cloth goes through the crate and the thighs while sitting.
4. **White lumps on the legs** in "Hiếm: từ cuối bảng lên" and "Hiếm: vào top 10": pale faceted blobs in front of shins and shoes that stay in the last picture. Find out what they are (dust puffs that never fade, or the enlarged shoes) and make them go; the last picture of every rare scene is clean.
5. **"Sát nút"** back to back: the ponytail goes through the other head and the two heads into each other. Distance by hair and hat, not by a constant.
6. **Words**: in "bỏ xa" "Hạng 1" lies on the figure at the left (gone with 1), and the second line of the name turns dark towards the bottom; "Từ ngoài top 10 lên hạng 4" is overlapped by the head. Names keep one even colour and stay readable; a figure may stand before the giant name only where the name is still readable.

Then look once, on two sheets, at the last picture and the middle of all scenes of these two files with six outfits (skirt, dress, ao dai, dinosaur, hat, ponytail) and fix what is of the same kind.

## B. Goal: a file for the AI instead of a text to copy
- The button in the editor's guide downloads one file, `huong-dan-ra-de-harre.txt` (UTF-8, Vietnamese), made from `docs/spec/ai-guide.md`; "Copy" goes. The three steps on the screen become: download the file → give it to any AI together with the exam → drop what comes back here (.zip or .json).
- Rewrite `ai-guide.md` so that a stranger's AI turns a scanned or typed exam into a working quiz at the first try. It must say, short and as orders: read the whole exam first and keep every question and its wording; which type fits which kind of exam question (true/false groups as `multi` or several `choice`, short answers as `text`, long essays left out and listed); where the right answer comes from (the key in the file, else solve it and mark the unsure ones in a list to the person); times 10, 15, 20, 25 or 30 only, by difficulty; formulas; **pictures**: cut every figure a question needs out of the exam, one file per figure, `images/cau-01.png`, `images/cau-01-a.png` for a choice, lower case, no spaces or accents, ≤ 1 MB, the same path in the JSON; never describe a figure in words instead; `quiz.json` and `images/` at the root of one `.zip`. If the AI can make files it returns the zip itself; if it cannot, it returns the JSON and a table "which figure on which page → which file name", so the person can cut them out. A last list to check before answering.
- The upload forgives what AIs get wrong, each with a test in core: everything inside one folder of the zip, `quiz.json` under another name when it is the only JSON, Windows backslashes, `__MACOSX`, upper and lower case, another picture extension than written (`cau-01.jpg` for `cau-01.png`), a missing `images/`, JSON inside a ``` fence. When a picture is still missing, the quiz opens anyway and the questions concerned are named once.
- The zip can be chosen and dropped everywhere a JSON can (editor, home, library if it has an upload).

## C. Goal: the hare at the bottom of the page
A small secret for whoever scrolls on, on the home of `/host` and on the phone's join page.
- Below the last thing on the page nothing hints at it. Pulling on past the end moves the page a little against a light magnet and it springs back; a firm swipe or a quick turn of the wheel passes the threshold and the page glides down to the box; upward it lets go at once. Ordinary scrolling to the end must never open it by accident, and nothing may get stuck: touch, wheel, trackpad with momentum, keyboard (End, then Page Down), pages shorter than the window. Tune it so that three pushes of a normal wheel in quick succession or one brisk swipe are enough.
- The box: a plain rectangular infobox as in an encyclopedia (white, thin grey border, about 300 px, a serif title line), the only thing in Harre that looks like this. English, little: title **Hare**, the picture `/hare/hare.webp`, caption *Scrub hare (Lepus saxatilis)*, rows Class Mammalia, Order Lagomorpha, Family Leporidae, Genus *Lepus*, Speed "up to 80 km/h", Vietnamese "thỏ rừng". In tiny type: "Photo: Bernard Dupont, CC BY-SA 2.0". Nothing else, no link, no sound.
- Loaded only when somebody gets there; the phone's first load grows by less than 1 KB.

## Done when
- [x] `check.mjs` covers A1, A2, A3 and A5 and passes for all outfits, 16:9 and 4:3; `smooth.mjs` passes for the changed scenes
- [x] import tests for every case of B; the downloaded file is the guide (e2e)
- [x] e2e for C: slow pull returns, brisk swipe and wheel open it, short page, phone and desktop
- [x] `scripts/check.sh`; at most 6 sheets

## Not now
- new scenes, tug and race scenes (P05, P06), other guides

## Log
**A.** Causes: (1) the runners were placed in the picture and posed from second 0; now `Player` hides `late.*` before their second, and they start outside the frame at the cut and run in along 76–80° instead of 52°, a little faster. (2) The act put hips and feet 6 cm too high and the shoes on the level of the top; new pose: seat on the wood (0.2–0.6 cm for every outfit), knees over the edge. (3) `drape` pushed cloth sideways only; whoever sits (`Figure.sit`) gets the skirt laid over the thighs and falling from the knees, and nothing goes into the crate. It also ignored the heading of a figure (fixed for all scenes that use it), and shadows now follow the cloth. (4) The lumps were `fx.dust` puffs, 8–10 cm balls in a close lens; gone from the rare moments. (5) The distance is measured from hair, hat and bag over the whole act. (6) The dark under the low names lay over the title from the start; it now comes with its name. "Vào top 10": the figure stands under the name. "Sát nút": names on one line above.
`check.mjs` has `sit` (36 outfits, 11 bags), `backs` (100 pairs), `rare`, and entrances in the film check. Against the old `stories.glb` the entrance and seat checks fail (runners appear in the frame, seat 5–9 cm over the wood); `backs`, `rare` and the cloth part were not run against the old code.
**B.** `ai-guide.md` rewritten and handed out as `huong-dan-ra-de-harre.txt`; import rules in quiz-format.md. The library takes only its own copy files, so no quiz zip there. Not tried with a real AI and a real scan.
**C.** `src/hare/`: +0.2 KB on the phone's first load. One Page Down after End only nudges the page, three quick ones open it: one press is what everybody does. Tried with simulated wheel, touch and keys, not on a real trackpad or phone.
Gotchas: `smooth.mjs cine:runaway:shy` reported one repeated pose once and none in the next run; cause not found. `late.b` prints two small warnings in the script (a shin turn of 51°, was 52° before; one hand 1.11 against 1.07).
Same faults elsewhere, not in Touches: the second-place scene on a crate (`places.py`) still has the old floating pose; in the film's "Sát nút" a conical hat goes a little into the partner's hair because the hands have to meet.
Sheets opened: 4 (and the reference picture).

**Remaining:** only the deploy: a push to `main` with `[deploy]` in the message (or the workflow by hand), then `phase.py set P04 DONE`.
