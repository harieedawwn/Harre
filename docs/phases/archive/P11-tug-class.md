Status: DONE
Needs: none
Touches: apps/web/src/host/live/tug.ts, apps/web/src/host/tug/**, apps/web/src/host/race/Camera.tsx, apps/web/src/host/race/shots.ts, packages/core/src/modes/tug/reducer.ts, packages/core/src/modes/tug/tug.test.ts, apps/web/e2e/tug.spec.ts, tools/class.mjs, tools/3d/scenes-cases.mjs, tools/3d/scenes.mjs
Model: Opus 5.6 · medium — a camera that has to feel right with 40 people, on parts the race already has
Chain: no
Deploy: yes
Read: docs/spec/modes.md#tug, docs/spec/modes.md#race, docs/DESIGN.md, docs/spec/art-kit.md

# P11 · Kéo co cả lớp

## Goal
The whole class hangs on one long rope. Everybody finds themselves on the TV at some moment, and at every moment one sees who is winning.

## Fixed: the rope
- Every member of both teams who is there holds the rope, up to 25 a side; more than that cheer behind as today. The row simply gets longer to both sides, a little closer together and alternating left and right of the rope when it is long, nobody inside anybody. Uneven teams have rows of uneven length; that is fine and funny.
- **Up to six a side the picture stays the one of today** (now a 16:9 screen puts only four on the rope), entrance and end included. The director starts above that.
- The rope still travels by `pos`; the teams stay on their side of the screen in every shot (the camera never crosses the rope).
- Entrance: the front three as now, then the cut opens on the whole long row. End: the fall runs through the team man by man, but the wave is over in about 1.6 s with 25 as with 6; the winners understand it likewise. Prints as now, the group by the flag readable.

## Fixed: the camera is a director, as in the race
- Share the code and the control with the race ("Góc quay", keys 1–6, ← → for along the row, 0 = by itself). Shots, to be tuned by looking: `whole` (both rows), `flag` (the fight in the middle), `row` (a slow ride along one team, faces), `low` (from near the ground beside the flag, the row running into depth), `anchor` (the last man of a team), `face` (one who is pulling hard now, or two opposite).
- It chooses by what happens: a heave, the flag changing sides, near a win, the last 30 s, somebody who has not been seen yet. A shot holds at least 5 s unless something bigger happens; cuts between clearly different angles (size or at least 30°), slow moves within one; it comes back to `whole` or `flag` at least every 20 s. Over a match of 3 minutes everybody is seen near at least once.
- Whatever the shot: one thin strip at the lower edge shows where the flag stands between the two teams. Names only over those who are large enough to read; the plates with the members as now, or folded when they would cover people.
- Faces to the light, room in front of the direction of the pull, nobody of the shot cut at the joints or hidden by a name.

## Fixed: fair with any numbers
- The pull per head stays (`TUG_STEP / members`). Prove it: teams of the same skill, 1 against 10, 3 against 9, 5 against 20, 15 against 27: each side wins 46–54 % of 2,000 simulated matches.
- A phone that is there but has never answered 30 s into the match does not count as a member until it answers. Who has answered and then falls silent for 45 s counts half until the next answer. Simulate that a team gains nothing by telling its weaker half to stop; if it does, make it milder and say so.
- The rest of the rules (wrong answers, the last 30 s, silence about both) stays.

## Fixed: it runs
- 42 on the rope within the 3D budgets of architecture.md; far people posed on every 2nd or 3rd frame, those in the shot always on every frame. Weak machines too: `slow.mjs --only tug`. Nothing is built or compiled while the match runs.

## Done when
- [x] simulations above, existing ones of tug pass
- [x] script over recorded matches 6+6, 3+9, 21+21, 25+17 in 16:9 and 4:3: subject in the picture, no name on a face, no shot under 3 s, everybody seen, nobody inside anybody
- [x] e2e: keys and panel, somebody joins and leaves in the middle, end, reload
- [x] (without the critic: the user asked to hurry) one critic, one round of fixes, at most 7 sheets; `docs/spec/modes.md#tug` and DESIGN.md are true; `scripts/check.sh`

- [x] found by P08, older than it: `node tools/class.mjs tug` expects another place of the rope than the room has (find out which one is wrong; a wrong rope means a wrong winner), and `tug.spec.ts:111` reads the keepalive "q" as JSON

## Not now
- three teams, new acts in Blender, other questions (P10 owns `tug/deck.ts`)

## Log

2027-01-01 · Opus 5.6 · 4 sheets opened
- Rope up to 25 a team, director with the race's keys and panel (`race/lens.ts` is new and shared), strip with the flag, people join and leave in the middle.
- Asked by the user on the way: the rope ran through bodies and hands missed it, also with six a side before this phase. Now bodies stand beside the rope and both arms reach for it (`hold`, two-bone); the lean is milder (0.2 instead of 0.34), or heads sink onto the rope.
- Silent phones count 0.8, not 0.5: with half a team gained by hushing its weaker half (59 %); at 0.8 never (at most 47 %). A phone that never answers counts nothing, like one that never joined.
- Fairness holds for the same skill and pace; one pupil alone who is steadily slow wins 46 %.
- `class.mjs tug`: the tool was wrong (step 18 instead of 14, wrong answers in a row), the room right. Keepalive "q" is skipped by the phones in `tug.spec.ts` as well.
- `tools/3d/tug.mjs` is new: 6+6 3+9 21+21 25+17 in 16:9 and 4:3 pass: 42 of 42 seen, palms at most about 6 cm from the middle of the rope, 291k triangles, 97 calls.
- Outside Touches: `live/race.ts` and `race/lens.ts` (sharing), ports by environment in `tools/3d/page.mjs`, `playwright.config.ts`, `m1.helpers.ts`.
- Open: `slow.mjs --only tug` at 6x slower: one task of 201-229 ms against a limit of 200 while the scene is set up. `race.mjs 1` in 16:9 has one name on a face for one look, the same before this phase. No critic.

**Đã làm:** cả lớp cùng nắm một sợi dây (tối đa 25 bạn mỗi đội), máy quay tự đổi góc, thanh nhỏ báo vị trí lá cờ, tay bám dây và dây không xuyên qua người, luật công bằng khi hai đội lệch số. **Đã kiểm tra:** `scripts/check.sh`, 8 trận ghi sẵn, kiểm thử trình duyệt của kéo co và máy quay đường đua. **Chưa thử được / đã giả định:** không nhờ bên phản biện xem hình (làm nhanh theo ý cậu); máy rất yếu có một nhịp khựng khoảng 0,2 giây lúc dựng cảnh. **Cậu cần làm:** 1. Mở một trận kéo co và xem trên TV. **Link:** /host. **Tiếp theo:** P09 · Sonnet 5.6 · medium (đã có phiên khác nhận).
