Status: CLAIMED 2026-12-24T04:02Z
Needs: P22
Touches: apps/web/**, packages/core/src/**, worker/**, tools/**, docs/**
Model: Opus 5.6 · medium — fresh eyes that built none of P20–P22
Chain: no
Deploy: yes
Read: docs/spec/product.md, docs/spec/modes.md, docs/spec/architecture.md

# P23 · Kiểm tra độc lập và chạy êm trên máy yếu

## Goal
A teacher with an eight-year-old laptop runs a whole lesson and nothing freezes, jumps to the end or breaks.

## Fixed
- Report only spec gaps, missing edge cases, correctness and performance bugs of P20–P22 and of what they touch, each with the command output that proves it. Skip style. Then fix them, failing check first.
- **Nothing heavy starts together with something that moves.** With the processor 6× slower (CDP), walk through home → lobby → ×2 card → question → board → rare moment → tug → race → film → podium → hall and record long tasks: none over 200 ms while an animation that the class watches is running, none over 1 s at any time after the lobby. Timed moments begin when their pictures and scenes are ready, never on a clock that runs ahead of them; if something is late it is shortened at the start, not skipped to the end.
- `weak()` in `host/motion.ts` guesses from cores and memory only. Let it learn: a machine that drew 3D slower than 25 fps for a while writes `harre.slow`; Settings gets "Máy yếu" (Tự động, Bật, Tắt). On a weak machine: no full-screen blur, lower 3D resolution from the start, small crowd effects off, everything still there.
- Pictures: at most 4 sheets; this phase works from command output.

## Done when
- [ ] a script for the walk above (`tools/slow.mjs`) passes at 6× and prints the ten longest tasks
- [ ] `scripts/check.sh` and all e2e pass; `tools/class.mjs` and `tools/messy.mjs` pass with roster, watchers, uneven teams and the hall
- [ ] phone at 6× slower: wardrobe, hall map and pads react within 100 ms
- [ ] bugs found are listed in the Log with their fix; what can only be tested on real devices is listed for the user in Vietnamese

## Log
