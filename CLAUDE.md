# Harre

Classroom web app (Vietnam, Vietnamese UI). Two halves: in-lesson class tools (hide-and-seek name picker, poll, anonymous wall/word cloud) and Kahoot-like quiz games. One projector screen (host, rich motion) + student phones (controllers, ultra-light, often inside Zalo's in-app browser on 4G). Free tier only, budget 0.

## Stack
- npm workspaces. `packages/core` pure TypeScript: quiz schema (zod), protocol types, mode reducers, scoring. No DOM, no Cloudflare APIs. Unit-tested with vitest.
- `worker/` Cloudflare Worker + Durable Objects (`RoomDO` per live room, `QuizDO` per saved quiz). Serves static assets of `apps/web`.
- `apps/web/` Vite + React 19 + TS + CSS Modules. Two entries: `/` = player (phone, light) and `/host` = projector + editor (rich; GSAP; heavy parts lazy-loaded).
- Specs: docs/spec/architecture.md, protocol.md, quiz-format.md, product.md. Taste: docs/DESIGN.md.

## Commands
- `npm ci` · `npm run build` · `npm test` (core + worker, quiet) · `npm run e2e` (Playwright, uses `$CHROME_PATH` when set) · `npm run dev` (wrangler dev, background it).

## Code map
- packages/core/src/{quiz,protocol,modes/<id>,scoring,text}: one folder per mode, registered in `modes/index.ts` (1 line per mode).
- worker/src/{index.ts routes, room/ RoomDO shell, quiz/ QuizDO store, usage.ts}
- apps/web/src/{play/ phone, host/ projector, editor/, ui/ shared components + tokens, net/ socket client, text/vi.json all UI strings}

## Hard rules
- Game logic lives only in `packages/core` reducers `(state, event, now) => {state, out, alarmAt}`. The DO is an I/O shell.
- Correct answers never reach a player socket (or the host) before the `reveal` step. A test guards this.
- In Durable Objects: no setTimeout/setInterval (they keep the object awake and billed). Use one storage alarm. Persist state on every transition (hibernation wipes memory).
- Phone (`/`) gets no GSAP, no three, no KaTeX unless the quiz has math (lazy). Animate only transform/opacity/clip-path. Budgets in architecture.md.
- Every UI string comes from `apps/web/src/text/vi.json` by key. New keys get plain, standard Vietnamese right away (never [English placeholders]: they showed up in the live UI). Product/mode names may be polished later by Gemini acc 1.
- Entry flow is Kahoot-like: `/` = join with a code + link "create your own"; `/host` = home with quiz list (Play / Team / Edit), "new quiz" and class tools. Anyone can both join and create; never split users into roles.
- Never Read single screenshots: tile with `python3 tools/contact_sheet.py ... --out qa/sheet.png` (crop to the changed region) and Read only the sheet. "Unchanged" = `python3 tools/imgdiff.py before.png after.png`, with `before` shot before the first edit.
- Run dev servers in the background; kill any command running over 3 minutes.
- No emoji in UI, no neon-purple + glass cards, no bells/folk drums/ASMR sounds (see DESIGN.md bans).

## Screen split (do not "fix" this)
- The question, its text, images and formulas live ONLY on the projector/TV (/host). Phones show letter pads (A B C D), counter, seconds, own result. Phones never load the media pack and show no prompt or choice text. Text/multi types still need an input / confirm button on the phone.

## Phases
docs/phases/Pxx-*.md, one per phase (Status/Needs/Touches/Model). Bugs and wishes: docs/INBOX.md.

## Compact instructions
Keep: current phase id + its Done-when state, files changed, failing test names. Drop: tool output, logs, screenshots.

## Deploy
GitHub Actions (.github/workflows/deploy.yml) deploys on pushes to main with [deploy] in the message, or by hand. Live version: /version.txt (commit sha). Cloudflare Workers Builds is disconnected; don't re-add it.
