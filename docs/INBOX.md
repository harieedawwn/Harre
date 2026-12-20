# INBOX
User writes bugs and wishes here. Executors fix small items first (when no other phase is CLAIMED) and turn big ones into phase files.

## Strings waiting for final wording (Gemini acc 1)
(keys added with English placeholders; manager sends them to acc 1 in batches)
- P02: host.create, host.creating, host.errCreate, host.sampleNote, host.kick, host.unlock, host.newGame, join.errKicked, join.errEnded, join.errStarted, join.errName, join.errGeneric, podium.phoneEnded
- P05: picker.hostCreate, picker.hidden, picker.hostSeek, picker.hostAgain, picker.noneHidden, picker.found, picker.pace, picker.paceFast, picker.paceCinematic, picker.catches, picker.spots, picker.spotsAuto, picker.spotLabel, picker.phoneHiddenAt, picker.phoneOut, picker.phoneCaught, picker.phoneSafe, picker.phoneNextRound, picker.phoneLookUp (spot props are placeholder shapes, numbered only)
- P03: all `editor.*` keys added in P03 (editor.title … editor.mediaRequests) and `quizErr.*` (one per issue code, placeholder = the code); docs/spec/ai-guide.md prompt text needs a review pass
- P08: all `poll.*` and `wall.*` keys added in P08
- P07: team.count, team.devicePerson, team.deviceTeam, team.allowSecond, team.reshuffle, team.pick, team.taken, team.phoneYours, team.empty, team.phoneWait, split.hostCreate, split.who, split.whoAll, split.whoSome, split.whoRandom, split.randomN, split.by, split.byCount, split.bySize, split.manual, split.go, split.again, split.back, split.title, split.phoneOut, team.hostCreate (team.name = "Đội {n}" is the user's own wording)
- P09: q.orderHint, q.orderSubmit, q.pinHint, q.pinSubmit, q.pinNoImage, editor.typeOrder, editor.typePinpoint, editor.orderHint, editor.orderItem, editor.addItem, editor.regionHint, editor.regionN, editor.pinNeedImage, quizErr.{items_count,items_missing,regions_count,regions_missing,region_invalid,pinpoint_image} (quizErr.unsupported_type removed)

## From P04
- tokens.css: dark theme white text on --c4 was 2.93:1; fixed locally in ui/base (dark ink on green in dark theme). Manager may fold it into tokens.

## Later (manager notes)
- Free-tier ceiling is DO rows written (~1k per game → ~100 games/day). Fine for M1. If usage grows: persist answers in batches per question close, keep only a compact in-progress row.
- App icon from the rabbit (assets/brand/source/face-front.png → SVG + favicon/apple/maskable). Later, its own small phase; mascot does not appear on screens for now.
- WebKit/iPhone emulation for e2e: try in P06 (`npx playwright install webkit`); if the VM can't download it, note it.

## From P06 (found, not fixed)
- Phone: after a reload the answered pad is locked but own-choice ring is not restored (server only says `answered`). Cosmetic; echo the player's own value in PlayerView if wanted.
- Phone: `join.inAppHint` only on the code screen; players arriving through the QR/link hash never see it.
- docs/spec/protocol.md "Question flow" says phones show the prompt at intro; CLAUDE.md screen split wins and the server now strips it (manager: update protocol.md wording).
- Worker: `/m/<quiz>/<hash>` rebuilds the pack from SQLite on every request (≈10 MB for 20 images). Cache it if Free-plan CPU limits bite.
- Unused key: `q.phoneLocked` (phone shows a ringed pad instead).
