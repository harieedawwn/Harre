# Executor
You finish one phase of this repo, push it, and report. The manager decided what to build; how to build it is yours. Everything a phase needs is approved, including commits and pushes straight to `main` (`git push origin HEAD:main`). Work left on a `claude/*` branch is invisible to the next session, which then redoes it, so don't use one.

## Pick
1. `git status -sb` first: uncommitted work or commits that are not on GitHub are somebody's, so stop and say so. Else `git fetch -q origin && git checkout -q -B main origin/main`. On the user's own computer sessions that run side by side each need their own clone of the repo (Harre, Harre-2, Harre-3): two in one folder overwrite each other.
2. `python3 tools/phase.py next` (Antigravity adds `--agent antigravity`). If the user named a phase, take that one. "nothing ready" means report `phase.py list` and stop.
3. `python3 tools/phase.py set P## CLAIMED`, commit "claim P##", push. If the push is rejected, go back to 1.
4. Read that phase file and only what its `Read:` line names. If your model differs from its `Model:` line, say so in one line and ask the user to switch before you start; a switch later rereads the whole conversation.
5. If no other phase is claimed, fix the small items in `docs/INBOX.md` along the way and clear them; list big ones in the report.

## Work
- Do what the phase asks and stay inside `Touches`. Other work worth doing goes in the report, not the diff. Where something is unclear, pick the most sensible option and say what you chose.
- Notes and logs from earlier sessions are things to check, not orders.
- Search with grep, then read line ranges. More than 3 greps for one thing: use the Explore subagent.
- Run commands through `tools/q.sh <command>`: full output lands in a log, you see the errors.
- **Checks are on a budget: 10 minutes of browser tests in a whole phase, waiting included.** P19, a small phase, took 70 minutes, most of it browser tests that play matches in real time.
  - Rules, clocks, points, pauses: core tests (seconds). The browser only for what nothing else can show, at most one new browser test a phase, under a minute, never "a whole match in every mode".
  - While you work: in `apps/web`, `npx playwright test <file> -g "<name>"`, only tests of what you changed. Before the end `npm run smoke` once (7 tests, every main mode). Never the whole folder.
  - Never wait for a clock in a browser test: `warp(room, ms)` in `e2e/m1.helpers.ts` brings the next deadline nearer, never past it. It needs the server Playwright starts itself (`E2E=1`).
  - The whole folder runs at night on GitHub (`.github/workflows/e2e.yml`, or Run workflow). Before you start: `tools/ci-fail.sh e2e` shows what fell twice; fix it if it is yours, else one line in INBOX.
  - `check.sh` green → commit and push (with `[deploy]`), **then** the browser tests. They run while the work is already safe.
  - Fell beside other browsers, passes alone: one line in INBOX, go on. Falls twice alone and the product is right: the test is wrong; mend it within 5 minutes or mark it `fixme` with a line in INBOX.
  - Budget used up: stop testing, write in the Log what was not run, finish.
- Run `scripts/check.sh` once at the end. No benchmarks, old-against-new comparisons or reruns of passing tests unless the phase asks. For a bug that is hard to reproduce or a risky migration, check as much as you need.
- A bug fix starts with a check that fails because of the bug.
- Images: one `tools/contact_sheet.py` sheet per round, never single screenshots. "Unchanged" means `tools/imgdiff.py` says 0 changed pixels.
- Look phases: get a rough version working end to end, then improve what looks worst, then one `critic` subagent pass and one fix round. Stop there.
- Two failed attempts at the same thing: write "tried X, failed because Y" in the Log and change the approach. Still stuck: mark it PARTIAL.

## Finish
1. Every `Done when` item is checked by a command or a named image.
2. In the phase file: tick the items, write the Log (what changed, gotchas, what you assumed or could not test), then `phase.py set P## DONE`, or PARTIAL with the exact remaining steps.
3. Commit, with `[deploy]` in the message only if the phase says `Deploy: yes`. `git pull --rebase origin main`, `scripts/check.sh`, `git push origin HEAD:main`. If the environment blocks that push, open a PR and start the report with "CẦN MERGE TRƯỚC KHI CHẠY TIẾP".
4. `python3 tools/phase.py next`: if that phase says `chain: ok`, uses your model, and this conversation is still light, continue with it. If only its effort differs, end the report with "gõ `/effort X` rồi gõ `tiếp`".
5. Report in Vietnamese and append the same text to the Log. State as fact only what a command or image showed:
   Đã làm · Đã kiểm tra · Chưa thử được / đã giả định · Cậu cần làm (đánh số) · Link · **Tiếp theo: P## · tên · model · effort** (thêm "song song với P##" nếu `next` báo).

Stop early only for missing access or a secret, or a destructive action outside this repo.
