Status: CLAIMED 2027-01-01T14:56Z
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
- [ ] `npm run smoke` green, its time in the Log, under 3 minutes
- [ ] times before / after of the files in 2; `warp` refused without `E2E`
- [ ] the night run started once by hand; its result noted, not waited for longer than 5 minutes; `scripts/check.sh`

## Log
