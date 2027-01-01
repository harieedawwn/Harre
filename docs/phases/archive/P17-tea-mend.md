Status: DONE
Needs: none
Touches: apps/web/src/host/music/**, apps/web/src/host/tea/**, apps/web/src/host/live/tea.ts, apps/web/src/play/tea/**, packages/core/src/modes/tea/**, packages/core/src/modes/cup/cup.test.ts, apps/web/src/host/modes.ts, apps/web/src/host/home/**, apps/web/e2e/**
Model: Opus 5.6 · low — small mends whose causes are mostly known; a few of them need a look at how people move
Chain: no
Deploy: yes
Read: docs/spec/tea.md

# P17 · Trà sữa: sửa lỗi bạn thấy khi chơi

Quota is short: no subagents, no critic, at most 3 sheets, only the e2e files named here. A commit per part, push after each. Aim: one hour; then push and write PARTIAL.

## Fixed
1. **Noise out of the checks first** (20 min at most). `cup.test.ts` "200 people … under 50 ms" measures the machine, not the code: count work or compare with a reference loop. Old red e2e in INBOX: a wrong or outdated test is mended or deleted; the real ones are small (amber text in `splitDone`, `cupAnswer`, `cupTieRing`, `pickerCaught`, `sheet`: use the deeper amber of `--c3`; "Chơi lại" cut at 1024 × 768; library too wide at 360 / 768). What does not fit the 20 minutes stays in INBOX.
2. **Music keeps its pitch.** `host/music/bed.ts` bends `playbackRate` by up to 3 % all the time to stay with the clock: the user hears it going up and down. The rate is 1, always, in every mode. Start at the right place; jump only when more than 0.3 s off (after a pause or a reload), with a fade of about 80 ms out and in, never twice within 10 s. At the end the **picture follows the gong**, not the other way round. Test: rate never set to anything else, over a match with a jittering clock.
3. **Customers face the shop.** All of them stand with their faces to the counter and their backs to the class. A pupil who is a customer gets a button "Quay lại" beside the emotes: the avatar turns round to the class with a real turn (head first, then shoulders and feet, about 0.6 s, no sliding). An emote while facing the shop turns round first. 5 s without anything: turns back by itself; the button does it earlier. Bots turn now and then only to look at a friend.
4. **Customers leave to the left or right**, out of the picture on their own side, never into the depth (`leave`: the path that ends at z −4.4 goes). New ones come from the side too. Not through those who stand.
5. **The loser is struck out on the tree**, then 1.5 s, then the winner moves up, as in the duels. The code is there (`tree-motion.ts advance`) but the user never saw it after a tea match. Suspect, not proven: in `host/tea/Tree.tsx` `step` starts as "advance" only within 1.5 s of `v.at`, and the closing takes longer. Find it in a real run, test it.
6. **Who had no drink yet orders first.** When a place gets free, for 4 s only pupils with a full bar who have not had a drink in this tournament can take it (longest waiting first if there are many), then everybody. Their phones show that it is their turn. Simulate 42 pupils, 7 matches, two on bad lines: nobody who filled the bar in time stays without a drink.
7. **Lines and mischief.** Measured for a player who drops out, comes back, drops again, sits idle or answers wrong on purpose: the helper takes over after 3 s without line (is there) and after 15 s without any action; it goes when the player acts again and has been back for 2 s; what was in their hands is not lost. Leaving again and again brings nothing and costs the team little: a team with one such player still sells at least 70 % of a full one (simulation). A customer who leaves stays in the line as an ordinary guest.
8. **Page 2 of the modes.** Classic, team, tug, race, cup are page 1; tea and everything later page 2 (`page: 2` in `host/modes.ts`), on home and in "Chơi gì tiếp?". No titles: arrows, two dots, swipe, keys ← →. The page one was on is remembered.

## Done when
- [x] tests for 2, 5, 6, 7; one sheet with customers standing, turning, leaving; `tea.spec.ts` and `tug.spec.ts` green
- [x] tea.md true; `scripts/check.sh`

## Not now
- street, POV, poses (P18)

## Log
- Part 5, cause proven in a real run (`tea.spec.ts` films the tree): not the 1.5 s of the suspect. Every pupil who comes or goes sends the whole room again, the plan of the tree was worked out anew and the running animation cut off; the step was also timed at 4.3 s, shorter than the animation from the semi-finals on.
- Part 2: the picture waits for the gong by what the music is behind; the rule for jumps is `host/music/keep.ts`.
- Part 7: a wrong answer does not count as an action; the helper became a little quicker so that 70 % holds. Part 6 fails with the kept time at 0 (3 pupils dry), passes with 4 s.
- Outside Touches: `ui/tokens.css` (`--c3` deeper), `shell.module.css` ("Chơi lại" cut), `play/cup/Cup.tsx` and css (button in the row of emotes), `hall/pace.ts`, `protocol.ts`, `hall/bus.ts`, `hall/Flat.tsx`, `live/hall.ts`, `RoomDO.ts` (the gesture), `cup/tree-motion.ts` (`restAt`).
- Sheets opened: 1 of 3. Left in INBOX: small white text on amber. `wrangler dev` dies now and then when `dist` is rebuilt under it (SQLite locked): stop it before a build.
- `scripts/check.sh`: the worker tests run after the build (they read `dist`, which the build empties first); core tests have 30 s each, two old simulations ran out of 5 s beside a build. Same tests as before.
- Checked: core 489, worker 73, `tea.spec.ts` 4/4, `tug.spec.ts` 8/8, `music-plan.spec.ts` 3/3, `check.sh` ok. Not tested: real phones, the sound of the gong by ear, `seams.spec.ts`.
