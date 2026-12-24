Status: DONE
Needs: none
Touches: worker/src/**, worker/test/game.test.ts, worker/test/load.test.ts, worker/test/modes3.test.ts, packages/core/src/avatar.ts, packages/core/src/modes/classic/**, packages/core/src/modes/team/**, packages/core/src/modes/tug/**, packages/core/src/modes/race/**, packages/core/src/modes/cup/**, apps/web/src/net/**, apps/web/src/host/tug/**, apps/web/src/host/race/**, apps/web/src/host/cup/**, apps/web/src/play/tug/**, apps/web/src/play/race/**, apps/web/src/play/cup/**, apps/web/e2e/modes3.spec.ts, tools/load.mjs
Model: Opus 5.6 · medium — realtime server behaviour under load and new state machines crossing core, worker and client
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/architecture.md, docs/spec/protocol.md

# P14 · Chịu tải và 3 chế độ mới

## Goal
A whole school can play at once without errors or a dead site, on the free plan; and three new modes (Kéo co, Đường đua, Tournament) plus class guess work from lobby to result.

## Fixed
- Part 1, pushed first, with `HostView.moment` and the new awards from modes.md: load targets in architecture.md, `ROOM_CAP` 200, avatar code (art-kit.md) on every player in host views, `setAvatar` message (lobby only, changes nothing else), `PlayerView.myAnswer`, the `switch` command. Existing behaviour and tests stay valid.
- Never weaken: secrecy before reveal, fairness of timing, reconnect with score.
- When a daily limit or an error hits, people see the friendly overload screen and running rooms degrade before new ones: refuse new rooms first. Reconnects after a deploy or outage are spread out (jitter), not simultaneous.
- Part 2: `tug`, `race`, `cup`, `guess`, accuracy setting, exactly as the rules in modes.md; core reducers pure and tested. Phone screens reuse the pads and show the mode's own state (side, place and distance, opponent or backed player).
- Projector screens for the new modes are complete and playable in 2D from the locked tokens (rope, lanes, bracket with 32 readable names). P16 replaces the rope and the race with 3D and keeps the bracket, so split state from drawing.
- `tools/load.mjs`: N rooms × M phones over raw WebSockets with realistic timing; prints join time, ack p50/p95/p99, frames and bytes per phone, errors. Default target is local; a remote target needs an explicit flag and refuses more than 3 rooms.

## Done when
- [x] a worker test counts rows written for a 42 × 20 classic game: ≤ 250; and one evicts the object mid-question and closes sockets after ack: no acked answer is lost
- [x] `node tools/load.mjs` locally: 50 rooms × 42 and 1 room × 200 with 0 errors and the numbers in architecture.md; results pasted in the Log. If the machine rather than the code is the limit, show how you know
- [x] rule tests for every WHEN line in modes.md, the cup for 2, 3, 7, 42 and 200 players, draws and offline players; no-leak scan covers the new modes and guess
- [x] e2e: host + 4 phones play tug, race and cup to the end; `switch` from a finished classic game to race without rejoining
- [x] protocol.md and architecture.md describe what is built

## Not now
- 3D, restyling home or lobby

## Log

**2026-12-23.** Part 1 is `4ee1507`; part 2 adds tug, race, cup and the class guess.

Load (`tools/load.mjs`, local wrangler dev, 4 cores, 0 errors in every run):

| | 1 × 200, 2 questions | 50 × 42, 3 questions, fresh server | 50 × 42, server already full of rooms |
|---|---|---|---|
| join p50 / p95 | 15 / 36 ms | 661 / 979 ms | 1346 / 2293 ms |
| ack p50 / p95 / p99 | 4 / 15 / 23 ms | 38 / 137 / 200 ms | 56 / 292 / 407 ms |
| frames, bytes per phone | 22, 6.3 KB | 30, 8.9 KB | 30, 8.9 KB |
| host views in 1 s (max) | 6 | 5 | 5 |
| largest frame, welcome aside | 569 B | 569 B | 569 B |

The machine is the limit at 50 rooms: `top` shows one `workerd` thread at 90–100 % for all rooms while the script stays at 11–12 ms late. The part 1 run, with the same room code, had p95 31 ms; the spread is the machine. Rows for 42 × 20: 241.

Gotchas
- Mode scores move when a question is left behind (`modes/classic/extend.ts`), so nothing leaks before the reveal.
- `switch` restarts question ids: phones reset on `lobby` (`Game key`), otherwise the pads of the next game looked already locked.
- `React.lazy` shows an empty stage for up to 300 ms on first use even when the chunk is loaded: `host/chunk.tsx`.
- For P16: `host/tug/state.ts` and `host/race/state.ts` hold what a drawing needs; replace `tug/Rope.tsx` and `Track` in `race/Race.tsx`. The bracket stays.
- For P13: `host/Options.tsx` (speed, guess) sits in the lobbies; `HostView.moment` and `myAnswer` are sent but not shown yet.

Assumed: awards may go to a runner-up from the top 3 so different people win; streak bonus counts in cup rounds; new rooms are capped at 400 a day; race and cup ignore "hide the board".
- Tests that play fast must stay under 10 messages a second per socket: the room drops the rest silently (first deploy of P14 failed on that in CI, in the test only).

Not tested: Cloudflare really refusing writes at the daily limit; a real phone or Zalo; the live site under load.

Báo cáo: Đã làm: chịu tải (phần 1), Kéo co, Đường đua, Tournament, đoán lớp, chuyển ván cùng phòng; ba chế độ mở được từ trang chủ. Đã kiểm tra: check.sh, e2e modes3/team/game/m1/picker/poll-wall, tải 50 × 42 và 1 × 200 không lỗi. Chưa thử: điện thoại thật và Zalo, hết hạn mức thật của Cloudflare, tải trên trang thật.
