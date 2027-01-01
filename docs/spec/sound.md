# Sound effects and music
The user approved this set of effects by ear on 2026-12-23. Change a sound only when they ask.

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

- `/nghe` (`apps/web/public/nghe.html`, not linked) plays every mode by itself for listening: the real projector in a frame, a real room, 12 made-up pupils. Each press of a mode opens a room (40 an hour per address).

## Cues
Ids live in `apps/web/src/sound/cues.json` (generated). Groups load on demand.
| Group | Ids | Played by |
|---|---|---|
| quiz | `lobby.land` `ui.press` `q.number` `q.open` (loudest 0.45 s in) `q.last` `q.timeup` `q.reveal` `q.bars` `explain.page` `board.shuffle` `board.lead` `moment.none` | `useViewSounds` |
| end | `end.step` `end.place3` `end.place2` `end.place1` `end.winner` (beats at 0.56, 0.92, 1.32 s) `end.award` | the film on the contact frame (steps, the name, the last pose), `ui.press` as the shutter when it freezes, `lobby.land` for each print on the table; without a film places and winner by `useViewSounds`; award by `useViewSounds` |
| modes | `tug.creak` `tug.strain` `tug.tumble` `race.step` `race.run` `race.finish` | the 3D scene on the contact frame; on flat screens `useViewSounds`, timed to `host/settle.ts` (tug: one strain at the start and at the end) |
| picker | `pick.count` `pick.scatter` `pick.step.stone/grass/wood` `pick.stop` `pick.bush` `pick.car` `pick.cupboard` `pick.fake` `pick.catch` (contact 0.34 s in) | the hide-and-seek scene |
| duel | `duel.start` (contact 0.1 s in) `duel.ask` `duel.tick` (once per answer, rate 1, 1.06, 1.12 …) `duel.lock` `duel.last` (3 s) `duel.right` `duel.wrong` `duel.late` `duel.won` `duel.champion` | `useBeats` in `host/cup/clock.ts`, on the server time of the step; the first lock when it arrives. At a result the right one is heard first, the other 0.42 s later; the same for both once |
| tea | `tea.sign` `tea.lamp` (each shop) `tea.shutter` `tea.sold` `tea.jam` | the scene `host/live/tea.ts`; on flat screens `tea.sold` is not heard |
| tea | `tea.count` (8 steps up) `tea.won` | `useCues` in `host/tea/state.ts`, on the server time of `count` |
| tools | `poll.vote` `wall.pin` `split.deal` | `useViewSounds` |
| phone | `ph.tap` `ph.lock` `ph.good` `ph.ok` `ph.wear` | `PhoneSound`; wear by the wardrobe |

Primary buttons on the host press softly (`.btn` in a CSS module, or `data-primary`); every other click is silent. At `board`, `view.moment` adds its sound after the shuffle: `leadChange` plays `board.lead`, the other common ones are silent on purpose. A rare moment has the sound first (`moment.none` for `noneRight`, `ui.press` as the shutter of `allRight`, `board.lead` for the rest; landings `lobby.land`), and the cues of the board (`boardCues`) wait until it is there.

## Songs to guess (projector only)
`host/music/song.ts` plays the cut of a `song` question twice, laid out on the audio clock from the room's `openAt` (read through the loudspeaker's clock, `sound/music/ear.ts`). A pause, a reload or a slip over 0.12 s starts it again at the right place with a 50 ms fade; it is never bent. MP3 cuts carry 1105 samples of delay that every browser plays: `CUT_SKIP` leaves them out. The gong is the user's file `song-gong.mp3`, as it is, when the answer comes; `q.timeup` and `q.last` stay silent and no track of ours plays. Level: that of the effects, never above full scale. When nothing can be heard the screen says why (`host/music/heard.ts`).

## Music of the questions (projector only)
- Classic and team, during `open`. Not on info pages; duels have a bed of their own. Fourteen tracks by the user in `public/music`, untouched. **His rule: one question = one whole track made for its length; nothing joined, looped or cut.** So a question lasts 10, 15, 20, 25 or 30 s (`TIMES` in `core/quiz/times.ts`; files with another number get the nearest). A new length = its track in `TRACKS` and the number in `TIMES`.
- **The gong at the end of every track is the sound of "time is up"**: it falls on `closesAt`, together with the clock on the screen reaching 0, `q.timeup` stays silent (`gongRang` in `sound/music/carried.ts`) and it rings until the reveal, which fades it out in 1 s. The gong is not at the nominal second (8.5 in 10-1, 20.67 in 20-4), so a track starts up to 0.7 s before or 1.5 s after the answers open. It comes in with a 0.6 s fade.
- `sound/music/plan.ts` is the composer: the last question comes home to the theme of the game, neighbours never share a track (when their length has two), gains even the loudness to −16 LUFS ± 0.5. Seed = room code and number of the game (`sessionStorage`, `harre.music.game`).
- `sound/music/score.ts` puts a track on the audio clock of any context. `host/music/question.ts` keeps the gong on `closesAt`: four times a second it asks which context time leaves the loudspeaker (`getOutputTimestamp`) and moves the music with a 0.12 s fade when it is more than 20 ms off, so a reload, a pause, a tab that slept and a slipping audio clock all end on time. Measured: within 9 ms.
- Everybody answered, the host moves on, line lost, page hidden: gone in 0.35 s under a closing low-pass; then `q.timeup` is heard as without music.
- Files: between questions the next track of every length is fetched (the view does not tell the next length), at the intro the right one is decoded. Not ready 0.6 s after it should have begun: that question stays without music and `q.last` counts down.
- `rope` (tug) and `race` run under a whole match (`BEDS`): about 2:54 long, gain only. `duel` (1:00) runs under the clock of every duel of the cup and ends with it; deciding questions are silent. `tea` (2:05) runs under a match of the tea shop, its gong at 122.2 s is the closing; the decider of 30 s hears the last 30 s before the gong. It is held to the match's clock: up to 3 % faster or slower for small differences, a leap above 0.25 s; closed early, it leaps to the gong, which rings on through `closing`.

## The host's own songs
- Files picked on this computer, kept in IndexedDB (`harre.music`), never uploaded; settings in `localStorage` (`harre.music`). One `<audio>` element streams them (`host/music/own.ts`). Loudness is measured once when a file is added (`sound/music/loudness.ts`): toward −16 LUFS, at most ±6 dB, peak at most −1 dBTP; files over 15 minutes get −3 dB unmeasured.
- "Khi nào" (`whenOf` in `host/music/prefs.ts`): the lobby of every mode, class tools included (on); the match of tug; board and the end of a game; class tools after their lobby. In between it stands still and goes on where it stopped. 0.6 s fades; question music and songs wait for each other.
- 14 dB down while somebody speaks to the seated class, in the ending film and at rare moments (`host/music/stage.tsx`).
- The button is in the bar beside the strip, so it never covers the stage. Untouched for 3 s the panel closes and the button fades to 30 %. Gone in films and duels.

## Music and effects together
Both music channels go straight to the output, beside the limiter of the effects, and follow the switch of the effects but only their own volume ("Âm lượng nhạc" beside "Âm lượng trò chơi" in the menu). Tracks come out at −16 LUFS ± 0.6; at the starting volumes that is 9 dB under the loudest 0.4 s of `q.reveal`, and with every volume at its top the sum peaks at −0.3 dBTP. Cues of question, reveal and ending dip the music by 4 dB for half a second. `e2e/music.spec.ts` measures all of this.

## Engine
`apps/web/src/sound/`: Web Audio, buffers decoded ahead of time, unlock on first gesture, resume after interruption, silent while the page is hidden. Setting per device in `harre.sound.host` (on, 60 %) and `harre.sound.play` (muted), read with `useSound()`.
- `sfx.play(id, {pan, gain, rate, delay, offset})` returns `stop(fade)`; a sound that is not loaded yet is skipped, never late. `sfx.load(group)` prepares a scene.
- At most 8 voices, ≥ 50 ms between repeats of one cue, never the same take twice in a row; cues marked `big` duck the rest.
- `useViewSounds(view, now)` in host/App.tsx turns phase changes into cues (`viewCues.ts` holds the rules, the same question sounds in every quiz mode). While a 3D scene is mounted it owns its cues (`host/live/own.ts`): the list leaves them out, and cues already waiting are taken back. The ×2 / ×3 / ×4 step has no sound of its own: `q.open` as the card swings in and again as it leaves (2.35 s), `lobby.land` for its contact (0.9 s), `ui.press` per word of the title (1.02, 1.12, 1.22 s). `<PhoneSound>` in play/App.tsx is the speaker button plus the phone's cues; the engine loads only after it is switched on.
- `window.__sfx` lists what was started; `e2e/sound.spec.ts` plays a full game against it.
- Budgets: projector set ≤ 900 KB, phone set ≤ 60 KB (build.py prints both). Opus in WebM, MP3 when that cannot be decoded.
