Status: CLAIMED 19:00Z 2026-12-19
Needs: P00, P02
Touches: apps/web/src/host/**, apps/web/src/play/**, apps/web/src/ui/**, apps/web/package.json, .claude/skills/gsap-*/**, .claude/skills/emil-*/**
Model: Sonnet 5.5 · medium — the look is locked and a working reference implementation exists (prototype HTML); this is porting + fixing against it, checked with contact sheets
Chain: no
Deploy: yes · Screenshots: ≤ 12 per round, one sheet per round
Read: docs/DESIGN.md (all), docs/design/P00-report.md (bugs + rejected list), docs/design/taste-gate-final.html (grep the parts you port; don't read it whole), docs/spec/protocol.md#Classic phases
## Do
0. Install skills into .claude/skills/: github.com/greensock/gsap-skills (core, react, timeline, performance) and github.com/emilkowalski/skills (motion ones). Check each LICENSE (MIT expected), copy SKILL.md + references only, add rows to assets/CREDITS.md.
1. Fonts: self-host via npm `@fontsource/unbounded` (600, 800) and `@fontsource/lexend` (400, 600), Vietnamese + Latin subsets only, `font-display: swap`. No Google Fonts or jsdelivr at runtime. GSAP from npm (host only). Credits rows.
2. apps/web/src/ui/tokens.css is locked (manager file): import it, don't change values. Build base components in ui/base/ (Stage with 1600×900 letterboxed canvas, Tile, Pad, Header counter, TimerTrack, Bar) from the prototype's CSS.
3. Port the projector classic flow to the locked design: lobby (QR, code, join URL, names), intro "Loang màu" exactly per DESIGN.md, question + mirrored fill, open/closed, reveal (hitstop, drain, correct ring/tag, bars, count roll, shake only at high), explain page, board, podium 3→2→1, awards toggle. Letters A B C D. Port only the "Sân khấu" + "Loang màu" + mirrored code; do NOT port introA/mosaic/confetti/.wash/.flash.
4. Phone: pads of letters, counter + seconds, tap ripple, chosen ring + others .35/saturate .5, screens crossfade 200 ms. No helper sentences (keys q.phoneLocked / q.phoneLookUp stay in vi.json but are not shown); the locked state is visual only.
5. Fix the P00 bugs: (1) correct-tile ring clipped/misaligned → raise z-index, ring via outline+outline-offset or box-shadow, check 1600×900 and fullscreen; (2) motion "Ít" = fades only, fills/states instant; (3) no dead code; (4) timer track pauses during hitstop.
6. Text that changes length (prompt, choices) auto-fits its box with the text-scale setting; long Vietnamese prompts with full diacritics and inline/display math never overflow. All labels from vi.json (add keys like q.wordCau with placeholders if missing).
7. Motion levels high/medium/low/off and prefers-reduced-motion wired everywhere; light theme checked for contrast (text ≥ 4.5:1, amber tile uses --on3).
8. Ratios: projector 16:9, 16:10, 4:3, 21:9 (letterbox); phone 360×640 portrait + landscape.
## Done when
- [ ] e2e from P02 green; size budgets pass
- [ ] sheet 1: host lobby, intro mid-frame, question filled, reveal (ring intact at both columns) — dark 16:9; sheet 2: same in light + 4:3 at max text scale; sheet 3: phone pads, chosen, locked at 360 px
- [ ] a contrast check script prints all text/background pairs ≥ 4.5:1 in both themes
## Log
