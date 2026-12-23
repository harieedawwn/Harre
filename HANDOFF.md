# HANDOFF (2026-12-20) — for a fresh manager chat

## Context
Harre: classroom web app (Kahoot-like quiz + class tools like a hide-and-seek name picker). Projector = rich motion; phones = light controllers, often inside Zalo. Free Cloudflare only (Workers + Durable Objects). Repo: github.com/harieedawwn/Harre. Read CLAUDE.md, docs/spec/product.md, docs/DESIGN.md first. The user's interview: docs/spec/raw/interview-2026-12-19.json (taste section is the useful part). Research: docs/spec/notes.md.

## User (likes / dislikes)
- Talks Vietnamese, wants short answers, tables for comparisons; manager-style work: decide, plan phases for Claude Code workers, relay prompts to other AIs as .txt files (Gemini acc 1 = wording/naming, acc 2 = Q&A/ideas, ChatGPT/Gemini Deep Research, Grok, Antigravity+Blender for 3D). Usage is precious: tile screenshots into one contact sheet, never view single images.
- Taste: clean with breathing room + a touch of TV game show; several colours used smartly; every press animated with tasteful easing; bounce only at hero moments; projector motion 4/5, phone 2/5; light + dark both. Bans: emoji as UI, neon purple + glass cards, AI-landing-page look, "phèn", school-admin dryness, Be Vietnam Pro as main font, robotic linear slides. Likes Kahoot's look/animation and Quiz.com's question types. Bold-ish borders as accents OK. Mascot rabbit (assets/brand/source, colours may change) appears selectively.
- All UI text and names go through Gemini acc 1 (apps/web/src/text/vi.json is final for M1 keys).

## State (2026-12-23)
- Milestones 1 and 2 done and live (P00–P10, archived). Live: https://harre.mi-makase24.workers.dev, deployed by GitHub Actions on `[deploy]` commits; `/version.txt` shows the commit.
- New workflow: repo kit installed. A session is started by typing `chạy P##`; the executor follows docs/EXECUTOR.md. No prompt to paste.
- Milestone 3 running, target "finished and polished" today: P11 avatars in Blender (must run locally on the user's Windows PC, Blender MCP) ∥ P12 hide-and-seek in 3D ∥ P13 UI ∥ P14 load + tug/race/cup → P15 avatars and 3D everywhere → P16 fresh verify. Specs: docs/spec/{art-kit,modes,architecture}.md, DESIGN.md.
- User has plenty of quota for this milestone (Opus 5.6 up to high allowed) and wants speed through parallel sessions.
- Waiting on the user: wording JSON from Gemini acc 1 (manager merges it into vi.json: accept only known keys, same placeholders); concept images from acc 2 (docs/ref/avatar-sheet, docs/ref/map).

## Decisions
- Seeker is a person, not the rabbit. Projector scenes stay bright. Question screen stays 2D and calm. Phone never loads a 3D engine.
- Movement and rig come from KayKit CC0, not hand-made.
- Sound and Google sign-in are not in this milestone.

## Errors met / avoid
- `git fetch origin main:refs/remotes/origin/main --depth=50` in shallow clones.
- Don't read-deny folders a phase needs.
- English placeholders leaked into the live UI once: new strings are always real Vietnamese.
- The first entry flow had no home page linking join and create: check the path of a first-time user, not only screens.
- The manager's cloud VM can't open workers.dev; ask the user for `/version.txt` or a screenshot.
