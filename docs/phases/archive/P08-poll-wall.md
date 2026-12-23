Status: DONE
Needs: P06
Touches: packages/core/src/modes/poll/**, packages/core/src/modes/wall/**, apps/web/src/host/poll/**, apps/web/src/host/wall/**, apps/web/src/play/poll/**, apps/web/src/play/wall/**, one registry line each in modes/index.ts + host/play mode menus
Model: Sonnet 5.5 · medium — two small class tools on the existing room engine
Chain: no
Deploy: yes · Screenshots: ≤ 6, one sheet
Read: docs/DESIGN.md, docs/spec/protocol.md#Durable Object rules
## Do
1. Mode `poll`: host types a question + 2–6 options (or quick presets: A–D, Có/Không, 1–5), opens it; phones tap one (single) or several (setting); projector shows live bars (throttled 4/s, bars animate with expo.out like the reveal bars, no correct answer); host closes → final result; host can start another poll in the same room without players rejoining. Anonymous: host never sees who voted what.
2. Mode `wall` (anonymous wall + word cloud): host types a prompt and picks display "thẻ" (cards) or "đám mây từ" (word cloud), switchable live. Phones send text ≤ 140 chars, max 3 per person (setting 1–10), 1 per 5 s. Moderation: host can hide any post (hidden posts vanish everywhere); setting "duyệt trước" (host approves before showing), default off. Cards layout: masonry columns that auto-fit, newest enter with the locked motion. Word cloud: normalise (NFC, lowercase, trim punctuation), count words and short phrases (≤ 3 words submitted whole), sizes by count, deterministic spiral layout on the host only, colours from the 4 answer colours. Posts are never stored after the room expires.
3. Security: all text rendered as text (no HTML), rate limits enforced in the DO, length caps in core schema.
4. Tests: poll tally, multi-select, anonymity (no playerId in host views of poll/wall), wall caps and rate limit, hide propagates, word-cloud counting with Vietnamese diacritics ("Hà Nội" = "hà nội"). e2e: 3 phones vote, 3 phones post, host switches cards ↔ cloud.
5. New UI strings → vi.json placeholders + INBOX list.
## Done when
- [x] tests + e2e green; budgets pass; sheet: poll live, poll final, wall cards, word cloud, phone input
## Log
- Core: modes/poll + modes/wall (+ poll/common.ts shared join/kick), protocol adds pollOpen/pollClose/wallOpen/wallClose/wallDisplay/wallHide/wallApprove, ClientMsg vote/post, reject reasons rate/cap. Poll host push throttled 4/s via the single alarm. Wall authors never in views; text ≤140 cp, control chars stripped, 3 posts default (1–10), 1 per 5 s, 400 posts/room cap.
- Web: host/poll, host/wall (cards masonry via CSS columns, cloud layout in wall/cloud.ts), play/poll (letter pads), play/wall (textarea). Hide is one-way in the UI (cmd supports unhide). Word cloud counts: ≤3 words whole, longer posts per word ≥3 letters.
- Gotcha: importing a runtime value from @harre/core in the phone bundle pulls zod (+28 KB gz, broke the 90 KB budget); WALL_MAX is duplicated locally in play/wall.
- Gotcha: e2e phones need one browser context each (shared localStorage reuses the saved token).
- Core/worker tests, build, size (phone 76 KB), e2e poll-wall pass; sheet checked: poll live/final, cards, cloud, both phones.
