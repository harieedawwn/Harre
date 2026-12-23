Status: CLAIMED 2026-12-23T22:52Z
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
- [ ] every mode from lobby to result, scripted, with 42 bots: scores match the spec (×2, ×3 and ×4 included), no answer or hidden identity reaches a socket early, reconnect, late join, host refresh, kick, lock, `switch` between all modes
- [ ] a messy class: 30% of phones on slow 4G with drops, two phones with the same name, one typing emoji and 20-character names, host laptop asleep for 60 s; the game finishes and scores survive
- [ ] Playwright runs the main flow in Chromium, Firefox (stands in for Zen) and WebKit phone emulation, with a Zalo user agent and blocked storage; Cốc Cốc is Chromium: check its UA path only
- [ ] `tools/load.mjs` rerun locally meets the load targets; bundle, asset and rows-written budgets hold
- [ ] CPU throttled 4× and 6×: phone taps respond ≤ 100 ms, no long task over 200 ms while answering
- [ ] `tools/sfx_check.py` clean, mute remembered, audio works after tab switch and iOS interruption (WebKit), phone silent by default; flicker test passes in all 3D scenes; cutscene skippable at any moment without breaking the room
- [ ] axe and overflow sweep over all screens in both themes: 0 failures
- [ ] INBOX.md holds only what is still open; HANDOFF.md states the real status and what only a person can test (real phones, projector, Cốc Cốc)

## Log
