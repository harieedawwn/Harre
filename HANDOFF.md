# HANDOFF (2026-12-20) — for a fresh manager chat

## Context
Harre: classroom web app (Kahoot-like quiz + class tools like a hide-and-seek name picker). Projector = rich motion; phones = light controllers, often inside Zalo. Free Cloudflare only (Workers + Durable Objects). Repo: github.com/harieedawwn/Harre. Read CLAUDE.md, docs/spec/product.md, docs/DESIGN.md first. The user's interview: docs/spec/raw/interview-2026-12-19.json (taste section is the useful part). Research: docs/spec/notes.md.

## User (likes / dislikes)
- Talks Vietnamese, wants short answers, tables for comparisons; manager-style work: decide, plan phases for Claude Code workers, relay prompts to other AIs as .txt files (Gemini acc 1 = wording/naming, acc 2 = Q&A/ideas, ChatGPT/Gemini Deep Research, Grok, Antigravity+Blender for 3D). Usage is precious: tile screenshots into one contact sheet, never view single images.
- Taste: clean with breathing room + a touch of TV game show; several colours used smartly; every press animated with tasteful easing; bounce only at hero moments; projector motion 4/5, phone 2/5; light + dark both. Bans: emoji as UI, neon purple + glass cards, AI-landing-page look, "phèn", school-admin dryness, Be Vietnam Pro as main font, robotic linear slides. Likes Kahoot's look/animation and Quiz.com's question types. Bold-ish borders as accents OK. Mascot rabbit (assets/brand/source, colours may change) appears selectively.
- All UI text and names go through Gemini acc 1 (apps/web/src/text/vi.json is final for M1 keys).

## State
- P01 room core DONE (tests incl. 42 players, secrecy, hibernation). P02 web skeleton running/next (Sonnet). P03–P06 TODO. P00 taste gate = Status MANAGER, owned by the manager chat → this is the next manager job.
- Executor prompt: same text every phase (the user has it as executor_prompt.txt).

## Next step: P00 taste gate (docs/phases/P00-taste-gate.md)
Build ONE artifact page (load art-direction, frontend-design, web-ui-multidevice skills first) with a switcher between 2–3 distinct directions. Each direction shows: projector question screen (16:9) with a long Vietnamese prompt + 4 choices + timer + answered count; the reveal moment (hitstop → correct pops, others recede, distribution bars); phone answer pads (360 px) and the locked "Chốt rồi, ngước lên bảng thôi" screen; light/dark toggle; real self-hosted-style Vietnamese fonts with personality (verify Vietnamese subset); motion level toggle. Use strings from vi.json. Sample question: "Nhân vật lịch sử Trần Quốc Toản gắn liền với câu chuyện nổi tiếng nào?" with choices "Uất ức vì không được bàn việc quân nên bóp nát quả cam" / "Dời kinh đô từ Hoa Lư ra Thăng Long" / "Cắm cọc gỗ đánh giặc trên sông Bạch Đằng" / "Trả thanh gươm báu cho rùa vàng giữa hồ", plus one chemistry question with $\ce{H2SO4}$.
At most one revision. Then lock the winner: fill docs/DESIGN.md (status LOCKED, palette, fonts, radii, borders, motion numbers), write apps/web/src/ui/tokens.css + a few base components in apps/web/src/ui/base/, set P00 Status DONE, push to main. P04 is blocked until then.

## Errors met / avoid
- Fresh empty-repo clone had no origin/main tracking: use `git fetch origin main:refs/remotes/origin/main --depth=50`.
- Repo URL is now https://github.com/harieedawwn/Harre.git (capital H).
