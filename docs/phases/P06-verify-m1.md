Status: DONE
Needs: P03, P04, P05
Touches: tests only, plus fixes for what it finds
Model: Sonnet 5.5 · high — evaluator pass against the spec; a builder grading itself misses broken loops
Chain: no
Deploy: yes (milestone) · Screenshots: ≤ 8, one sheet
Read: docs/spec/protocol.md, docs/spec/product.md#Milestone 1, docs/DESIGN.md#Motion (levels)
## Do
Report only spec gaps, missing edge-case tests, and correctness or data-loss bugs. Skip style. Paste the command output that proves each claim. Then fix what you found.
Also: install WebKit (`npx playwright install webkit`) and run the e2e on iPhone emulation; real devices are still the user's job.
Invariants to prove with scripted Playwright + worker tests: 42 bots full classic game on the deployed-like build; no answer leak; scores match the spec table; reconnect after 30 s offline keeps score; late join; locked room; host refresh mid-question resumes; picker fairness; phone memory stays low across 20 image questions (heap snapshot size); 360 px no horizontal scroll; Zalo UA path; budgets; motion off renders every phase.
## Done when
- [x] every invariant has a passing test or a filed INBOX item with reproduction
## Log

### 2026-12-20 evaluator pass
Invariant → proof (all green: `npm test` core 50 + worker 18, `npm run size` phone 75.0/90 KB, host 87.2/250 KB, chromium e2e 8 tests, `E2E_WEBKIT=1 npx playwright test webkit.spec.ts --project=iphone-webkit` 1 test).
| Invariant | Proof |
|---|---|
| 42 bots, full classic game on the built app | e2e/m1.spec.ts "42 bots" (raw WebSockets + real host page, 3 viewports for 42 long names) and worker/test/game.test.ts |
| No answer leak | m1.spec.ts scans every phone frame; worker/test/m1.test.ts (correct/accept/explain text before reveal); core reducer test |
| Scores match the spec table | core scoring.test.ts (table, streak, double, partial) + e2e wire check: total = sum of per-question points, wrong/silent bots 0, perfect bot rank 1 |
| Reconnect after 30 s offline keeps score | core reducer test "30 s offline" + worker test: all 42 phones drop and return with tokens |
| Late join, locked room | worker/test/m1.test.ts (late joiner `lateJoin`, lock/unlock, stranger token while locked), game.test.ts |
| Host refresh mid-question resumes | worker test (same closesAt/answered, game closes without host) + e2e reload of the real host page during `open` |
| Picker fairness | core picker.test.ts (weights never 0, 10k seeded picks within ±2%) + picker e2e/worker tests (unchanged, already passing) |
| Phone memory over 20 image questions | e2e/m1.memory.spec.ts: phone heap 2.5 → 3.1 MB, 0 media/image requests; host heap 2.7 → 5.4 MB, one pack fetch, ≤ 1 `<img>` at a time |
| 360 px no horizontal scroll | m1.spec.ts checks scrollWidth, scrollX and every element's right edge on every loop iteration through all phone phases (choice, multi, text, locked, result, podium) |
| Zalo UA path | Zalo UA, `#code?zarsrc=…`, storage cleared + reload, storage blocked (throws), hint on code screen |
| Budgets | `npm run size` |
| Motion off renders every phase | m1.spec.ts "motion off": no intro overlay, no hidden/filtered words, no stuck tiles, reveal reached |
| WebKit / iPhone emulation | installed (`npx playwright install webkit` + `install-deps webkit` worked here); webkit.spec.ts passes. Real devices are still the user's job |

Bugs found and fixed:
1. **Blocked storage crashed joining** (private mode / some in-app browsers: reading `window.localStorage` throws, the array literal was outside the try) → `net/token.ts` `stores()`.
2. **Storage wiped + reload showed the name form again** although the URL hash held the token: `play/App.tsx` only auto-joined when a name was saved → now joins when a token exists (server knows the name).
3. **Phones received prompt, choice text, media path and info body** (spec says letter pads only; wasted 4G bytes) → core `phoneQuestion()`; tests in reducer.test.ts and m1.spec.ts.
Filed (not fixed, in INBOX): after reload the answered pad is locked but its ring (own choice) is not restored; `join.inAppHint` only shows on the code screen, not for people arriving by QR/hash; protocol.md still says phones show the prompt at intro; media pack is rebuilt on every `/m/` request (≈10 MB for 20 × 500 KB images; fine at 1 per game, watch CPU on Free).
Gotchas: with a silent bot the question waits its full 20 s, so scripts end it from the host; `q.phoneLocked` is unused by the phone app (locked = ringed pad).
Deploy: requested by a follow-up commit tagged [deploy] (first commit missed the tag).
