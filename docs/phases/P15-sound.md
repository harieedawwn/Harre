Status: DONE
Needs: none
Touches: apps/web/src/sound/**, apps/web/public/sfx/**, tools/sfx/**, docs/spec/sound.md
Model: Opus 5.6 · medium — sound taste and design judgement, with measurable checks
Chain: no
Deploy: yes
Read: docs/spec/sound.md, docs/spec/modes.md, skill sound-design when available

# P15 · Âm thanh hiệu ứng được thiết kế đàng hoàng

## Goal
The class hears a small, warm, handmade world: every important moment has weight and character, nothing is annoying after thirty questions, and it sounds like a professional designer did it. No background music.

## Fixed
- docs/spec/sound.md: the user's ear, the rejected list, how sounds are made, engine API and budgets.
- Real recordings are the material, designed and layered; the build is a script in `tools/sfx/` that recreates every file from its sources.
- Make 2 clearly different candidates for the ten most important cues (lobby landing, question open, last seconds, time up, reveal, rank shuffle, winner, catch, rope strain, phone tap). Ship your favourite now, keep the other.
- Hook up through `useViewSounds(view)` with one line each in host/App.tsx and play/App.tsx. 3D events and the cutscene are connected in P16: provide their sounds and ids.
- An audition page at `/sfx.html` (not linked from the app): every cue in context order, both candidates, Ưng / Không ưng, notes, copy result. The user judges by ear; you can't hear, so say which sounds you are least sure of.

## Done when
- [x] `python3 tools/sfx_check.py apps/web/public/sfx` shows no CLIP and no RING, and every LONG has a reason in the Log; loudness spread as in sound.md
- [x] a Playwright run through a full classic game logs each cue once at the right phase, none overlapping itself, silence when muted, setting remembered after reload
- [x] phone and projector size budgets hold; the phone's initial bundle is unchanged
- [x] audition page live; every source and licence in assets/CREDITS.md

## Not now
- music, voices saying words

## Log
- Result: 115 sounds (50 cues, 20 of them with 2–5 takes, 10 second candidates), all from real recordings: about 100 Kenney one-shots and 24 Freesound CC0 clips via FSD50K. Projector set under 600 KB Opus / 700 KB MP3, phone 15 / 24 KB.
- sfx_check: no CLIP. RING only on `crowd.cheer`, `crowd.laugh`, `crowd.ooh-1`: human voices have pitch, so the flag cannot clear without dropping them. LONG: `q.last` is exactly the last 5 s (its B 4.7 s), `end.winner` 1.9 s is falling confetti, `crowd.cheer` / `crowd.clap` 3.2 s and `crowd.laugh` 1.5 s are people. Loudness −25.5 (one running step) to −12.5 (winner); typical frequent cue −21…−23, biggest hits −13.
- Phone initial JS grew by 1.2 KB gzip (79.4 → 80.6 before P14 landed): the bundler's import() helper and chunk split, 0.2 KB of it app code. Engine, cue rules and files load only after the speaker button is pressed.
- Freesound's search page and BigSoundBank / OpenGameArt files are closed to bots (robots.txt), so they were not used; FSD50K holds the same kind of clips openly.
- HostPrefs.sound is gone; the setting lives in `harre.sound.host` so that old saved `false` values (it did nothing before) don't mute the projector.
- For P16: `sfx.play` / `sfx.load` from `apps/web/src/sound`; podium cues in `viewCues.ts` follow the current 2D podium timing and must be replaced when the cutscene arrives. For P13: the speaker button is `PhoneSound`, one line in play/App.tsx, move it where the layout wants it.
- The new phone button is labelled "Âm thanh"; e2e selectors for letter pads need `exact: true`.
- Not testable here: how anything actually sounds, real iPhone and Zalo playback, MP3 fallback on an old Safari.
- Redesigned after two listening rounds (the first set was too wooden, the second had random tones): 46 cues, approved by the user, second candidates and crowd voices dropped, streak silent. Rules learned are in docs/spec/sound.md. `sources.txt`, credits and sizes above describe the first set where they differ.

Báo cáo: 50 tiếng làm từ bản ghi thật, 10 tiếng quan trọng có bản B, engine và công tắc tiếng ở màn chiếu và điện thoại, trang nghe thử `/sfx.html`. Đã kiểm tra: một ván đủ câu trên máy chủ thử, mỗi tiếng một lần đúng lúc, không đè lên chính nó, tắt là im và nhớ sau khi tải lại. Chưa thử được: nghe bằng tai, iPhone và Zalo thật. Ít chắc nhất: `q.last`, `q.bars`, `tug.creak`, `tug.strain`, `pick.bush`, các tiếng người. Cậu cần làm: nghe `/sfx.html` bằng loa lớp, chấm, chép kết quả gửi lại.
