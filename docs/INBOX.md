# INBOX
User writes bugs and wishes here. Executors fix small items in their own area and turn big ones into a note for the manager.

## Open
- Wall: the approval list opens on the projector itself, on purpose and with a note; a second screen for the teacher would be better.
- Tea, for the user to decide (P16):
  - The class waits a lot: about 55 % of its time with a full bar and no free place (6 places for 36 pupils). Since P17 everybody gets one drink; more would need more places behind the counter.
  - Pha has little to do in the last 20 s (no new orders in the last 24 s), Giao in the first 20 s (no cup there yet). Usually 5–15 s, never a whole minute unless the team is very slow.
  - The flat stations (phones without 3D) have no hand that shows the movement at the start.
- After a final the TV stays black until the winners' film is ready, about 10 s on a machine without a graphics card (all modes with the film). To be looked at on the teacher's laptop.
- `sweep.spec.ts` host at 820×1180, light: small white text (13–17 px) on amber is 3.7–3.8:1 in `cupAnswer`, `cupAnswer6`, `cupTieRing`, needs 4.5:1. A darker amber would turn brown; dark text on amber would mend it.
- Tea (P19): taps at a station on a phone 6× slower have no number yet (`cpu.spec.ts` does not know tea). `tools/class.mjs tea 122` once counted 13 cups where the room had 17; probably it leaves out what the helpers sell (P17), not proven.
- Night run of 2027-01-01 (P20), fell twice on GitHub, not looked into: `weak.spec.ts` "the film is played, not skipped, when its scene comes 5 s late"; `sweep.spec.ts` host at 320×568 and 360×640, each after about 56 s. `tools/ci-fail.sh e2e` tells more after the next night.

## Later
- Tracks for 40, 45, 60 s, Google sign-in.
- The library is now whole quizzes (`host/home/Sets.tsx`, `/host?library`). The page of single questions (`host/library/**`, `/host?questions`) is linked from nowhere; remove it with its texts and the button "Lấy từ thư viện" in the editor when the user agrees.
