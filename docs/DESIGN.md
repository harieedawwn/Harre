# DESIGN (status: DRAFT — direction gets locked after the manager's taste gate; until then UI phases must not start)

## Feel
Clean with breathing room + a touch of TV game show. Several colours used smartly (never monochrome), bold-ish borders as accents allowed. Every press has tasteful motion. Projector motion 4/5, phone 2/5. Light and dark themes both first-class.

## Bans
Emoji as icons or UI; neon purple + glassmorphism cards; generic "AI landing page" look (centered hero, gradient blobs, uniform rounded cards); school-admin dryness; ad clutter; Be Vietnam Pro as the main face; robotic linear slides; bounce everywhere; sounds like bells, folk drums or ASMR.

## Motion rules (draft numbers, tuned at the taste gate)
- Entrances ease-out `cubic-bezier(0.23,1,0.32,1)`; never ease-in on entrances; exits 40–60% shorter than entrances.
- Never animate from scale(0): start 0.9–0.95 + opacity. Press: scale 0.97, 100–150 ms.
- UI transitions ≤ 300 ms on the phone; projector screen changes 400–700 ms choreographed; stagger 30–80 ms, max 6 items, total < 700 ms; ≤ 3 groups moving at once.
- Overshoot springs only at hero moments (correct answer reveal, podium, someone caught).
- Hitstop 50–100 ms before big reveals (≥ 250 ms cooldown). Screen shake = trauma² with smooth noise, decays linearly, projector only, motion level ≥ medium.
- Motion levels: high (all), medium (no shake, shorter staggers), low (fades + position only, ≤ 200 ms), off (instant, keep state changes readable). prefers-reduced-motion → low.
- Phone tap feedback < 50 ms, locally, before the server answers.

## Tokens / fonts / palette
Pending taste gate (manager builds 2–3 directions for A/B on a phone + projector). Will be written to apps/web/src/ui/tokens.css.

## Mascot
Rabbit appears only at chosen moments (lobby, picker, podium, empty/error states); colours may change to fit the palette; icon from assets/brand/source/face-front.png.
