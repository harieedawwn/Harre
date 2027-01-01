Status: DONE
Needs: P15
Touches: packages/core/src/modes/tea/**, apps/web/src/host/tea/**, apps/web/src/play/**, apps/web/src/three/tea/**, apps/web/src/host/live/tea.ts, apps/web/src/text/**, apps/web/e2e/**, worker/src/**
Model: Opus 5.6 · medium — a fresh pair of eyes, finding and mending, no new ideas
Chain: no
Deploy: yes
Read: docs/spec/tea.md, docs/phases/P13-tea-rules.md, docs/phases/P14-tea-phones.md, docs/phases/P15-tea-stage.md, docs/spec/modes.md#The end on the phone

# P16 · Kiểm tra trà sữa, điện thoại gọn lại ở mọi chế độ

## Fixed
1. Play a tournament of 4 teams through the real server with scripted phones, 42 in the room, two of them on bad lines. Compare with tea.md line by line. Mend what is wrong, small things in the same session, big ones as a note in INBOX.
2. Time of a whole match on phone and TV: no flicker, no jump, no growing memory over three matches in a row; the seams between draw, names, tree, match, next game.
3. Look at it as somebody who sees it for the first time: does a pupil know within 5 s what to do at each station? Is there a minute in which one of the three, or the class, has nothing to do? Say so with numbers from the run.
4. **All modes, the end on the phone:** only one's own result (points, rank, cups, metres …), never "you won / lost", never "look at the board". Keep the sentence only where the phone would otherwise be empty or wrong (hide-and-seek while the seeker walks). List what changed.

## Done when
- [x] list: claim, checked how, result; every fix with a test
- [x] `scripts/check.sh`, whole e2e, `class.mjs` for tea and two other modes; at most 4 sheets
- [x] modes.md (registry, tea, end on the phone), HANDOFF.md true

## Log
Tournament: 4 teams, 42 in the room (40 scripted + 2 real phone pages), a real host page, two pupils with 0.4–1.2 s delay each way and dropped lines. 0 rule problems, 0 page errors.

| Claim | Checked how | Result |
|---|---|---|
| 2:02 per match, tree, champion | run | 122.5 / 122.5 / 122.4 s; cups 10:6, 14:15, 8:17; winner = more cups |
| both shops get the same orders; at most 3 places, 3 in the queue, 3 on the tray; tanks 0–8 | read from every frame of the run | holds |
| counts hidden in the last 24 s, money only at the count | run | holds |
| all other rows of tea.md | `tea.test.ts`, `tea.sim.test.ts`, `worker/test/tea.test.ts`, `tea.spec.ts`, `station.spec.ts` | green |
| clock starts at 2:02 | run | **showed 2:03, fixed**, `ends.spec.ts` |
| no flicker, TV | 4,396 pictures | no flash, no jump |
| no flicker, phones | pictures of both phone pages | **the 3D room blinked each time it got coarser; the figure vanished for one picture between screens. Both fixed**, `station.spec.ts`, `ends.spec.ts` |
| memory over three matches | heap after each | TV 16.0 → 16.2 → 18.9 MB (the last with the film), phones 3.5 → 3.6 → 3.5 and 6.7 → 6.6 → 7.1: not growing |
| clear within 5 s what to do | read in the code | 3D: a hand shows the movement, done by about 2.2 s. Flat: no hand (INBOX) |
| work for the three | 300 simulated shops per speed | Kho always; Pha idle 8–11 %, mostly the last 20 s; Giao 16–24 %, mostly the first 20 s; longest stretch usually 4–15 s, worst 66 s |
| work for the class | run | **about 55 % of the time full bar and no free place**; 0–4 drinks each, three had none (INBOX) |
| a bad line can play | run | no error, but that customer got 0 drinks in 10 tries (INBOX) |
| sounds on `/sfx.html` | `sound.spec.ts` | **the seven of tea were missing, added** |

End on the phone, changed: duels (own points, `own`), tug (own right answers, no rope, no winner), race watchers and all watchers (no top three), held screens (figure only), tea (`team.cups`, drinks), tea tree for the class. Table in modes.md; `ends.spec.ts` reads all of them.
- Tests: whole e2e 213 tests in three parts side by side: 175 passed, 38 red. 26 of them are old and stay red (24 host sweeps, `sets`, `sound` full game: the same failures on the version before P16, in INBOX). 11 were the overloaded machine and passed when run alone (`cpu` took a second try: 120 ms once, then 64–80 ms three times). 1 was `sfx.html`, fixed. All phone sweeps are green. `class.mjs tea 122`, `tug cup`: 0 problems.
- Outside Touches, small: `ui/Avatar.tsx`, `ui/look.ts` (figure drawn at once when it exists), `public/sfx.html`.
- Not measured: frames per second and the black seconds before the film on a real graphics card; a real phone; a real class. The pictures of the phones were not recorded again after the fixes, the tests stand for them.
- Sheets opened: 2 of 4.

### Báo cáo
- **Đã làm:** kiểm tra giải trà sữa 4 đội, 42 máy. Sửa phòng 3D trên điện thoại bị chớp, nhân vật nháy khi đổi màn, đồng hồ TV hiện 2:03, trang nghe thử thiếu 7 tiếng. Cuối ván, điện thoại ở mọi chế độ chỉ hiện kết quả của chính mình.
- **Đã kiểm tra:** `check.sh` xanh; mô phỏng cả lớp (trà sữa, kéo co, đấu loại) 0 lỗi; e2e còn 26 test đỏ, đã đỏ từ trước P16 (INBOX).
- **Chưa thử được / đã giả định:** điện thoại thật, lớp thật, máy có card đồ hoạ.
- **Cậu cần làm:** 1. Chọn cách cho lớp đỡ phải chờ chỗ (INBOX). 2. Xem trên laptop của cậu TV có đen lâu trước phim người thắng không.
- **Link:** https://harre.mi-makase24.workers.dev/host
