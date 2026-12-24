Status: CLAIMED 2026-12-24T21:39Z
Needs: P25, P26, P27
Touches: apps/web/**, packages/core/src/**, worker/**, tools/**, docs/**
Model: Opus 5.6 · medium — fresh eyes that built none of P25–P27
Chain: no
Deploy: yes
Read: docs/spec/modes.md, docs/spec/protocol.md, docs/spec/architecture.md

# P28 · Kiểm tra độc lập P25–P27

## Goal
Three sessions worked at the same time. What the user opens is one product without seams.

## Fixed
- First make sure everything of P25–P27 is on `main` and no branch holds anything more.
- Report only spec gaps, missing edge cases, correctness, data loss and performance bugs, each with the command output that proves it. Skip style. Then fix them, failing check first.
- Look hardest where the three meet: leaving and host-gone in the middle of a tug match and of a duel; `switch` between all modes in one room with a roster, watchers and typed names; the start rule for teams; settings remembered per mode; `RoomDO` saving less often in tug while the other modes still save every transition; phones on Slow 4G and at 6× slower CPU; keys on laptops.
- Pictures: at most 3 sheets.

## Done when
- [ ] `scripts/check.sh`, all e2e, `class.mjs`, `messy.mjs`, `slow.mjs`, `fonts_check.mjs` and the sweep pass
- [ ] one scripted lesson in one room: hall → tug → duel tournament → classic with a streak → hide-and-seek → leave; host reload in each, 0 errors
- [ ] budgets of architecture.md hold (phone first load, 3D, requests, rows)
- [ ] bugs found are in the Log with their fix; what only real devices can show is listed for the user in Vietnamese

## Log
