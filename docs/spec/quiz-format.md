# Harre quiz format v1 (source of truth: packages/core/src/quiz/schema.ts; tests parse every example here)

Upload as `quiz.json`, or a `.zip` containing `quiz.json` + an `images/` folder (and `audio/`). Outside AIs produce these from the guide the editor hands out as a file (`huong-dan-ra-de-harre.txt` = `ai-guide.md`), so validation must be forgiving where harmless (trim strings, accept `"answer": "B"` shorthand) and precise in errors (path + message, e.g. `questions[3].choices: cần ít nhất 2 lựa chọn`).

```json
{
  "harre": 1,
  "title": "Lịch sử Việt Nam thời Trần",
  "lang": "vi",
  "theme": { "color": "brick", "ground": "hill" },
  "defaults": { "timeSec": 20, "points": "standard" },
  "questions": [
    {
      "type": "choice",
      "prompt": "Trần Quốc Toản gắn liền với câu chuyện nào?",
      "image": "images/q1.webp",
      "choices": [
        { "text": "Bóp nát quả cam", "correct": true },
        { "text": "Dời đô ra Thăng Long" },
        { "text": "Cắm cọc trên sông Bạch Đằng" },
        { "text": "Trả gươm cho rùa vàng" }
      ],
      "keep": "final",
      "explain": { "text": "Năm 1282, vì còn nhỏ tuổi không được dự bàn việc nước ở Bình Than…", "image": null }
    },
    {
      "type": "multi",
      "prompt": "Chọn các chất là axit: ",
      "choices": [
        { "text": "$\\ce{HCl}$", "correct": true },
        { "text": "$\\ce{NaOH}$" },
        { "text": "$\\ce{H2SO4}$", "correct": true }
      ],
      "timeSec": 30
    },
    {
      "type": "text",
      "prompt": "Nghiệm của $x^2 - 5x + 6 = 0$ lớn nhất là?",
      "accept": ["3", "x = 3"],
      "points": "double"
    },
    {
      "type": "order",
      "prompt": "Sắp xếp các triều đại theo thứ tự thời gian",
      "items": ["Ngô", "Đinh", "Tiền Lê", "Lý"]
    },
    {
      "type": "pinpoint",
      "prompt": "Chỉ vào Hà Nội trên bản đồ",
      "image": "images/map.webp",
      "regions": [{ "x": 0.42, "y": 0.18, "w": 0.08, "h": 0.1 }]
    },
    {
      "type": "song",
      "prompt": "Đây là bài hát gì?",
      "audio": "audio/trong-com.mp3",
      "start": 42.5,
      "timeSec": 15,
      "choices": [{ "text": "Trống cơm", "correct": true }, { "text": "Lý cây đa" }, { "text": "Bèo dạt mây trôi" }]
    },
    {
      "type": "info",
      "prompt": "Phần 2: Hóa học",
      "body": "Sẵn sàng chưa?"
    }
  ]
}
```

## Fields
- Root: `harre` (=1, required), `title` (1–120), `lang` ("vi"), `defaults` {timeSec 10, 15, 20, 25 or 30 (default 20; any other number from 5 to 240 becomes the nearest of these, `TIMES` in core/quiz/times.ts: only lengths with a countdown track), points}, `questions` (1–100).
- `theme` (optional): `color` one of `ink sea emerald moss bronze brick wine plum`, `ground` one of `silk blocks class hill track`; both optional. Missing or unknown: the colour is picked from the quiz id and the ground is silk (`packages/core/src/theme.ts`). The look itself: DESIGN.md.
- Common per question: `id` (optional, letters, digits, `-`, `_`, ≤ 40; written by the editor so the library can follow a question; a bad or repeated one is dropped, AIs needn't write it), `type`, `prompt` (1–300 chars), `image` (path inside the zip, optional), `timeSec`, `points` ("standard" | "double" | "triple" | "quadruple" | "none"), `explain` {text ≤ 1500, image}.
- `choice`: 2–6 choices, exactly 1 correct. `multi`: 2–6 choices, ≥1 correct. Choice `text` ≤ 120 chars or `image`.
- `keep` (optional, any question with an answer; only the duels use it, and they ask `choice` only): `"quarter"`, `"semi"`, `"final"` or `"tie"`: the question waits for that round, or for a deciding question (modes.md, cup). The Vietnamese names of the rounds are read too; another value is dropped without an error (`quiz/keep.ts`).
- `text`: `accept` 1–10 strings ≤ 80 chars; `ignoreDiacritics` optional.
- `info`: `body` ≤ 600, no scoring, no timer (host advances).
- `order`: `items` 3–6 strings (≤ 120 chars) **in the correct order**. The projector shows them shuffled under letters A–F (shuffle fixed per room, never already solved); the phone shows the letters as pads, the player taps them in order (tap the last one again to undo) and confirms. Full points only if fully correct; with the room setting `partial`: points × longest run of correctly placed positions / n.
- `pinpoint`: `image` (required) and `regions` 1–10 × `{x, y, w, h}` in 0–1 of the image (x+w ≤ 1, y+h ≤ 1). The player taps a point; correct if inside any region. Exception to the screen split: the phone shows this one image (single request, not the media pack). Reveal shows the regions and a heat of every tap. Use it for map/location questions (a map image).
- `song` ("Đoán nhạc", only played in classic; course: modes.md): `audio` (path inside the zip, required), 2–6 choices with text only, exactly 1 correct, `prompt` by default "Đây là bài hát gì?", no `image`. `timeSec` is the length of the cut, `start` where it begins in the file (seconds, default 0). The whole song goes into the zip (mp3, m4a, wav, ogg, flac; ≤ 50 MB and 20 minutes each, the zip ≤ 40 MB); the editor cuts it on the computer and drops `start`. Too near the end: the cut moves forward; file shorter than `timeSec`: the longest length it has room for; under 10 s or unreadable: named like a missing picture.
  What is saved is the cut alone: `audio/<hash>.mp3`, 20 ms soft at both ends, −16 LUFS (peak ≤ −1 dBTP), mono 96 or stereo 128 kbit/s (`apps/web/src/editor/song/cut.ts`). ≤ 600 KB each, 24 MB per quiz, at most 120 pictures and songs together.
- Rich text in `prompt`, `text`, `body`: plain text + inline math `$…$`, display math `$$…$$`, chemistry `\ce{…}` inside math (KaTeX + mhchem). No HTML; `**bold**` only. Line breaks with `\n`.
- Images: webp/png/jpg/gif/svg-as-image(not inline). The editor recompresses everything to WebP ≤ 1600 px long edge, ≤ 1 MB. A file is found by its path, else in other capitals, with another ending (`cau-01.jpg` for `cau-01.png`) or in another folder, never by a guess between two. One that is not there leaves the quiz: it opens, and each question concerned is named once.
- Zip: `quiz.json` at the root, in a folder, or under another name when it is the only JSON; backslashes, `__MACOSX` and a ``` fence or words around the JSON do no harm.
- Shorthand accepted on import and normalised: `"answer": "B"` or `"answer": [0,2]` instead of `correct` flags; `"answers"` as alias of `choices`; `timeSec` as string digits.
