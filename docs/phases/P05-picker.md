Status: CLAIMED 2026-12-19T23:21Z
Needs: P04
Touches: packages/core/src/modes/picker/**, apps/web/src/host/picker/**, apps/web/src/play/picker/**
Model: Opus 5.5 · medium — signature interaction; the seeker's search must feel natural and funny, not scripted
Chain: no
Deploy: yes · Screenshots: sampled frames of one run, one sheet (6–8 frames)
Read: docs/spec/product.md#Milestone 1 (item 2), docs/DESIGN.md (the scene follows the "Sân khấu" look; no rabbit mascot on screen; seeker is an abstract character or light/torch, not the mascot)
## Do
1. core `modes/picker`: phases lobby → hiding (phones choose a spot or sit out; host sees count only) → seeking → caught → done. Spots: 6–12 depending on players (setting). Catch count setting (default 1). Fairness: weights from a per-room recent-pick history kept in the host's localStorage and sent at start (recently picked ×0.25, picked last round ×0.1, never 0). Seeker path: visits 2–4 decoy spots (fast) or 4–6 (cinematic) chosen to look natural (nearby spots, occasional backtrack), ends at the target spot; target chosen first, path built after. Duration setting (default fast 12 s, cinematic ~20 s); seed logged for replay.
2. Host scene: 2D illustrated map of hiding spots (built from tokens + SVG; assets placeholder until art), seeker character moving between spots with anticipation/peek beats, reveal of the caught name(s) with a hero moment; who hid where stays secret except the caught.
3. Phone: grid of spots (big targets), sit-out button, hidden screen.
4. Tests: weights never 0; distribution over 10k seeded runs matches weights ±2%; path always ends at the target; no spot assignment leaks to other phones.
## Done when
- [ ] tests green; one recorded run sampled into a sheet
## Log
