# Sound effects (no background music yet)
The user's ear: dense, warm, compact, physically believable ("đặc, ấm, gọn, có vật lý"). Wood, cloth, card, rubber, soft plastic, air. A small world of handmade toys on a big table.

Rejected on sight: folk drums and hollow woodblock (tones ringing at 500–2900 Hz), bells, "ting", chimes, cheap xylophone, 8-bit and arcade, raw waveform sweeps, even arpeggios, stock riser plus boom, ASMR close-ups, unfinished one-layer beeps, a sound on everything.

## How they are made
- `bash tools/sfx/fetch.sh RAW` downloads the recordings (Kenney Foley, and Freesound CC0 clips from FSD50K listed in `tools/sfx/sources.txt`); `python3 tools/sfx/build.py RAW [cue ...]` rebuilds every file. No synthesis: each cue in build.py is a timeline of recorded contacts. More CC0 recordings can be found by searching the FSD50K metadata (51,000 labelled clips, single files on Hugging Face).
- Each sound is designed from its event: what touches what, how many contacts, what is left ringing, how it ends. Contact + body + texture + one shared small room, so all of them live in the same place.
- Crowd voices only from real recordings. They have pitch, so sfx_check marks them RING: that is expected for `crowd.*` and nothing else.
- Frequent sounds: quieter, shorter, 3–5 takes in rotation with slight pitch change. Rare moments: richer, wider, louder.
- `python3 tools/sfx_check.py apps/web/public/sfx` on every round: no RING, CLIP or unexplained LONG; loudness matched by K-weighting, frequent ticks about 8 dB under the biggest hits. LONG is right for `q.last` (exactly 5 s), `end.winner` (confetti) and `crowd.*`.
- The user judges at `/sfx.html` (not linked): every cue in context order, scenes, Ưng / Không ưng, copy result. Ten cues have a second candidate in `public/sfx/alt/`, not used by the app; to ship one, swap the `alt='b'` marks in build.py and rebuild.

## Cues
Ids live in `apps/web/src/sound/cues.json` (generated). Groups load on demand.
| Group | Ids | Played by |
|---|---|---|
| quiz | `lobby.land` `ui.press` `q.number` `q.open` (loudest 0.47 s in) `q.last` `q.timeup` `q.reveal` `q.bars` `explain.page` `board.shuffle` `board.lead` `board.streak` | `useViewSounds` |
| crowd | `crowd.ooh` `crowd.aww` `crowd.laugh` `crowd.cheer` `crowd.clap` | `useViewSounds` (moments, podium, awards); laugh is free |
| end | `end.step` `end.place3` `end.place2` `end.place1` `end.winner` (loudest 0.55 s in) | places and winner by `useViewSounds`; steps by the cutscene |
| modes | `tug.creak` `tug.strain` `tug.tumble` `race.step` `race.run` `race.finish` `cup.flip` `cup.win` | the mode's own scene |
| picker | `pick.count` `pick.scatter` `pick.step.stone/grass/wood` `pick.stop` `pick.bush` `pick.car` `pick.cupboard` `pick.fake` `pick.catch` (contact 0.34 s in) `pick.sack` | the hide-and-seek scene |
| tools | `poll.vote` `wall.pin` `split.deal` | `useViewSounds` |
| phone | `ph.tap` `ph.lock` `ph.good` `ph.ok` `ph.wear` | `PhoneSound`; wear by the wardrobe |

Primary buttons on the host press softly (`.btn` in a CSS module, or `data-primary`); every other click is silent. At `board`, `view.moment` adds its sound after the shuffle (`leadChange`, `solo`, `noneRight`, `allRight`, `streak`; `fastest` is silent).

## Engine
`apps/web/src/sound/`: Web Audio, buffers decoded ahead of time, unlock on first gesture, resume after interruption, silent while the page is hidden. Setting per device in `harre.sound.host` (on, 60 %) and `harre.sound.play` (muted), read with `useSound()`.
- `sfx.play(id, {pan, gain, rate, delay, offset})` returns `stop(fade)`; a sound that is not loaded yet is skipped, never late. `sfx.load(group)` prepares a scene.
- At most 8 voices, ≥ 50 ms between repeats of one cue, never the same take twice in a row; cues marked `big` duck the rest.
- `useViewSounds(view, now)` in host/App.tsx turns phase changes into cues (`viewCues.ts` holds the rules). `<PhoneSound>` in play/App.tsx is the speaker button plus the phone's cues; the engine loads only after it is switched on.
- `window.__sfx` lists what was started; `e2e/sound.spec.ts` plays a full game against it.
- Budgets: projector set ≤ 900 KB, phone set ≤ 60 KB (build.py prints both). Opus in WebM, MP3 when that cannot be decoded.
