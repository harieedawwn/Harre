Status: CLAIMED 2026-12-19 17:13 UTC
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
- [ ] `npm test` green; the 42-player game test passes; secrecy test passes
- [ ] `npx wrangler deploy --dry-run` succeeds
- [ ] protocol.ts and protocol.md agree (any deviation written back into protocol.md with a reason)
## Log
