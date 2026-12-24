# INBOX
User writes bugs and wishes here. Executors fix small items in their own area and turn big ones into a note for the manager.

## Open
- The cup board keeps the exact 1600×900 canvas (two wings of a bracket), so it is small on an upright phone; it needs a drawing of its own there.
- Wall: the approval list opens on the projector itself, on purpose and with a note; a second screen for the teacher would be better.
- Formulas on the projector are drawn in KaTeX's serif at 1.21× (measured: KaTeX_Main 70px beside Archivo 58px): `katex.min.css` loads later than `ui/tokens.css` and wins at equal weight. Fix: `:root .katex{…}` in tokens.css, then check long formulas for overflow. The library already has its own rule.
- After a game there is no way back to hide-and-seek in the same room ("Đổi chế độ" shows quiz modes only), although the caught list would still be there.

## Later
- Background music, Google sign-in.
