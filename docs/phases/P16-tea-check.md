Status: CLAIMED 2027-01-01T10:07Z
Needs: P15
Touches: packages/core/src/modes/tea/**, apps/web/src/host/tea/**, apps/web/src/play/**, apps/web/src/three/tea/**, apps/web/src/host/live/tea.ts, apps/web/src/text/**, apps/web/e2e/**, worker/src/**
Model: Opus 5.6 · medium — a fresh pair of eyes, finding and mending, no new ideas
Chain: no
Deploy: yes
Read: docs/spec/tea.md, docs/phases/P13-tea-rules.md, docs/phases/P14-tea-phones.md, docs/phases/P15-tea-stage.md, docs/spec/modes.md#The end on the phone

# P16 · Kiểm tra trà sữa, điện thoại gọn lại ở mọi chế độ

## Fixed
1. Play a tournament of 4 teams through the real server with scripted phones, 42 in the room, two of them on bad lines. Compare with tea.md line by line. Mend what is wrong, small things in the same session, big ones as a note in INBOX.
2. Time of a whole match on phone and TV: no flicker, no jump, no growing memory over three matches in a row; the seams between draw, names, tree, match, next game.
3. Look at it as somebody who sees it for the first time: does a pupil know within 5 s what to do at each station? Is there a minute in which one of the three, or the class, has nothing to do? Say so with numbers from the run.
4. **All modes, the end on the phone:** only one's own result (points, rank, cups, metres …), never "you won / lost", never "look at the board". Keep the sentence only where the phone would otherwise be empty or wrong (hide-and-seek while the seeker walks). List what changed.

## Done when
- [ ] list: claim, checked how, result; every fix with a test
- [ ] `scripts/check.sh`, whole e2e, `class.mjs` for tea and two other modes; at most 4 sheets
- [ ] modes.md (registry, tea, end on the phone), HANDOFF.md true

## Log
