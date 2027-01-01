# tea · Tiệm trà sữa số một
Name in the app: **Tiệm trà sữa số một**. Two shops with three players each against each other for 2 min 2 s; the class are the customers. Tournament of 2–8 teams. A game, not a simulation of learning: no labels where the thing itself tells it, no notes, no comparing.

## Stations (first person, phone upright, one player each, fixed for the match)
| | does by hand | machine between the rooms |
|---|---|---|
| **Kho** | plugs the one hose into one of 11 tanks | pump: each right answer +2 portions, about 4 fill a tank (8). Wrong: jams 2.5 s. Next question by itself until full or another tank is chosen |
| **Pha chế** | holds the tap up to the line, drags the topping in, holds the cover | lever sends the tray (1–3 cups) through the hatch. Wrong: hatch stays shut 2.5 s, cups stay |
| **Giao** | puts a cup into the packing machine, later drags the bag to the right customer | the machine starts by itself (1.3 s), its button turns from dark to bright green, then the question. Right: packed. Wrong: the cup comes out unpacked, 1 s |
- A wrong answer never destroys anything: it only keeps the way shut.
- Everybody sees the orders; the challenge of Kho is one hose for eleven tanks, not secrecy. Tanks start half full.
- Bags hide the cup (remember it) or are clear; setting. Wrong customer: shakes the head, the bag comes back.
- A cup nobody ordered is thrown away with what was in it.
- Somebody missing: a helper works the station, slower than a pupil (`modes/tea/watch.ts`, `shop.ts HELPER`). It comes after 3 s without a line and after 15 s without an action (6 s, then 3 s, for who sits idle again and again; a wrong answer is no action), and goes when the player acts again and has been back for 2 s; who was idle needs more right answers each time, at most 5. What was in their hands stays; beside a helper a wrong answer shuts nothing. The match never stops for one phone.
  - Simulated (120 matches, one such player, share of what a whole team sells): gone for good, on and off, idle, wrong on purpose: 73–103 %, the least for Pha (`tea.sim.test.ts` holds 70 %).

## Menu
4 teas (truyền thống, matcha, khoai môn, socola) × 4 toppings (trân châu, pudding, thạch, dâu tươi) × 3 covers (phô mai with a wedge, kem with a cookie, kem tươi as a swirl). Every drink has exactly one of each. Each has its own outline and colour: it must be known from the last row.
Prices like a real shop in Vietnam, all in 5.000đ: truyền thống 25.000, matcha / khoai môn / socola 30.000; trân châu and thạch 5.000, pudding and dâu tươi 10.000; phô mai and cookie 10.000, kem tươi 5.000. Tip 0 / 5.000 / 10.000 by waiting time.

## Customers
- Three stand side by side at each counter; they face the counter, backs to the class. Served ones leave on their own side, out of the picture, along a second lane; the next come in from there along the first: nobody walks through anybody, nobody into the depth. Three more orders are known already (the notes on the string).
- Bots keep the line full; both shops get the same row of bot orders, so luck decides nothing. A real order takes the place of a bot order nobody has started: one for the same drink if there is one, else the one that came last.
- The class answers questions on the phone; three right ones fill the bar, then one picks a shop and the three parts. A shop with no free place says "Hết chỗ"; the bar stays full. For 4 s (`TEA_KEEP_MS`) a fresh place is only for pupils with a full bar and no drink yet in this tournament, longest waiting first; their phone says "Đến lượt bạn". Then the first to tap has it. Simulated with 42 pupils, 7 matches, two on bad lines: everybody who filled the bar in time had a drink (`tea.class.test.ts`).
- The pupil's own avatar stands there, and may emote while it waits at the counter. "Quay lại" turns it round to the class or back: head, shoulders, then two steps on the spot, 0.6 s (`host/tea/spin.ts`); an emote turns it first; after 5 s without anything it turns back by itself. The computer's people only look at a friend now and then. A customer whose phone is gone stays in the line as an ordinary guest. When served: the drink on the phone (straw in, hold to drink), and the bar starts again.
- Last 24 s: no new orders, both counts on the TV are hidden.
- On the TV a pupil stands under the shortest end of their name that only they have in this class, so it can be big.

## Winning
Most cups sold. Equal: more tips. Equal again: one decider of 30 s. Money is shown only at the end, each phone shows only its own shop (cups, then money), never who won: that is on the TV. After the last match: the cups of the own shop in all matches together; a customer sees how many drinks they had.

## Flow
draw teams (3 each, 2–8 teams) → each team takes its stations and names its shop, 30 s, all at once; host may skip: unnamed shops get a name from a safe list → tree (every team a squad of three, see DESIGN.md) → host starts a match → dark stage, the two teams walk in, their sign lights up → 2:02 → gong, signs turn to "Đóng cửa", people leave, 2 s of quiet → counts → tree. The host starts every match by hand. Byes as in `cup`.
The day runs from 8:00 to 22:00 on a clock with hands that shakes in the last 16 s; the light goes from morning to neon. While the shops are open they stand on a Vietnamese pavement; in the last 24 s it sinks (7 s) into the dark stage.
Music: `public/music/tea.mp3`, 125 s, **gong at 122.2 s = closing**, rest fades out. Nothing is cut; the speed is always 1 (`host/music/bed.ts`, rule in `keep.ts`): it starts at the right place and jumps only when more than 0.3 s off, never twice in 10 s. What is left of the difference the picture takes: shutters and people wait for the gong that is heard. After a match the tree strikes out the loser, 1.5 s later the winner moves up, as in `cup`.

## Over a player's shoulder (TV)
Setting "Góc nhìn người chơi", on. An upright phone picture on black, "POV · Tên", comes up between the two shops, which move apart and get smaller: no count covered, nobody hidden. 7–9 s. Hands and things only: nothing of a question, not even that one is being asked. It is a replay from what the room already tells the TV (`host/tea/replay.ts`, the hand of `play/station/ghost.ts`); phones send nothing for it.
- Comes (`host/tea/pov.ts`): no pupil at a counter for 3 s and something begins (a tank plugged, a cup, a bag); not in the first 15 s nor the last 30 s, 20 s apart, at most 3 a match, none in a decider. Nobody twice before the others, the shops take turns, never a helper or somebody offline. A class that keeps the counters full never sees it.
- Goes early when a pupil walks in. A pause freezes it. Weak machines and low motion do without.
- `node --experimental-transform-types tools/3d/tea/pov.mjs rules|look [OUT]` proves all of this over recorded matches.

`/thu`: "Tự chơi" lets the same hand play the own station, questions included; the station can be chosen, "Tôi chơi" takes over at any moment. `/thu?auto=kho|pha|giao` begins with it.

## Questions
Types a phone can answer with one tap (as `tug`, without text and pinpoint). Each player has an own run from `tug/deck.ts`. Quiet rule against rote: answered right in under about 1.2 s twice = known by heart, comes much later. They pop up at once (≤ 100 ms), no decoration. Nothing that tells the right answer is on the wire before the answer.
