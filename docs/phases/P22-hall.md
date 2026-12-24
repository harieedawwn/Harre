Status: CLAIMED 2026-12-24T03:07Z
Needs: P20, P21
Touches: packages/core/src/**, worker/src/**, apps/web/src/**, apps/web/public/3d/**, tools/3d/**, apps/web/e2e/**, assets/CREDITS.md, docs/**
Model: Opus 5.6 · medium — a new living place on top of finished parts, with hard limits on traffic
Chain: no
Deploy: yes
Read: docs/spec/protocol.md, docs/spec/architecture.md, docs/spec/art-kit.md, apps/web/src/three/README.md, docs/DESIGN.md

# P22 · Sảnh lớp: đi lại, nhảy, ngồi xuống nghe

## Goal
While waiting, the class lives in one hall on the projector: pupils walk where they tap, dance together, and when the teacher says so everyone sits down and one of them takes the microphone.

## Fixed: the hall
- It replaces the crowd in the lobby of every mode and is also a class tool on the home page ("Sảnh lớp"), from which the host goes on to any mode or tool with the same people.
- One indoor space in the quiz's colour: a low stage with a microphone, a wide dance floor, rows of seats, a few things to stand on or gather round. Built by code from the kit (`tools/3d/kit.mjs`). The join code, QR and start button stay readable at all times.
- **Moving = tap.** The phone shows a small map of the hall (one picture rendered from the scene, own portrait on it); a tap anywhere sends "go there" and the projector walks the avatar with the existing `route()`. No joystick, no stream of positions. Tapping stage, seat or a gathering place does the fitting thing there. Same on laptops with a click.
- Two people never stand in each other: the projector gives the nearest free place, walkers slide past each other, nobody is stuck for more than 2 s.
- **Emotes:** a row of buttons with small pictures: about 8 dances, wave, clap, jump, laugh. A dance goes on until the next tap. Three or more dancing the same dance near each other fall into step.
- **Sit and listen:** one host button sits the whole class down (all seated within 6 s, whoever joins later too), a second lets them go. Phones turn quiet: "Đang nghe", only "Giơ tay" and "Vỗ tay". Raised hands show on the avatar and in a list for the host. Tap a name or an avatar: that pupil walks up and takes the microphone (up to 4), camera and light turn to them, big name; "Về chỗ" sends them back. No sound is transmitted; the voice is the pupil's own in the room.

## Fixed: traffic (free plan: 100,000 requests a day, 20 incoming messages = 1 request, 13,000 GB-s a day)
- `go {x, z}` (two bytes each) and `emote {id}` skip the reducer: the DO checks role, range and rate and forwards them to host sockets only. No storage write, no broadcast to phones. The last place and emote live in the socket's attachment (see `persist: "soft"` in `RoomDO`), so a reloaded projector puts everyone back.
- A phone sends at most one `go` per 0.7 s (the last tap wins) and one emote per 1.2 s; the DO drops the rest. Nothing is sent while nobody taps.
- Sitting, raised hands and speakers are room state: reducer, saved, tested.
- Target for 42 phones tapping wildly for 10 minutes: ≤ 1,300 billed requests, 0 extra rows for moving and emotes. Write the measured numbers into architecture.md.

## Fixed: dances come from real dancers
- Source: CMU motion capture, free for any use, reachable from here: `github.com/una-dinosauria/cmu-mocap` (BVH, index in `cmu-mocap-index-text.txt`; clone sparse, take only the files needed, never commit them). Candidates: 15_04, 15_05, 15_12 (Egyptian walk, the Dive, the Twist, the Cabbage Patch in one take: cut them out), 18_15 and 20_01 (chicken dance), 55_02 (lambada), 55_12 (dancing bear), 55_20 (hippo ballerina), 60_* and 61_* (salsa), 05_* (ballet turns), 85_04 (fancy footwork). `Dance_A…C` may stay if they hold up beside them.
- `tools/3d/build-dances.mjs`: transfer world rotations bone by bone onto the KayKit rig from a matching rest pose, remove travel (dance on the spot, feet planted, no sliding, no foot under the floor), cut on a beat into a seamless 2–6 s loop, soften and exaggerate slightly for short toy bodies, arms kept clear of big heads and hats, 30 keys a second, meshopt. All dances ≤ 350 KB, loaded with the lobby.
- Credit in `assets/CREDITS.md` with the sentence CMU asks for.

## Fixed: weak machines
- 45 people dancing on an old laptop: no more than one skeleton update per avatar per drawn frame, far or small ones at half rate, blob shadows, one shared material. `govern()` lowers resolution first, then the update rate of the crowd; people never vanish.
- No 3D (weak, lost context, motion off): the same hall as a flat picture with portraits that glide to where they are sent. Every function works there too.

## Order and pictures
Traffic and reducer with tests → dances (script checks) → scene → phone → sit and speak → flat version. Commit and push after each.
Prove by script: loops (first and last pose within 2°), foot slide under 2 cm, no head or hat pierced by an arm, overlap under 5 cm among 45 walkers over 60 s.
Budget: 10 sheets, critic included; dances as 8 frames each on one sheet.

## Done when
- [ ] worker test: limits, forwarding to the host only, no storage write, projector reload restores places; `tools/class.mjs` with 42 wild tappers stays under the target
- [ ] core tests: sit, hands, speakers (max 4, leaves the room, late joiner), carried over by `switch`
- [ ] the scripts above pass; frame budgets of architecture.md hold with 45 dancers; `memory3d.spec.ts` stays flat
- [ ] e2e: tap on the phone moves that avatar on the projector, sit, invite to speak, back, start a quiz
- [ ] sheets: hall empty, 20 walking, 45 seated with a speaker, phone (free, seated), dances; `critic` pass, defects fixed

## Not now
- voice over the network, chat, furniture to place, music

## Log
