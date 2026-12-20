Status: DONE
Needs: P06
Touches: packages/core/src/modes/team/**, packages/core/src/modes/split/**, packages/core/src/teams.ts, apps/web/src/host/team/**, apps/web/src/host/split/**, apps/web/src/play/team/**, apps/web/src/play/split/**, small registry/menu lines in host/App.tsx + play/App.tsx + modes/index.ts
Model: Sonnet 5.5 · medium — reuses the classic engine and locked UI; rules below are exact and testable
Chain: no
Deploy: yes · Screenshots: ≤ 6, one sheet
Read: docs/spec/protocol.md#Classic phases, docs/DESIGN.md (tokens, tile states), apps/web/src/host/Question.tsx + ui/base (reuse, don't restyle)
## Do
1. core `teams.ts`: balanced random assignment (sizes differ by ≤ 1, seeded), team colours = the 4 answer colours then 2 extra from tokens, team names default "Đội 1…" via vi.json key with {n}.
2. Mode `team` (team battle): same question flow and secrecy as classic. Host settings: number of teams 2–6 (default 4), devices "mỗi người một máy" | "mỗi đội một máy". Per-person: team score per question = average points of the team's members present at question open (missed = 0), so team size doesn't decide the winner. Per-team device: a phone joins by choosing a team (one device per team; a second device for the same team is refused unless host allows). Board and podium show teams (members listed small). Host can reshuffle teams in the lobby.
3. Mode `split` (group splitter, class tool): host chooses players (all / tick some / random N) + team count or team size, presses split; projector reveals teams with the locked motion (tiles fill in team colours, names stagger in); phones show only their team name + colour. Also accepts a manual name list pasted on the host (one per line, saved in host localStorage) for classes with few phones.
4. Host home gets a simple mode picker (classic, team, split, picker) using existing components; picker entry stays but is marked as coming later if its art is missing (keep current P05 code untouched).
5. Tests: assignment balance over 1k seeds; average scoring table; per-team-device refusal; no answer leak in team mode; e2e: host + 4 phones in 2 teams play 3 questions.
6. New UI strings: keys with [English placeholder] in vi.json + list under "Strings waiting" in INBOX.
## Done when
- [x] tests + e2e green; budgets pass; sheet: team lobby, team board, split reveal, phone team screen
## Log
- core: `teams.ts` (seeded balanced deal, rebalance, team average, rank); modes `team` (wraps classic reducer: same flow/secrecy, team score = average of members present at open, per-team device via `pickTeam`, `teamTaken` error) and `split` (all/ticked/random N, by count or size, typed names). Protocol: TeamHost/PlayerView, SplitHost/PlayerView, cmds `teamSettings`/`reshuffle`/`split`, msg `pickTeam`. View unions list the specific views before classic (zod strips unknown keys otherwise).
- web: host `team/Team.tsx` (lobby, board, podium), `split/Split.tsx`, mode picker on host home (classic, team, split, picker; picker art exists so no "coming later"); phone `team/`, `split/`. Added `--c5`/`--c6` to tokens.css (teal, orange) for teams 5-6.
- Tests: teams.test (1k seeds), team.test, split.test, worker/test/team.test, e2e/team.spec (4 phones/2 teams x3 questions; split 6 phones + typed names). Sheet qa/sheet.png: team lobby, team board, split setup, split reveal, phone team screen.
- Gotcha: phone importing a value from @harre/core pulls zod (+29 KB, over budget); phone files keep a local colour helper.
- Not done: phones on real devices; team-mode awards stay individual (classic awards page).
