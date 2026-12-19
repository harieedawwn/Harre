Status: CLAIMED 2026-12-19T23:50:04Z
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
- [ ] every invariant has a passing test or a filed INBOX item with reproduction
## Log
