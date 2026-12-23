Status: CLAIMED 2026-12-23T10:47Z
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
- [ ] a worker test counts rows written for a 42 × 20 classic game: ≤ 250; and one evicts the object mid-question and closes sockets after ack: no acked answer is lost
- [ ] `node tools/load.mjs` locally: 50 rooms × 42 and 1 room × 200 with 0 errors and the numbers in architecture.md; results pasted in the Log. If the machine rather than the code is the limit, show how you know
- [ ] rule tests for every WHEN line in modes.md, the cup for 2, 3, 7, 42 and 200 players, draws and offline players; no-leak scan covers the new modes and guess
- [ ] e2e: host + 4 phones play tug, race and cup to the end; `switch` from a finished classic game to race without rejoining
- [ ] protocol.md and architecture.md describe what is built

## Not now
- 3D, restyling home or lobby

## Log
