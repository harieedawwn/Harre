# HANDOFF (2026-12-20) — for a fresh manager chat

## Context
Harre: classroom web app (Kahoot-like quiz + class tools like a hide-and-seek name picker). Projector = rich motion; phones = light controllers, often inside Zalo. Free Cloudflare only (Workers + Durable Objects). Repo: github.com/harieedawwn/Harre. Read CLAUDE.md, docs/spec/product.md, docs/DESIGN.md first. The user's interview: docs/spec/raw/interview-2026-12-19.json (taste section is the useful part). Research: docs/spec/notes.md.

## User (likes / dislikes)
- Talks Vietnamese, wants short answers, tables for comparisons; manager-style work: decide, plan phases for Claude Code workers, relay prompts to other AIs as .txt files (Gemini acc 1 = wording/naming, acc 2 = Q&A/ideas, ChatGPT/Gemini Deep Research, Grok, Antigravity+Blender for 3D). Usage is precious: tile screenshots into one contact sheet, never view single images.
- Taste: clean with breathing room + a touch of TV game show; several colours used smartly; every press animated with tasteful easing; bounce only at hero moments; projector motion 4/5, phone 2/5; light + dark both. Bans: emoji as UI, neon purple + glass cards, AI-landing-page look, "phèn", school-admin dryness, Be Vietnam Pro as main font, robotic linear slides. Likes Kahoot's look/animation and Quiz.com's question types. Bold-ish borders as accents OK. Mascot rabbit (assets/brand/source, colours may change) appears selectively.
- All UI text and names go through Gemini acc 1 (apps/web/src/text/vi.json is final for M1 keys).

## State (2026-12-20)
- P00 taste gate DONE: DESIGN.md LOCKED ("Sân khấu", Unbounded + Lexend, mirrored "Loang màu" fill), prototype at docs/design/taste-gate-final.html, report docs/design/P00-report.md. Rabbit = app icon only, later.
- P01–P06 DONE (M1). Live: https://harre.mi-makase24.workers.dev (on 2026-12-20 the user still saw the old P02 UI → check Cloudflare Builds). Picker (P05) art waits for a real background illustration; anything needing new art is paused.
- M2 queued: P07 teams + splitter ∥ P08 poll + wall, then P09 order/pinpoint + M2 verify. Deferred: tug-of-war, tournament, Google sign-in, sound/music, icon, 3D avatars, picker art. User has little Claude quota left: keep phases few.
- Executor prompt: same text every phase (the user has executor_prompt.txt).

## Errors met / avoid
- Fresh empty-repo clone had no origin/main tracking: use `git fetch origin main:refs/remotes/origin/main --depth=50`.
- Repo URL is https://github.com/harieedawwn/Harre.git (capital H).
- Don't read-deny folders a phase needs (P02 couldn't make the icon because of it).
