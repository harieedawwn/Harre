# INBOX
User writes bugs and wishes here. Executors fix small items in their own area and turn big ones into a note for the manager.

## Open
- Wording from Gemini acc 1 is merged (2026-12-23). New keys: write plain Vietnamese and keep going.
- P17: Firefox/Zen and Cốc Cốc never checked; the number outline filter was only seen in Chromium.
- P12: the picker still uses the old `.ctl` group and the exact 1600×900 `Stage`. Move its buttons to `<Ctl>`/`<Sec>` (`host/shell/Shell`) so Space and the bottom-right corner work like elsewhere. `tools/slop_scan.py` has 2 findings left, both in `host/picker/` (a gradient without `in oklch`, the word "unlock"). Text on --c4 is now dark (--on4).
- `switch` can't target the built-in sample quiz (its id isn't 8 characters), so the app opens a new room for that one.
- P16: the tug and cup boards keep the exact 1600×900 canvas, so they are small on an upright phone; use `Stage fluid` when they are redrawn.
- P16: covers and backdrops go in `<Cover id>` and `<Backdrop>` (`host/home/Cover.tsx`); phone figures in `ui/Figure.tsx`.
- Wall: the approval list opens on the projector itself, on purpose and with a note; a second screen for the teacher would be better.

## Later
- Background music, Google sign-in.
