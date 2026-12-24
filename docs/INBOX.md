# INBOX
User writes bugs and wishes here. Executors fix small items in their own area and turn big ones into a note for the manager.

## Open
- The cup board keeps the exact 1600×900 canvas (two wings of a bracket), so it is small on an upright phone; it needs a drawing of its own there.
- Wall: the approval list opens on the projector itself, on purpose and with a note; a second screen for the teacher would be better.

- Native tooltips are drawn by the system in its own font; most likely the odd font reported for the mode hints, as nothing else is drawn in a foreign font. `host/home/Home.tsx` still has two (`title={t(`mode.${m.id}.desc`)}` on the tool buttons and the posters): show the line of the marked mode as text under "Chọn chế độ" instead. The editor's icon buttons have some too. `node tools/fonts_check.mjs --title` lists them.
- After a game there is no way back to hide-and-seek in the same room ("Đổi chế độ" shows quiz modes only), although the caught list would still be there.

## Later
- Background music, Google sign-in.
