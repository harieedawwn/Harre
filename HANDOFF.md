# HANDOFF (2027-01-01) — for a fresh manager chat

## Context
Harre: classroom web app (Kahoot-like quiz + class tools like a hide-and-seek name picker). Projector = rich motion; phones = light controllers, often inside Zalo. Free Cloudflare only (Workers + Durable Objects). Repo: github.com/harieedawwn/Harre. Read CLAUDE.md, docs/spec/product.md, docs/DESIGN.md first. The user's interview: docs/spec/raw/interview-2026-12-19.json (taste section is the useful part). Research: docs/spec/notes.md.

## User (likes / dislikes)
- Talks Vietnamese, wants short answers, tables for comparisons; manager-style work: decide, plan phases for Claude Code workers, relay prompts to other AIs as .txt files (Gemini acc 1 = wording/naming, acc 2 = Q&A/ideas, ChatGPT/Gemini Deep Research, Grok, Antigravity+Blender for 3D). Usage is precious: tile screenshots into one contact sheet, never view single images.
- Taste: bold, darker, fashion; Kahoot energy in one hue with light and dark steps, never childish; several colours used smartly; every press animated with tasteful easing; bounce only at hero moments; projector motion 4/5, phone 2/5; light + dark both. Bans: emoji as UI, neon purple + glass cards, AI-landing-page look, "phèn", school-admin dryness, Be Vietnam Pro as main font, robotic linear slides. Likes Kahoot's look/animation and Quiz.com's question types. Bold-ish borders as accents OK. The rabbit is the app icon only.
- UI text is polished by Gemini acc 1 in batches; workers write plain Vietnamese meanwhile. Rejects bells, folk drums, cheap or unfinished sounds. Likes Vietnamese flavour, humour, expressive characters, compact phone UI.

## State (2027-01-01)
- Live: https://harre.mi-makase24.workers.dev, deployed by GitHub Actions on `[deploy]` commits. Test page with made-up pupils: `/thu`; scenes: `/cine.html`; sounds: `/nghe`. P01–P07 are archived.
- Played with a real class of about 42 on 2026-12-26. It worked; phones were sometimes a little behind the TV or showed the question before for some seconds.
- P08–P12 are done and live (2027-01-01): lines of phones, disc and console between games, duel questions, tug for the class, winner's pair. The manager has read the logs, not re-run the tests on the merged state.
- P13–P16 are done and live (2027-01-01): "Tiệm trà sữa số một" (`docs/spec/tea.md`), on the home page like the others. Played with 42 scripted phones, not yet with a class. Every mode ends on the phone with the own result only (modes.md). Open decisions about it: docs/INBOX.md.
- P17 and P19 are done. **Now: P20** (fast tests), **P21** (question type "đoán nhạc", classic only), then **P18** (street, POV, auto-play, poses; best after his quota starts anew on Monday 4 January, 3:00). No subagents until then. He was angry that a small phase ran over an hour: checks are on a budget (EXECUTOR.md), and "Done when" must not ask for whole matches in the browser.
- His words on the prototype: the play is fine; the cup was bad because the liquid was too narrow for the cup; the packing made no sense; hands with a thumb and one soft shape are enough; walls need a quiet pattern; no labels and notes, "it is a game"; phones never compare winners.
- He is the MC in class and talks over the game: don't fill silences with text or sound. New modes come after these five.
- The GitHub account connected to the Claude app has no push access to this repo; the one in the git of his Windows computer has. So workers run locally (Documents/Harre, one clone per session), and the manager hands over commits as a bundle.
- Decided on 2027-01-01: white letter C on a slightly deeper amber; quiz = disc, mode always chosen by hand; two people with eyes shut before the winner in every ordinary ending, keep all other films; streak scene once per mark; last three boards hidden; the class answers along in duels; ties from 0.10 s; no awards shown before the table; the guide asks back once which mode it is for.
- He found the 2-hour P03 too long: keep phases near an hour.
- His words on the race: three lengths with the number of right answers in brackets, at most about 8 people, wrong = slower, quick answers build up speed, waiting loses it, a smart camera on the TV and keys for the angles on the host's laptop.
- The stage, the entrance and the tree of the duels are fine as they are.
- 2026-12-24: the user threw away Gemini acc 2's brainstorm, don't bring it back.
- **Only a person can test:** real phones (cheap Android and iPhone, inside Zalo on 4G, a call or a locked screen in the middle of a question); a real projector (weak light → light theme, 4:3, text from the last row, sound in the room); Cốc Cốc and Zen themselves (checked as Chromium and as Firefox 162); how fast the 3D scenes run on the teacher's own laptop (`/host?perf`).
- User's verdicts (2026-12-23): every colour is good, so each quiz picks one and the app stays charcoal; the studio ground is lame (dropped); three Gemini pictures are in as grounds; the boost is a wordless premium 3D card; portraits must show some body. Sound set approved.
- Quota: the user noticed 27–30 image reads in one phase. Every phase now has a sheet budget.
- Models are chosen per phase with a reason: Sonnet for small clear work, Opus medium by default, high only where a mistake is expensive or taste decides.
- Wording from acc 1 merged. The user rejected Gemini's 3D concept images (generic, a bit ugly) and gave the art direction to us: vinyl toys with sculpted faces (art-kit.md).
- The user got lost when the plan table and the steps didn't match: give one table with window, where, model, what to type.

## Decisions
- Seeker is a person, not the rabbit. Projector scenes stay bright. Question screen stays 2D and calm. Phone never loads a 3D engine.
- Movement and rig come from KayKit CC0, not hand-made.
- Sound effects are in; so is music from P01; Google sign-in is not. Old frames (P00 look, KayKit bodies) must not limit quality.

## Errors met / avoid
- `git fetch origin main:refs/remotes/origin/main --depth=50` in shallow clones.
- Don't read-deny folders a phase needs.
- English placeholders leaked into the live UI once: new strings are always real Vietnamese.
- The first entry flow had no home page linking join and create: check the path of a first-time user, not only screens.
- The manager's cloud VM can't open workers.dev; ask the user for `/version.txt` or a screenshot.
