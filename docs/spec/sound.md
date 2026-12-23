# Sound effects (no background music yet)
The user's ear: dense, warm, compact, physically believable ("đặc, ấm, gọn, có vật lý"). Wood, cloth, card, rubber, soft plastic, air. A small world of handmade toys on a big table.

Rejected on sight: folk drums and hollow woodblock (tones ringing at 500–2900 Hz), bells, "ting", chimes, cheap xylophone, 8-bit and arcade, raw waveform sweeps, even arpeggios, stock riser plus boom, ASMR close-ups, unfinished one-layer beeps, a sound on everything.

## How they are made
- Start from real recordings: CC0 Foley (`bash tools/sfx_fetch.sh <dir>` pulls Kenney's paper, cloth, cards, wood, impacts, interface; the same repo has footsteps), then other CC0 sources reachable from GitHub or npm. Layer, cut, pitch, filter and place them into designed sounds with ffmpeg or `tools/sfx_core.cjs`. A bare oscillator is never the main layer.
- Each sound is designed from its event: what touches what, how many contacts, what is left ringing, how it ends. Contact + body + texture + a little shared room, so all of them live in the same place.
- Crowd voices (cheer, "ồ", laughter, clapping) only from real recordings. If no good CC0 source is reachable, leave them silent and list for the user exactly what to download (site, search words, file name, folder).
- Frequent sounds: quieter, shorter, 3–5 takes in rotation with slight pitch change. Rare moments: richer, wider, louder.
- `python3 tools/sfx_check.py` on every round: no RING, CLIP or unexplained LONG; loudness matched by K-weighting, frequent ticks about 8 dB under the biggest hits.

## Cue map (design the set; leave out what adds nothing)
| Where | Moments |
|---|---|
| Projector, quiz | player lands in the lobby (varies by who), question opens with the colour spread, last 5 seconds (tension without a clock tick or bell), time up, hitstop then reveal, wrong fills draining, bars rising, rank shuffle, lead change, streak, special moment, explain page turn |
| Projector, end | cutscene: footsteps to the podium, each place landing, winner's peak, crowd |
| Projector, modes | rope creak and strain, tumble, running feet, finish line, bracket card flip, match won |
| Projector, picker | counting, scatter of feet, seeker steps per ground (stone, grass, wood), stop and listen, bush, car door, cupboard, fake-out, catch, sack |
| Projector, tools | vote lands, post pinned to the wall, team cards dealt |
| Phone (muted by default) | tap an answer, locked, wardrobe change, own result good or neutral (never a "wrong" buzzer) |
| Everywhere | primary button press; other clicks stay silent |

## Engine
`apps/web/src/sound/`: Web Audio, buffers decoded ahead of time, unlock on first gesture, resume after interruption, mute and volume remembered (projector on at a modest level, phone muted), ducking under big moments, at most 8 voices, ≥ 50 ms between repeats, stereo position for 3D events. API: `sfx.play(id, {pan, gain, rate})`, plus `useViewSounds(view)` that turns phase changes into cues so screens need one line. Phone loads only its own few sounds, ≤ 60 KB, after unmuting. Projector set ≤ 900 KB (Opus/WebM with an AAC or MP3 fallback).
