Status: DONE
Needs: P20
Touches: packages/core/src/quiz/**, packages/core/src/modes/classic/**, packages/core/src/modes/host.ts, packages/core/src/protocol.ts, packages/core/src/media.ts, worker/src/**, worker/test/**, apps/web/src/editor/**, apps/web/src/host/**, apps/web/src/play/**, apps/web/src/text/vi.json, apps/web/texts.ts, docs/spec/**, apps/web/e2e/editor.spec.ts, apps/web/e2e/m2-types.spec.ts
Model: Opus 5.6 · medium — a new kind of media through all layers and a tool for cutting that must feel exact
Chain: no
Deploy: yes
Read: docs/spec/quiz-format.md, docs/spec/architecture.md, docs/DESIGN.md

# P21 · Câu đoán nhạc

No subagents, at most 3 sheets. Push after each part (format and storage, editor, game). Aim: 75 minutes, then PARTIAL.

## Fixed (decided by the user)
1. **Format.** Type `song`: `prompt` (default "Đây là bài hát gì?"), `audio`, 2 to 6 choices with one right answer (names of songs), `explain` as elsewhere, points as elsewhere. The time of the question **is** the length of the cut, one of `TIMES` (10, 15, 20, 25, 30 s); no other lengths. In a zip: `audio/…` with `start` in seconds (0 when missing) and `timeSec`. An AI cannot cut by ear: in the guide for AIs the type gets two lines.
2. **Editor.** Choose or drop a sound file (mp3, m4a, wav, ogg, flac, what the browser decodes; up to 50 MB; nothing but the cut leaves the computer). Waveform over the full width, a window of fixed length to drag; length as buttons 10 · 15 · 20 · 25 · 30, those longer than the file are off; shorter than 10 s: say so. **Easy to cut exactly**: a second, enlarged waveform around the start of the window, drag it there; buttons and arrow keys move by 0.1 s, with Shift by 1 s; the start can be typed (phút:giây,phần mười); "Nghe từ đầu đoạn", "Nghe 3 giây cuối", a line that runs along, click to hear from there. Opening a saved question shows its cut and can take a new file; the original is not kept, so moving the window later needs the file again: say it in one short line there.
   The cut is stored alone: 20 ms fades at both ends, loudness evened out like the game's own music, compressed in the browser (mono or stereo, about 96 to 128 kbit/s, ≤ 600 KB for 30 s), playable in Chrome, Edge and Safari. A small encoder is loaded only when a file is chosen. Limits and deletion like pictures; the total of a quiz is checked with a clear message.
3. **Classic only.** Every other mode leaves these questions out and says so where it counts its questions; a quiz of nothing else cannot be started there, with the reason beside the button.
4. **The course of a question.** T = length of the cut. Answering is open from the first note.
   play T → 2 s silence, in which the bar winds back to its start (a small, soft movement; **no countdown, no numbers**) → play T again → 0.5 s silence → gong and reveal together.
   So the question lasts 2T + 2.5 s, and points for speed run over that whole time; on the projector no other clock. Once everybody has answered: the music fades within 0.4 s, 0.5 s silence, gong, reveal. "Kết thúc câu" does the same. The gong is the user's own file, `public/music/song-gong.mp3` (3.7 s, rings at once, peak −3.5 dB): only for this type, as it is; fetched with the song; it rings out under the reveal; `q.timeup` stays silent.
   The game's own music is silent from before the first note until after the reveal. A pause (P19) stops song and bar at their place. Reload of the projector: goes on at the right place. The clock rules, the sound follows; no bending of speed. All of it is fetched and decoded before the question opens; if the browser refuses or the file is missing, the question still works and the host sees why.
5. **The picture.** Projector: the question, one bar that runs with the song (the real waveform filling up is welcome, nothing more), the choices. No notes, no discs, no dancing. Phones: pads as for a `choice`, no sound, never the name of the file; the address of the sound says nothing about the song.
6. **Reveal.** The right song as any right answer. It does not play by itself; the host has a button "Nghe lại" (start and stop) among the buttons that stay when the bar is folded; it stops with "Tiếp theo".

## Yours
- encoder and container, one row or several in the storage, own request or in the media pack (only the projector needs it)
- words in `vi.json`: plain, short

## Done when
- [x] core tests: timeline (T, 2T + 2.5, everybody early, paused in the silence, ended by hand), points, left out in the other modes, import with `start`
- [x] the cut starts within 30 ms of the chosen place (test with a made-up file of clicks); size of a 30 s cut in the Log
- [x] one browser test: file → cut → save → play with `warp` → reveal → "Nghe lại"; `npm run smoke`; `scripts/check.sh`
- [x] quiz-format.md, ai-guide.md, protocol.md true

## Not now
- typing the name, other modes, sound on phones, video links

## Log
2027-01-02. Format and times in `core/quiz/song.ts`; cut in `editor/song/`; sound in `host/music/song.ts`, bar in `host/SongBar.tsx`. Parts 1 to 3 went up in one push, not three.
- **Encoder**: `@breezystack/lamejs` 1.2.7 (LGPL), its own chunk, fetched at the first cut. A 30 s cut: **480,653 bytes** in stereo (128 kbit/s), 360 KB in mono (96), a few seconds of work. Files carry no LAME tag, so browsers play 1105 samples of delay: `CUT_SKIP`. Made-up clicks land within 30 ms of their place (test in `editor.spec.ts`).
- **Storage**: one row per cut in the table of the pictures, own request per song. The path is a hash of the cut, never the name of the file.
- Measured in the real page: two plays with 2 s between; pause comes back at its place; a reload too, but the browser wants one click first and the screen says so; everybody answered → fade 0.4 s, gong 0.9 s later; Space during "Nghe lại" stops it and goes on.
- Mine: the song sounds on when the tab is hidden (the room's clock runs on as well). A song file is at most 20 minutes (memory), a zip stays ≤ 40 MB. Songs of one quiz ≤ 24 MB (about 50 cuts of 30 s). Level never above full scale, even with the slider at the top.
- `import.test.ts` zipped only the pictures of the examples; it zips the sounds too now.
- Tests: core 537, worker 75, `check.sh`, smoke 7/7 (51 s), `editor`, `m2-types`, `music`, `library` 15/15; zip with songs and dropping a file by a throw-away script. Browser about 5 minutes. Sheets: 1.
- Not tried: Safari and Edge themselves, a real loudspeaker, an m4a/ogg/flac file, a file near 50 MB; the line "Bỏ qua … câu đoán nhạc" was seen in team only with nothing else left, the lobbies of tug, race, cup and tea were not looked at.

Đã làm: dạng câu Đoán nhạc, phần cắt nhạc trong trình soạn, phát hai lần, cồng, Nghe lại. · Đã kiểm tra: `check.sh`, smoke 7/7, 15 test trình duyệt. · Chưa thử: Safari, Edge, loa thật, file m4a/ogg/flac. · Cậu cần làm: nghe thử trên máy chiếu.
