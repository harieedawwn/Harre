Status: DONE
Needs: -
Touches: package.json, packages/core/**, worker/**, wrangler.jsonc, tsconfig*.json, vitest*.ts
Model: Opus 5.5 · medium — foundation + realtime/netcode edge cases (hibernation, reconnect, timing fairness); a wrong base costs every later phase
Chain: no
Deploy: no · Screenshots: 0
Read: docs/spec/architecture.md, docs/spec/protocol.md, docs/spec/quiz-format.md
## Do
1. npm workspaces scaffold (Node LTS, TS strict, ESM): `packages/core`, `worker`. Root scripts: build, test (quiet reporters), dev. `apps/web` comes in P02 (leave the existing apps/web/src/text/vi.json alone).
2. core: `quiz/schema.ts` (zod, forgiving shorthand + normalisation + path errors; a test parses every JSON example in quiz-format.md, extracted from the md at test time), `protocol.ts` (all message types as a zod discriminated union), `scoring.ts`, `text-normalize.ts` (Vietnamese NFC, optional diacritics strip), `modes/classic` reducer `(state, event, now) => {state, out, alarmAt}` covering every phase in protocol.md, `modes/index.ts` registry.
3. worker: routes per architecture.md (`/api/rooms`, `/ws/<code>`, `/api/quiz` create/get/update JSON only — images arrive in P03), `RoomDO` shell (hibernation API, attachments, single alarm, state persisted each transition, rebuilt in constructor, auto-response keepalive, rate limit, caps, 2 h expiry), `QuizDO` (JSON + editKey hash), `UsageDO` counter + overload error mapping. `locationHint: "apac"`.
4. Built-in sample quiz `packages/core/src/quiz/samples/sample-vi.json` (8 questions: choice, multi, text, info, one with `\ce{}`, one with display math, explain on two).
5. Tests: core unit tests (scoring table, streak, multi partial, text normalise incl. "Hà Nội" vs "ha noi", clamp of elapsed, late answer); worker integration tests with @cloudflare/vitest-pool-workers: host + 42 simulated players play the sample to the end; one player disconnects mid-question and rejoins with token (keeps score, sees locked state); late joiner; lockRoom; kick; force-evict the DO between questions (abortAllDurableObjects) and the game continues; message-spy asserts no `correct` key reaches any socket before `reveal`.
6. Check on developers.cloudflare.com the max SQLite value size for DO storage and record it in architecture.md.
## Done when
- [x] `npm test` green; the 42-player game test passes; secrecy test passes
- [x] `npx wrangler deploy --dry-run` succeeds
- [x] protocol.ts and protocol.md agree (any deviation written back into protocol.md with a reason)
## Log
- 2026-12-19 P01 done. npm workspaces (`packages/core`, `worker`), root `wrangler.jsonc` (no assets yet: P02 adds `apps/web/dist`). Core: quiz/schema.ts (zod 4, shorthand, issues = {path, code, message}; UI maps `code` → vi.json `quizErr.<code>` in P03), protocol.ts, scoring.ts, text-normalize.ts, modes/classic/reducer.ts, modes/types.ts + registry, samples/sample-vi.json. Worker: index.ts routes, room/RoomDO.ts, quiz/QuizDO.ts, usage.ts (UsageDO, warn at 70 % of 500 rooms/day). Tests: core 26, worker 8 (42-player game + secrecy spy, rejoin/late/lock/kick, abortAllDurableObjects mid-game, alarm + 2 h expiry, garbage/rate limit, quiz API).
- Deviations written into protocol.md ("As built in P01"): snapshot views (`host`/`view`) instead of per-phase messages, hostKey in ws query, `sync.rtt`, auto intro/closed timing, no answers table.
- Gotchas: npm 10.9 crashes (`null edgesOut`) resolving sharp/emnapi optional peers → `.npmrc` legacy-peer-deps=true. `@cloudflare/vitest-pool-workers` is renamed `@cloudflare/vitest-plugin` (1.13.0, export `cloudflareTest`). Reading node_modules is denied by settings: probe APIs by running code. Worker bundle 825 KiB / 134 KiB gzip (zod 4 classic); switch to `zod/mini` if startup CPU matters. Free-tier ceiling is DO rows written (~1k per game), noted in architecture.md.
