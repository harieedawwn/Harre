# HANDOFF (2026-12-20) — for a fresh manager chat

## Context
Harre: classroom web app (Kahoot-like quiz + class tools like a hide-and-seek name picker). Projector = rich motion; phones = light controllers, often inside Zalo. Free Cloudflare only (Workers + Durable Objects). Repo: github.com/harieedawwn/Harre. Read CLAUDE.md, docs/spec/product.md, docs/DESIGN.md first. The user's interview: docs/spec/raw/interview-2026-12-19.json (taste section is the useful part). Research: docs/spec/notes.md.

## User (likes / dislikes)
- Talks Vietnamese, wants short answers, tables for comparisons; manager-style work: decide, plan phases for Claude Code workers, relay prompts to other AIs as .txt files (Gemini acc 1 = wording/naming, acc 2 = Q&A/ideas, ChatGPT/Gemini Deep Research, Grok, Antigravity+Blender for 3D). Usage is precious: tile screenshots into one contact sheet, never view single images.
- Taste: bold, darker, fashion; Kahoot energy in one hue with light and dark steps, never childish; several colours used smartly; every press animated with tasteful easing; bounce only at hero moments; projector motion 4/5, phone 2/5; light + dark both. Bans: emoji as UI, neon purple + glass cards, AI-landing-page look, "phèn", school-admin dryness, Be Vietnam Pro as main font, robotic linear slides. Likes Kahoot's look/animation and Quiz.com's question types. Bold-ish borders as accents OK. Mascot rabbit (assets/brand/source, colours may change) appears selectively.
- UI text is polished by Gemini acc 1 in batches; workers write plain Vietnamese meanwhile. Rejects bells, folk drums, cheap or unfinished sounds. Likes Vietnamese flavour, humour, expressive characters, compact phone UI.

## State (2026-12-23)
- Milestones 1 and 2 done and live (P00–P10, archived). Live: https://harre.mi-makase24.workers.dev, deployed by GitHub Actions on `[deploy]` commits; `/version.txt` shows the commit.
- New workflow: repo kit installed. A session is started by typing `chạy P##`; the executor follows docs/EXECUTOR.md. No prompt to paste.
- Milestone 3 (P11–P19) done and live. Milestone 4 from the user's first real use (2026-12-24): P20 avatar repair (hair under hats, caught face, turning wardrobe, mode pictures) and P21 roster, teams, picker, fonts may run in parallel → P22 class hall (tap to walk, dances from CMU mocap, sit and speak) → P23 fresh verify on weak machines. No Blender now: models are repaired by code. The ×N card lagged because it was built live at its start; it is now pre-rendered pictures moved by the compositor (done by the manager).
- Milestone 4 (P20–P23) done and live. 2026-12-24: the user threw away Gemini acc 2's brainstorm ("toàn tệ hại"), so don't bring those ideas back; he asked for a question library instead: P24.
- 2026-12-25: P24 (question library) live. The user got stuck in an old room (site reopened it by itself), sent an outside bug report (checked in P25's table) and three ideas: self-paced fast tug on phones without ×N, one-on-one duels on a stage (Olympia-like tension), flame for streaks only. P25, P26, P27 in parallel → P28 verify.
- **Only a person can test:** real phones (cheap Android and iPhone, inside Zalo on 4G, a call or a locked screen in the middle of a question); a real projector (weak light → light theme, 4:3, text from the last row, sound in the room); Cốc Cốc and Zen themselves (checked as Chromium and as Firefox 162); how fast the 3D scenes run on the teacher's own laptop (`/host?perf`).
- User's verdicts (2026-12-23): every colour is good, so each quiz picks one and the app stays charcoal; the studio ground is lame (dropped); three Gemini pictures are in as grounds; the boost is a wordless premium 3D card; portraits must show some body. Sound set approved.
- Quota: the user noticed 27–30 image reads in one phase. Every phase now has a sheet budget.
- User has plenty of quota for this milestone (Opus 5.6 up to high allowed) and wants speed through parallel sessions.
- Wording from acc 1 merged. The user rejected Gemini's 3D concept images (generic, a bit ugly) and gave the art direction to us: vinyl toys with sculpted faces (art-kit.md).
- The user got lost when the plan table and the steps didn't match: give one table with window, where, model, what to type.

## Decisions
- Seeker is a person, not the rabbit. Projector scenes stay bright. Question screen stays 2D and calm. Phone never loads a 3D engine.
- Movement and rig come from KayKit CC0, not hand-made.
- Sound effects are in; background music and Google sign-in are not. Old frames (P00 look, KayKit bodies) must not limit quality.

## Errors met / avoid
- `git fetch origin main:refs/remotes/origin/main --depth=50` in shallow clones.
- Don't read-deny folders a phase needs.
- English placeholders leaked into the live UI once: new strings are always real Vietnamese.
- The first entry flow had no home page linking join and create: check the path of a first-time user, not only screens.
- The manager's cloud VM can't open workers.dev; ask the user for `/version.txt` or a screenshot.
