# Harre quiz format v1 (source of truth: packages/core/src/quiz/schema.ts; tests parse every example here)

Upload as `quiz.json`, or a `.zip` containing `quiz.json` + an `images/` folder. Outside AIs produce these from the in-app AI guide, so validation must be forgiving where harmless (trim strings, accept `"answer": "B"` shorthand) and precise in errors (path + message, e.g. `questions[3].choices: cần ít nhất 2 lựa chọn`).

```json
{
  "harre": 1,
  "title": "Lịch sử Việt Nam thời Trần",
  "lang": "vi",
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
      "type": "info",
      "prompt": "Phần 2: Hóa học",
      "body": "Sẵn sàng chưa?"
    }
  ]
}
```

## Fields
- Root: `harre` (=1, required), `title` (1–120), `lang` ("vi"), `defaults` {timeSec 5–240 (default 20), points}, `questions` (1–100).
- Common per question: `type`, `prompt` (1–300 chars), `image` (path inside the zip, optional), `timeSec`, `points` ("standard" | "double" | "none"), `explain` {text ≤ 1500, image}.
- `choice`: 2–6 choices, exactly 1 correct. `multi`: 2–6 choices, ≥1 correct. Choice `text` ≤ 120 chars or `image`.
- `text`: `accept` 1–10 strings ≤ 80 chars; `ignoreDiacritics` optional.
- `info`: `body` ≤ 600, no scoring, no timer (host advances).
- Reserved for milestone 2 (parse, reject with a clear "chưa hỗ trợ"): `pinpoint` {image, regions:[{x,y,w,h} in 0–1]}, `order` {items[] in correct order; phone taps items in order, no drag}.
- Rich text in `prompt`, `text`, `body`: plain text + inline math `$…$`, display math `$$…$$`, chemistry `\ce{…}` inside math (KaTeX + mhchem). No HTML; `**bold**` only. Line breaks with `\n`.
- Images: webp/png/jpg/gif/svg-as-image(not inline). The editor recompresses everything to WebP ≤ 1600 px long edge, ≤ 1 MB. Missing image file → error with the path.
- Shorthand accepted on import and normalised: `"answer": "B"` or `"answer": [0,2]` instead of `correct` flags; `"answers"` as alias of `choices`; `timeSec` as string digits.
