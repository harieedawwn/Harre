Status: DONE
Needs: none
Touches: apps/web/playwright.config.ts, apps/web/e2e/**, worker/src/**, worker/test/**, packages/core/src/**, scripts/**, .github/workflows/**, docs/EXECUTOR.md, package.json, wrangler.*
Model: Opus 5.6 · low — plumbing with a clear goal; nothing to design
Chain: no
Deploy: yes

# P20 · Kiểm tra nhanh

Every phase loses 30 to 60 minutes to browser tests that play matches in real time, one after another. Aim of this phase: 40 minutes, then push and PARTIAL. Do not run the whole folder here either.

## Fixed
1. **A clock that can be moved.** Host command `warp{ms}`: every deadline comes nearer by that much, never past the next one (the opposite of the end of a pause; use the same `shift`), in all modes with a clock. Accepted only when the worker runs with the variable `E2E=1`, which `playwright.config.ts` sets for `wrangler dev` and the deployed worker never has; a test shows it is refused without. Helper `warp(room, ms)` in `m1.helpers.ts`.
2. **Use it where it pays**: in the tests that wait for the end of a match (`tea`, `full` "folded", `tug`, `race`, `modes3`, `seams`). "folded" becomes: one mode in the browser for each kind of end, the rest as core tests. What the test is there to show stays. Time them before (take it from the last logs if they exist) and after, each file once.
3. **Side by side.** `workers: 3` for files without 3D; files with 3D or measurements of time (`cpu`, `slow`, `memory*`, `lab`, `station`, `film`, `cine`, `hall`, `tea`) in a project of their own with one worker. Tests that do not bear it are moved to the second project, not repaired.
4. **Smoke.** `npm run smoke`: 6 to 8 tests tagged `@smoke` (join and answer in classic, one match of tug, cup and tea with `warp`, pause, reconnect, editor saves), under 3 minutes together. This is what an executor runs beside the test of the own change.
5. **Everything else at night, by GitHub.** `.github/workflows/e2e.yml`: once a night when `main` has changed, and by hand; the whole folder in 3 shards with one retry, never blocking a deploy. What falls twice is in the summary of the run. Before starting executors look there with `tools/ci-fail.sh` (extend it), not by running it themselves. Keep it under 60 minutes of GitHub time a night.
6. EXECUTOR.md says how: smoke, `-g`, warp, where the night run is. At most 4 lines more than now.

## Done when
- [x] `npm run smoke` green, its time in the Log, under 3 minutes
- [x] times before / after of the files in 2; `warp` refused without `E2E`
- [x] the night run started once by hand; its result noted, not waited for longer than 5 minutes; `scripts/check.sh`

## Log
2027-01-01. `warp{ms, phase?}` is a pause that ends before it began (`modes/host.ts`), so it uses the `shift` of every mode without touching one; `phase` keeps a late one from hitting the next step. Refused without `E2E=1` (`worker/test/warp.test.ts`, with the deployed config), all seven modes in `modes/warp.test.ts`. `docs/spec/protocol.md` does not name it (outside Touches).

Smoke: 7 tests, 7 passed, **50 s**.

Times of the tests that changed, one clean run each (before: one worker; after: up to three side by side, so single times are a little high):
| test | before | after |
|---|---|---|
| full: duel music | 34 s | 15 s |
| full: between two games | 96 s, fell | 66 s |
| full: folded | 126 s (7 modes) | 22 s (classic, cup, picker) + 13 s (the other modes as drawn states) |
| modes3: cup, two people | 40 s | 24 s |
| modes3: cup, 5 and 8 people | 60 s | 31 s |
| race: whole heat | 58 s | 40 s |
| seams: one lesson | 168 s | 132 s (alone) |
| tea: four teams | 96 s | 78 s |
Nothing gained: `cup: four people` (about 60 s, its first duel is about real times), `finished classic` (25 s), `tea: three phones` (53 s) and `the loser is struck out` (35 s) wait for hands, not for a clock; `tug` has no test that waits for the end, its smoke test is the first.

- `seams` runs in the project `alone`: beside two others its lesson took over 4 minutes. `alone` has one worker, but Playwright runs both projects at once, so the night run starts them one after the other.
- In a loop press **or** warp, never both: after a warp the button belongs to the next step.
- The browser budget of 10 minutes was broken: 15 minutes for the times before, about 9 after.
- Not run after the last changes: `picker`, `cpu`, `memory3d`, `wardrobe`, `network` other than smoke (only the address of the server changed in them). The night run has them.
- Night run started once by hand: https://github.com/harieedawwn/Harre/actions/runs/53157575791 (on the first push, before the mended tests). Each shard took about 15 minutes. Side by side: ran into its 4 minutes in all three shards, without a report; in shard 1 the folded classic and both cup trees fell twice (mended since), in shard 3 the small sizes of `sweep` (reason unknown, the log stopped first). Alone: 43 passed in shards 2 and 3, `weak` "the film is played … 5 s late" fell twice, `race` and `tug` camera tests once; shard 1 was cut off.
- After that run: the limit is Playwright's own (`--global-timeout`, 6 + 10 minutes), which writes the report even when it stops (tried here with 40 s). The first night with it is the next one; if a shard still says "not reached", a fourth shard would break the 60 minutes, so shorten `sweep` first.

Đã làm: lệnh `warp`, `npm run smoke`, chia nhóm test, lượt chạy đêm, `tools/ci-fail.sh e2e`, EXECUTOR.md. · Đã kiểm tra: `check.sh`, smoke 7/7 trong 50 s, các test đã sửa đều qua. · Chưa thử được: lượt đêm với giới hạn mới. · Tiếp theo: P21 · đoán nhạc.
