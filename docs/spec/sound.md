# Sound effects (no background music yet)
The user approved this set by ear on 2026-12-23. Change a sound only when they ask.

The user's ear: soft, warm, modern game sounds that fit the event. Not everything made of wood.
- **No random tones.** A frequent or functional sound (landing, vote, card, cloth, swoosh, bars, question open, reveal) has no melody and never changes pitch between plays. The engine adds no random pitch either.
- **Melody only at moments that mean something** (time up, new leader, nobody right, podium, winner, phone result): one to three notes. For new ones use the approved instrument, `felt()` in build.py (the sound of `q.timeup`): warm key, its octave fused below, soft padded touch. The podium and winner share one G major chord.
- Small things stay small: `q.open`, `q.bars`, `lobby.land` and `pick.fake` sit 12-14 dB under the reveal.
- The duels (P27, not yet judged by the user) may be louder and clearer than the rest: one felt key over a padded touch, low and round, 2–3 dB above the quiz. The "boop" of the question was asked for.
- Rejected: crowd voices and clapping, drum-like hits on the podium, paper cannon, bubble "boop", drumming fingers or rising tension in the last seconds (a plain clock is right), a sound for an answer streak, arcade, folk instruments, sharp or harsh highs.

## How they are made
- `bash tools/sfx/fetch.sh RAW` downloads the recordings (Kenney Foley, and Freesound CC0 clips from FSD50K listed in `tools/sfx/sources.txt`); `python3 tools/sfx/build.py RAW [cue ...]` rebuilds every file. Soft synthesis (keys, moving air, padded thumps, pops) carries most cues; recordings carry steps, paper, cards, cloth, rope, doors, leaves and the clock.
- Each sound is designed from its event: what moves, when it lands, how it ends. One shared soft hall keeps them in the same place.
- Frequent sounds: quieter, shorter, 3-5 takes in rotation that differ in texture. Rare moments: richer, wider, louder.
- `python3 tools/sfx_check.py apps/web/public/sfx`: no CLIP. RING is expected on the cues with notes and wrong on every other one; LONG is right for `q.last` (5 s) and `end.winner` (three beats).
- The user judges at `/sfx.html` (not linked): every cue in context order, scenes, Ưng / Không ưng, copy result. New proposals go to a separate audition page first, with the current sound next to them.

## Cues
Ids live in `apps/web/src/sound/cues.json` (generated). Groups load on demand.
| Group | Ids | Played by |
|---|---|---|
| quiz | `lobby.land` `ui.press` `q.number` `q.open` (loudest 0.45 s in) `q.last` `q.timeup` `q.reveal` `q.bars` `explain.page` `board.shuffle` `board.lead` `moment.none` | `useViewSounds` |
| end | `end.step` `end.place3` `end.place2` `end.place1` `end.winner` (beats at 0.56, 0.92, 1.32 s) `end.award` | the ending film on the contact frame (steps, the pose at the mark, the cup), `ui.press` as its shutter; without a film places and winner by `useViewSounds`; award by `useViewSounds` |
| modes | `tug.creak` `tug.strain` `tug.tumble` `race.step` `race.run` `race.finish` | the 3D scene on the contact frame; on flat screens `useViewSounds`, timed to `host/settle.ts` (tug: one strain at the start and at the end) |
| picker | `pick.count` `pick.scatter` `pick.step.stone/grass/wood` `pick.stop` `pick.bush` `pick.car` `pick.cupboard` `pick.fake` `pick.catch` (contact 0.34 s in) `pick.sack` | the hide-and-seek scene |
| duel | `duel.start` (contact 0.1 s in) `duel.ask` `duel.tick` (once per answer, rate 1, 1.06, 1.12 …) `duel.lock` `duel.last` (3 s) `duel.right` `duel.wrong` `duel.late` `duel.won` `duel.champion` | `useBeats` in `host/cup/clock.ts`, on the server time of the step; the first lock when it arrives. At a result the right one is heard first, the other 0.42 s later; the same for both once |
| tools | `poll.vote` `wall.pin` `split.deal` | `useViewSounds` |
| phone | `ph.tap` `ph.lock` `ph.good` `ph.ok` `ph.wear` | `PhoneSound`; wear by the wardrobe |

Primary buttons on the host press softly (`.btn` in a CSS module, or `data-primary`); every other click is silent. At `board`, `view.moment` adds its sound after the shuffle: `leadChange` plays `board.lead`, the other common ones are silent on purpose. A rare moment has the sound first (`moment.none` for `noneRight`, `ui.press` as the shutter of `allRight`, `board.lead` for the rest; landings `lobby.land`), and the cues of the board (`boardCues`) wait until it is there.

## Engine
`apps/web/src/sound/`: Web Audio, buffers decoded ahead of time, unlock on first gesture, resume after interruption, silent while the page is hidden. Setting per device in `harre.sound.host` (on, 60 %) and `harre.sound.play` (muted), read with `useSound()`.
- `sfx.play(id, {pan, gain, rate, delay, offset})` returns `stop(fade)`; a sound that is not loaded yet is skipped, never late. `sfx.load(group)` prepares a scene.
- At most 8 voices, ≥ 50 ms between repeats of one cue, never the same take twice in a row; cues marked `big` duck the rest.
- `useViewSounds(view, now)` in host/App.tsx turns phase changes into cues (`viewCues.ts` holds the rules, the same question sounds in every quiz mode). While a 3D scene is mounted it owns its cues (`host/live/own.ts`): the list leaves them out, and cues already waiting are taken back. The ×2 / ×3 / ×4 step has no sound of its own: `q.open` as the card swings in and again as it leaves (2.35 s), `lobby.land` for its contact (0.9 s), `ui.press` per word of the title (1.02, 1.12, 1.22 s). `<PhoneSound>` in play/App.tsx is the speaker button plus the phone's cues; the engine loads only after it is switched on.
- `window.__sfx` lists what was started; `e2e/sound.spec.ts` plays a full game against it.
- Budgets: projector set ≤ 900 KB, phone set ≤ 60 KB (build.py prints both). Opus in WebM, MP3 when that cannot be decoded.
