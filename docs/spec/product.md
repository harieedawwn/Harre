# Product scope (distilled from the user interview, docs/spec/raw/interview-2026-12-19.json; read that only if this lacks something)

Purpose: learning through play for one class (~42 students) first; other classes may use it if the free tier holds. Not school management: no attendance, seat map, long-term points board, timer, noise meter, raise-hand queue, boss fight, self-paced mode.

## Context
- Projector laptop: Windows office machine, Chrome / Cốc Cốc / Zen (Firefox). Back rows may not read small text → projector text scale setting up to max, still good-looking.
- Controller: teacher in some classes, a student in others. Approval: just the teacher's OK.
- Phones: mixed Android/iPhone, Wi-Fi or 4G, often opened from a Zalo group link. Some lessons have one phone per group (team mode must support one device per team). No iPhone available for testing → be defensive (WebKit tests).
- Join: short link, big QR on the projector, 6-digit code.
- Every subject: formulas (math, physics, chemistry `\ce{}`, biology) and images must render correctly.

## Milestone 1 (first real-class test)
1. Classic sync quiz: question types choice, multi, text, info + explanation/fun-fact flip after a question; images and formulas; Kahoot-like scoring with speed + streak (from 3 correct); late join; reconnect keeps name and score; lock room; a final film, then prints of the first three for the phones of the class; ranking and fun awards behind a small tab.
2. Hide-and-seek picker ("trốn tìm"): one round; phones pick a hiding spot (or sit out); a bot seeker visibly searches several spots naturally (not straight to the target) and catches 1+ people; fast mode default (~12 s, adjustable) and a slightly slower cinematic mode; soft-fair randomness (recently picked people are less likely, never impossible). Everything plays on the projector; phones only choose.
3. Content: upload JSON or ZIP (JSON + images) made by outside AIs using an in-app AI guide with a copy button; a plain, functional editor to fix/add questions; short share link (never encode a quiz in the URL).
4. Settings that matter: projector text scale, motion level high/medium/low/off, light/dark, phone sound (default muted, remembered), lock room, time per question, scoring options. Defaults must be good without touching anything.

## Milestone 2 (done)
Team battle, group splitter, poll, anonymous wall and word cloud, order and pinpoint questions, Kahoot-like entry.

## Milestone 3 (current, decided 2026-12-23; specs: modes.md, art-kit.md, DESIGN.md)
3D avatars and a 3D world; hide-and-seek rebuilt in 3D with bot and manual seeker; tug-of-war, race, tournament; class guess; same room for the next game; UI brought to one polished style; 200-player rooms and many rooms at once on the free plan; leftovers from INBOX.
Also in: designed sound effects (sound.md), an ending cutscene, moments between questions, compact phone UI.
Later, not now: background music, Google sign-in.

## Dropped
Blooket-style attack/steal cards (toxic for this class: "thắng là do leo lên, không phải đẩy người khác xuống").

## Hard taste rules (details in DESIGN.md)
Clean with breathing room, a touch of game show; several colours used smartly (not monochrome); every press has smooth, tasteful motion; bounce only at real highlight moments; never robotic linear slides; projector motion 4/5, phone 2/5. Bans: emoji as UI icons, neon purple + glass cards, "AI-made" look, cheap/"phèn", school-admin dryness, ad clutter, bells, folk drums, ASMR-like sounds. Mascot (rabbit) appears selectively, not everywhere; its colours may change. Fonts: personality, readable, not default-looking (not Be Vietnam Pro).
