Status: TODO
Needs: P02
Touches: apps/web/src/host/**, apps/web/src/three/**, apps/web/public/3d/**, tools/3d/**, apps/web/e2e/**, docs/**
Model: Opus 5.6 · high — the same craft for every scene
Chain: no
Deploy: yes
Read: docs/spec/art-kit.md, docs/DESIGN.md, docs/INBOX.md

# P03 · Điện ảnh, phần 2: mọi cảnh còn lại

Start only after the user has approved the scene of P02 (HANDOFF.md or INBOX.md says so; his remarks there come first).

## Goal
Every cutscene in Harre is made like the approved one, and no two feel like the same template.

## Fixed: scenes, all with Blender performances, keyed light and the player of P02
- **Final film** (classic, race, teams): third, second and winner each with their own staging, not the same walk three times; the five stories (normal, close, comeback, runaway, team) differ in acting and rhythm; the class photo has groups that belong together, late movements, somebody who blinks. 16–24 s, skippable at any moment.
- **Tug:** a start (two teams come in from the dark on both sides, take the rope, it goes tight, the light opens) of about 4 s, and an end where the loss of balance runs through the team one by one and the winners understand it a moment later.
- **Race:** the line-up and the finish.
- **Rare moments:** seven kinds, each its own small idea in 2.5–3 s.
- **Hide-and-seek:** no black people any more. When hiding ends the light goes out for real; whoever hides is only a pair of eyes that blink in the dark of a place, all alike, so nothing is given away (these eyes are what a teacher who seeks taps on). The catch: the torch finds the place, the eyes go wide, and the pupil **steps out of the dark into the beam**; only there do you see who it is. The server's rules and the secrecy tests stay.
- `uInk` and the `shadow` avatars are deleted.

## Order and pictures
Tug → final film → hide-and-seek → race → rare moments; push after each. Every scene passes `smooth.mjs` before anybody looks at it. Budget: 16 sheets, critic included (once in the middle, once at the end).

## Done when
- [ ] all scenes are listed in `/cine.html` and pass `smooth.mjs`, framing in 16:9 and 4:3 and the overlap check with 3, 20 and 45 people
- [ ] `slow.mjs` at 6×: no task over 50 ms in a running scene; `memory3d.spec.ts` flat; size budgets hold
- [ ] all e2e pass, hide-and-seek secrecy too; `scripts/check.sh`
- [ ] nothing in the code paints a person black; dead film code and data are gone; DESIGN.md and art-kit.md describe the present

## Not now
- duels, music, new modes

## Log
