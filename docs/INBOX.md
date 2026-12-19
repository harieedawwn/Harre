# INBOX
User writes bugs and wishes here. Executors fix small items first (when no other phase is CLAIMED) and turn big ones into phase files.

## Strings waiting for final wording (Gemini acc 1)
(keys added with English placeholders; manager sends them to acc 1 in batches)
- P02: host.create, host.creating, host.errCreate, host.sampleNote, host.kick, host.unlock, host.newGame, join.errKicked, join.errEnded, join.errStarted, join.errName, join.errGeneric, podium.phoneEnded
- P05: picker.hostCreate, picker.hidden, picker.hostSeek, picker.hostAgain, picker.noneHidden, picker.found, picker.pace, picker.paceFast, picker.paceCinematic, picker.catches, picker.spots, picker.spotsAuto, picker.spotLabel, picker.phoneHiddenAt, picker.phoneOut, picker.phoneCaught, picker.phoneSafe, picker.phoneNextRound, picker.phoneLookUp (spot props are placeholder shapes, numbered only)
- P03: all `editor.*` keys added in P03 (editor.title … editor.mediaRequests) and `quizErr.*` (one per issue code, placeholder = the code); docs/spec/ai-guide.md prompt text needs a review pass

## From P04
- tokens.css: dark theme white text on --c4 was 2.93:1; fixed locally in ui/base (dark ink on green in dark theme). Manager may fold it into tokens.

## Later (manager notes)
- Free-tier ceiling is DO rows written (~1k per game → ~100 games/day). Fine for M1. If usage grows: persist answers in batches per question close, keep only a compact in-progress row.
- App icon from the rabbit (assets/brand/source/face-front.png → SVG + favicon/apple/maskable). Later, its own small phase; mascot does not appear on screens for now.
- WebKit/iPhone emulation for e2e: try in P06 (`npx playwright install webkit`); if the VM can't download it, note it.
