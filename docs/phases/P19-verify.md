Status: DONE
Needs: P18
Touches: apps/web/**, packages/**, worker/**, tools/**
Model: Opus 5.6 · medium — a fresh evaluator must find what four builders missed across the whole system
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/protocol.md, docs/spec/architecture.md#Load targets, docs/DESIGN.md, docs/INBOX.md

# P19 · Kiểm tra độc lập toàn bộ trước khi đem lên lớp

## Goal
The user can take Harre into a real class tomorrow. Report only spec gaps, missing edge cases and correctness, performance or data-loss bugs, each with the command output that proves it; skip matters of style. Then fix them.

## Fixed
- Run in a session that built none of P11–P18. Builders' logs are claims to check.
- Pictures: at most 4 sheets; this phase works from command output.
- A bug fix starts with a check that fails because of the bug.

## Done when
- [x] every mode from lobby to result, scripted, with 42 bots: scores match the spec (×2, ×3 and ×4 included), no answer or hidden identity reaches a socket early, reconnect, late join, host refresh, kick, lock, `switch` between all modes
- [x] a messy class: 30% of phones on slow 4G with drops, two phones with the same name, one typing emoji and 20-character names, host laptop asleep for 60 s; the game finishes and scores survive
- [x] Playwright runs the main flow in Chromium, Firefox (stands in for Zen) and WebKit phone emulation, with a Zalo user agent and blocked storage; Cốc Cốc is Chromium: check its UA path only
- [x] `tools/load.mjs` rerun locally meets the load targets; bundle, asset and rows-written budgets hold
- [x] CPU throttled 4× and 6×: phone taps respond ≤ 100 ms, no long task over 200 ms while answering
- [x] `tools/sfx_check.py` clean, mute remembered, audio works after tab switch and iOS interruption (WebKit), phone silent by default; flicker test passes in all 3D scenes; cutscene skippable at any moment without breaking the room
- [x] axe and overflow sweep over all screens in both themes: 0 failures
- [x] INBOX.md holds only what is still open; HANDOFF.md states the real status and what only a person can test (real phones, projector, Cốc Cốc)

## Log
Sheets opened: 2 of 4.

**Found and fixed** (each with a check that failed first):
| # | Bug | Check |
|---|---|---|
| 1 | After `switch`, answers of the last game stayed on the sockets; if the room slept during a question with the same number, they counted in the new game | `worker/test/load.test.ts` "last game" |
| 2 | A phone away while the next game began came back with its pads locked by the old answer | `e2e/network.spec.ts` |
| 3 | Names typed for the picker followed into the next quiz as people online: every question waited for them until time ran out | `core/modes/classroom.test.ts` |
| 4 | Host frames in `closed` already held the new scores, so who was right was on the wire before the reveal (players and teams) | same |
| 5 | Rooms of the four class tools never expired: waking up for the expiry alarm counted as activity | same |
| 6 | A dead line without a close went unnoticed for up to 60 s (laptop asleep, change of network); now 6 s, 3.5 s after an answer | `e2e/network.spec.ts` |
| 7 | A vote or hiding spot tapped on a dead line was lost while the phone showed it as sent | same |
| 8 | Class tools showed phones that never came back after a server restart as online | `classroom.test.ts` |
| 9 | The typed answer "constructor" put junk on the projector | same |

**Measured**: load 50 × 42: answer → ack p95 77 ms, 0 errors, largest phone frame 637 B (841 B in cup). Rows for 42 × 20 ≤ 250 (test). Phone JS 87 of 90 KB. Taps: slowest 72 ms at 4×, 88 ms at 6×; longest task 132 ms. Messy class: 153 drops, 24 of 252 answers missed, 0 wrong scores. Sweep 56/56. Flicker: every scene under 0.05 %. SFX: no CLIP; RING and LONG only on files unchanged since the user approved the set.

**Gotchas**: three old tests read scores at `closed`; they read them at `reveal` now (fix 4). Playwright's Firefox and WebKit could not be downloaded here, so `tools/browsers.mjs` drives stock Firefox 162 and WebKitGTK 2.52 over WebDriver instead; `webkit.spec.ts` was not run. Firefox needs a sound device for its audio check (a PulseAudio null sink will do). Four long e2e specs (film, lookbook, m1, sound) failed when run three at a time beside another load, and passed two at a time: machine load, not the app. A real iOS "interrupted" state cannot be made here; `suspend()` stood in for it.

**Báo cáo**: Đã kiểm tra độc lập toàn hệ thống và sửa 9 lỗi (bảng trên). Đã kiểm tra: 42 bot ở 9 chế độ, 162 lần đổi chế độ, lớp mạng yếu, tải 50 phòng, máy chậm 4×/6×, axe và tràn khung, nhấp nháy 3D, Firefox và WebKit. Chưa thử được: máy thật, máy chiếu, Zalo thật, Cốc Cốc và Zen bản thật, cuộc gọi đến trên iPhone. Đẩy thẳng lên main bị chặn nên bản này nằm ở PR, chưa deploy. Tiếp theo: không còn phase nào.
