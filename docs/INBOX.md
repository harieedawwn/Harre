# INBOX
User writes bugs and wishes here. Executors fix small items in their own area and turn big ones into a note for the manager.

## Open
- Wall: the approval list opens on the projector itself, on purpose and with a note; a second screen for the teacher would be better.
- Tea, for the user to decide (numbers from a tournament of 4 teams with 42 in the room, P16):
  - The class waits a lot: about 55 % of its time with a full bar and no free place (6 places for 36 pupils). Drinks per pupil over three matches 0–4, three pupils had none. Ideas: a place kept for whoever has had none yet, or more places behind the counter.
  - "The first tap has it" is hard on a bad line: a pupil with 0.4–1.2 s of delay got no drink in three matches (10 refusals). A kept place would mend this too.
  - Pha has little to do in the last 20 s (no new orders in the last 24 s), Giao in the first 20 s (no cup there yet). Usually 5–15 s, never a whole minute unless the team is very slow.
  - The flat stations (phones without 3D) have no hand that shows the movement at the start.
- After a final the TV stays black until the winners' film is ready, about 10 s on a machine without a graphics card (all modes with the film). To be looked at on the teacher's laptop.
- Red in the e2e and not from tea (also red on the version before P16): `sweep.spec.ts` host: white on amber too weak (`splitDone` 2.76:1, needs 3:1; also in `cupAnswer`, `cupTieRing`, `pickerCaught`, `sheet`) since the deeper amber, "Chơi lại" cut in `cupEnd` at 1024×768; `sets.spec.ts` the library scrolls sideways at 360 or 768 px; `sound.spec.ts` no `board.shuffle` at a late board of a full game (perhaps the boards that are hidden on purpose, then the test is old).

## Later
- Tracks for 40, 45, 60 s, Google sign-in.
- The library is now whole quizzes (`host/home/Sets.tsx`, `/host?library`). The page of single questions (`host/library/**`, `/host?questions`) is linked from nowhere; remove it with its texts and the button "Lấy từ thư viện" in the editor when the user agrees.
