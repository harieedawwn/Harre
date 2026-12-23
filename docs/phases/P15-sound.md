Status: CLAIMED 2026-12-23T10:47Z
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
- [ ] `python3 tools/sfx_check.py apps/web/public/sfx` shows no CLIP and no RING, and every LONG has a reason in the Log; loudness spread as in sound.md
- [ ] a Playwright run through a full classic game logs each cue once at the right phase, none overlapping itself, silence when muted, setting remembered after reload
- [ ] phone and projector size budgets hold; the phone's initial bundle is unchanged
- [ ] audition page live; every source and licence in assets/CREDITS.md

## Not now
- music, voices saying words

## Log
