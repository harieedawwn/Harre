Status: TODO
Needs: P00, P02
Touches: apps/web/src/host/**, apps/web/src/play/**, apps/web/src/ui/** (except ui/tokens.css and ui/base/** which the manager owns), .claude/skills/gsap-*/**, .claude/skills/emil-*/**
Model: Opus 5.5 · medium — first real look + choreography from DESIGN.md; taste can't be fully specced
Chain: no
Deploy: yes · Screenshots: ≤ 12 per round, one sheet per round
Read: docs/DESIGN.md, docs/spec/product.md#Hard taste rules, docs/spec/protocol.md#Classic phases
## Do
0. Install skills into .claude/skills/: from github.com/greensock/gsap-skills (gsap-core, gsap-react, gsap-timeline, gsap-performance) and github.com/emilkowalski/skills (the animation/motion ones). Check each LICENSE (MIT expected), copy only SKILL.md + references, add rows to assets/CREDITS.md. Load art-direction and web-ui-multidevice skills if available.
1. Rebuild every classic screen with the locked tokens and base components: host lobby, intro, open (timer, answered count), closed, reveal (hitstop → correct pops, others recede, distribution bars), explain page flip, board (rank shuffle with Flip), podium 3→2→1, awards toggle; phone join, lobby, pads, locked, look-up, result.
2. Projector auto-fit text with the text-scale setting (prompt and choices shrink to fit their box, never overflow; long Vietnamese prompts with full diacritics, display math).
3. Motion levels and themes wired everywhere; prefers-reduced-motion → low.
4. Projector ratios 16:9, 16:10, 4:3 (old projectors), 21:9; phone 360×640 portrait and landscape.
## Done when
- [ ] e2e from P02 still green; size budgets pass
- [ ] contact sheet per round: each host phase at 16:9 light + dark, 4:3 at max text scale, phone screens at 360 px
- [ ] `python3 tools/slop_scan.py apps/web/src` clean if the tool exists
## Log
