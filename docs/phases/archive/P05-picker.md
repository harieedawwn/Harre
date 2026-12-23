Status: DONE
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
- [x] tests green; one recorded run sampled into a sheet (core 48, worker 10, e2e 4/4; qa/sheet.png = 8 frames of a 42-player run)
## Log
- 2026-12-19 P05 done (Opus 5.5). Core: `modes/picker/{logic,reducer}.ts` — seeded mulberry32 (seed = hash(code:round:now), shown in host view for replay), weights last ×0.1 / recent ×0.25 / else 1, targets drawn first then path (fast 2–4, cinematic 4–6 decoys, distance-weighted with drift to target, ~12% backtrack, near-miss "fake"/"search" beat before the catch), timings scaled to exactly the duration (+30% per extra catch). Spot layout lives in core (`spotLayout`) so host and path agree. Phases lobby → hiding → seeking → caught → (next = new round) … → ended ("done" = ended, needed by the RoomDO TTL check).
- Outside Touches (unavoidable wiring, kept minimal): protocol.ts (Picker* views/settings, `hide` msg, `seek`/`pickerSettings` host cmds; ServerMsg view unions), modes/types.ts (Mode generic over view types, `hide` event), modes/index.ts (registry line), RoomDO (route `hide`), worker index (`mode` in POST /api/rooms), host/App + play/App (switch on `"mode" in view`, picker create button), type narrowing in 3 existing tests, new worker/test/picker.test.ts + e2e/picker.spec.ts.
- Secrecy: a `hide` sends only to that phone + host (no broadcast; host gets counts). Host view has no spots until `caught`, and then only the caught players'. Tested in core + over real sockets.
- History: host localStorage `harre.picker.hist` (last 6 rounds, by name, one device = one class), sent with `seek`.
- Host scene: placeholder SVG set pieces (12 shapes, 4 answer colours, numbered), seeker = ink blob with eyes beside the piece, torch = dim layer with a soft hole moved by transform only; low/off motion hops without travel. GSAP lazy, host only; phone has no animation libs (phone js 75.0/90 KB).
- Dark theme: white on green (spot 4, 8, 12 badges, phone selected green) uses --on3, matching the upstream tile fix.
- Gotcha: the first full e2e run after a cold `wrangler dev` timed out game.spec once (150 s); it passed alone (26 s) and in the next full run (4/4, 50 s). Not a code change.
