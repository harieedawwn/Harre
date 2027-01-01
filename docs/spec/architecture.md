# Architecture (decided 2026-12-19 by the manager)

## One vendor: Cloudflare (Free plan)
Why: Durable Objects give one server object per room with WebSocket Hibernation; free plan has no connection cap. Firebase RTDB free caps at 100 simultaneous connections (one class of 42 + another class = over); Supabase free caps at 200. Firebase/Vercel accounts exist but are not used. R2 is avoided because enabling it needs a payment method on the account.

Verified 2026-12-19 on developers.cloudflare.com/durable-objects/platform/pricing (Free plan):
- DO: 100,000 requests/day, 13,000 GB-s duration/day, SQLite 5M rows read/day, 100k rows written/day, 5 GB stored. Only SQLite-backed DOs. Limits reset 00:00 UTC (= 07:00 Vietnam). Over limit → errors.
- WebSocket: connect = 1 request; incoming messages billed 20:1; outgoing messages and protocol pings free. Idle hibernatable object is not billed for duration; pending I/O (timers, fetches) keeps it billed. 128 MB per object for billing.
- Workers Free: 100,000 requests/day, 10 ms CPU per invocation. Static asset requests are free and don't count when the Worker isn't invoked.
- Verified 2026-12-19 (P01) on developers.cloudflare.com/durable-objects/platform/limits: SQLite-backed DO key+value combined ≤ 8 MB; SQL string/BLOB/row ≤ 8 MB; 100 columns/table; SQL statement ≤ 100 KB; 1 GB storage per object on Free (10 GB Paid). D1 not used. Keep images ≤ 1 MB (one per row) anyway: smaller rows = cheaper reads and fast media packs.
- `setAlarm()` and every `put()` cost 1 row written (checked 2026-12-23). Active, non-hibernating time is billed at 128 MB: 13,000 GB-s ≈ 29 hours of awake rooms a day.

## Load targets (milestone 3)
| Target | Number |
|---|---|
| Players per room | 200 |
| Rooms at once | 50 rooms × 42 players with no error, p95 answer → ack ≤ 300 ms measured locally |
| Rows written per 42 × 20 classic game | ≤ 250 → ~400 games/day |
| Join burst | 200 joins in 10 s: each phone receives ≤ 10 frames, host view pushes ≤ 5/s |
| Frame size to a phone | ≤ 1 KB outside `welcome` |
| Lost connection | an answer that was acked survives hibernation, socket loss and a server restart; the phone resends an unacked one |
How: protocol.md "Saving" and "Sending". Checked by `worker/test/load.test.ts` (rows, lost connections, 200 joins) and `node tools/load.mjs` (rooms × phones against a running server; a remote target needs `--remote` and at most 3 rooms).
Whole class against a local server: `node tools/class.mjs` (42 bots in every mode, scores worked out apart from core, secrecy, every `switch`; 45 s) · `node --experimental-transform-types tools/messy.mjs` (slow 4G, silent drops, host asleep; 3 min) · `tools/browsers.mjs` (stock Firefox and WebKitGTK over WebDriver, no Playwright browser download needed) · `e2e/cpu.spec.ts` (phone, CPU 4× and 6× slower) · `node --experimental-transform-types tools/slow.mjs` (projector: a lesson at 6×, 100 s; `--only tug,race` for a part, `--trace` says where the time goes) · `e2e/network.spec.ts` (dead lines) · `node tools/lines.mjs` (phones behind the projector on five bad lines, 70 s) · `e2e/tug.spec.ts` (two phones on slow 4G). Two clones on one machine: `VITE_PORT` (tools/3d) and `BASE_URL` (class, slow, e2e) point them at other ports.

## Request budget per game (42 phones, 20 questions)
Worker: ~3 per phone (ws upgrade, media pack, join) + host ≈ 130. DO: 42 connects + ~1,100 incoming msgs/20 ≈ 100. → several hundred games/day fit. The real risks are chatty clients and image requests, so:
- While the room waits for the host (reveal, explain, board) a phone pings after 6 s without a frame. Calculated, not measured: at 20 s of such waiting per question that is at most ~2,500 messages ≈ 130 billed requests more (DO ≈ 230 a game), fewer if auto-answered pings are free.
- Cuts of songs are not in the pack: one request each (`GET /m/<quizId>/<hash>/audio/<file>`, immutable), this question's and the next one's, projector only.
- Images reach the projector as ONE media pack per game (`GET /m/<quizId>/<hash>`). Phones get single pictures (`…/<file>`, immutable) only for pinpoint and in tug, where the next question's are fetched ahead. Phones may hide images (host setting).
- Clients rate-limit themselves; the DO drops >10 msgs/s per socket.
- The hall (42 phones tapping wildly for 10 minutes; `node tools/class.mjs hall`, `worker/test/hall.test.ts`): at most 507 messages a phone, 1,171 billed requests with keepalive and connects (limit 1,300), 0 rows for walking and emotes.
- A duel (`worker/test/load.test.ts`): 39 rows for one of 8 questions, about 5 a question; 8 fighters to the champion with 1-minute clocks ≈ 300 rows. Requests of 42 phones for that: about 220 billed (alarms 150, connects 45, answers and votes 20 to 1), 100 more when the class answers too (2 a question, no row of its own). 200 people in the room: the slowest event, all frames included, 2 ms (`cup.test.ts`, limit 50).
- Tug, 42 phones for 3 minutes, one answer every 3 s (measured: `node tools/class.mjs tug 180`; without the number 45 s): 2,525 answers, 189 billed requests with connects and clock sync (limit 200), 7 flushes of the projector, 3.7 rope frames a second for it and at most 1 for a phone, at most one saved row per 2 s. Phones send no keepalive while rope frames arrive.
- Tea, 42 phones, one whole match of 2:02 (measured: `node tools/class.mjs tea 122`; without the number 45 s): 665 messages of the phones, 22 flushes of the projector, 90 billed requests with connects and clock sync (limit 120), at most one saved row per 2 s. People stay connected, so 7 matches of a tournament of 8 teams are about 45 + 7 × 45 = 360 requests (calculated) and under 500 rows.
- A selection from the question library (30 questions with 30 pictures; library.md): 1 Worker request, 1 DO request plus 1 per quiz the pictures come from (another per 8 MB), 62 rows written (2 per picture with its index, the quiz, its alarm). It deletes itself after 7 days: 1 alarm request. Browsing the library: 0 requests.
- Keepalive uses `setWebSocketAutoResponse` ("p"→"q"): answered without waking the object. Clock sync messages only at join and once before each question.
- `worker/src/usage.ts`: count rooms created per UTC day in a singleton DO; above 70% of the daily budget (400 rooms) show a soft warning in the host, at 100% refuse new rooms so that running ones keep their rows; limits per address and hour in the same object (the Workers rate limit binding only knows 10 s and 60 s windows); on that and on DO limit errors show a friendly "hệ thống quá tải, thử lại sau 7 giờ sáng" screen (text from vi.json).

## Routing (one Worker, `wrangler.jsonc`)
- Static assets from `apps/web/dist`, `not_found_handling: single-page-application`, `run_worker_first: ["/api/*", "/ws/*", "/m/*"]`.
- `/` player join page (lightest); from 900 px without a code in the address it loads the home of `/host`. `/#123456` = join code from QR (strip anything that isn't a digit; Zalo appends `?zarsrc=` even after `#`). `/host` home and projector, `/host?edit=<quizId>` editor, `/q/<quizId>` share link (preview + "play" + "copy to edit").
- `POST /api/rooms` → creates room code, returns `{code, hostKey}`. `GET /api/rooms/<code>` → 200 | 404 | 503. `GET /ws/<code>?role=host|play` → RoomDO. `POST/GET/PUT /api/quiz[/<id>]` → QuizDO (editKey in header for writes). `POST /api/pick`, `PUT /api/quiz/<id>/keep`: selections (library.md). `/host?library` question library. `GET /m/<quizId>/<hash>` media pack, `Cache-Control: public, max-age=31536000, immutable`.

## Durable Objects
- `RoomDO` (name = `room:<code>`), `locationHint: "apac"`. Shell around core reducers; see protocol.md. Expires itself 2 h after last activity (alarm → `deleteAll`).
- `QuizDO` (name = `quiz:<id>`, id = 8-char nanoid). Stores quiz JSON + images (SQLite rows, WebP ≤ 1 MB each, compressed in the browser before upload) + cuts of songs (MP3 ≤ 600 KB, same table, 24 MB per quiz) + editKey hash. Builds the media pack once per content hash and keeps it in memory (≤ 32 MB) behind the edge cache.
- `UsageDO` singleton.
- Accounts: none in milestone 1. "My quizzes" = list of {id, editKey} in the host browser's localStorage + export/import. Milestone 2: optional Google sign-in (Google Identity Services ID token verified in the Worker with WebCrypto against Google JWKS; free) syncing that list to a `LibraryDO` per Google account.

## Frontend
- React 19 + Vite, TypeScript strict, CSS Modules + CSS custom-property tokens (docs/DESIGN.md). Router: tiny hand-rolled or wouter.
- Host: GSAP (free incl. plugins) for timelines; View Transitions where they fit; plain three.js (no R3F) in a lazy chunk under `src/three/`, loaded only by screens that show the 3D world, with a 2D fallback when WebGL2 is missing.
- Phone: CSS transitions/WAAPI only. Optimistic tap feedback < 50 ms (lock the pad locally before the server ack).
- Wardrobe in 3D on the phone: loaded 1.2 s after the lobby is there and idle, only with WebGL2 on a real graphics card, motion on, no data saver and no earlier failure; ≤ 900 KB in all, 30 fps, disposed when the game starts. The sprite picture stays otherwise.
- Stations of the tea shop in 3D, only on the phones of the drawn teams: fetched while the teams name their shops, about 215 KB of code (gzip) and 810 KB of models and pictures, 430 KB more for Giao (guests). Resolution adapts; without WebGL 2 nothing of it is fetched and the flat rooms play (art-kit.md "Tea").
- Math: KaTeX + mhchem, `trust: false`, loaded lazily only when a quiz contains `$`/`\ce{`; prefetch during lobby.
- Budgets (gzip, checked in verify): phone initial JS ≤ 90 KB, phone CSS ≤ 25 KB, host initial JS ≤ 250 KB, 3D chunk ≤ 260 KB, 3D assets ≤ 10 MB in total (one map ≤ 3 MB, one cutscene ≤ 250 KB), loaded progressively during the lobby, immutable cache.
- 3D frame budget on an office laptop with integrated graphics: 45 avatars on the map, ≤ 350k triangles, ≤ 200 draw calls. The runtime measures frame time and lowers pixel ratio and shadow size first; at the last two levels a crowd is posed on every 2nd or 3rd frame. People and geometry never drop. Hall with 45 dancers: 213k triangles, 93 draw calls, one skeleton update per person and frame, 5 ms of script per frame at a quarter of the speed (`tools/3d/hall-load.mjs`). The loop stops when nothing moves or the tab is hidden. `?perf` shows fps, calls, triangles.
- **Nothing heavy starts together with something that moves** (projector at 6× slower: no task over 200 ms while something moves, none over 1 s after the lobby). `live/scenes.ts start`: bodies and skeletons in pieces (`three/pace.ts`, `AvatarFactory.prepare`; built bodies are kept by code for the next scene), then it waits for the transition between screens (`quiet`), then set, people, shaders and uploads in separate tasks with the canvas unseen (`three/upload.ts`), and it is shown when the graphics card has caught up. The scene before is taken apart after the transition. A slow part of a scene's `set` goes into `ahead`. Flat figures (`ui/look.ts`) are painted one after the other in pieces.
- **What is timed starts when its scene is there** (`LiveSeen`, `onReady`): rare moments, the film, the last pull, the prints, `told`. The waits have an upper limit (5–12 s), after which the flat picture or the result comes.
- Weak machine (`weak()` in `host/motion.ts`; setting "Máy yếu": Tự động, Bật, Tắt): ≤ 4 cores, ≤ 4 GB, or 5 s in a row below 25 fps in any 3D scene, kept as `harre.slow` until the setting is touched. Then: no blur over the screen, 3D starts at quality level 4, no confetti or camera drift, small figures posed on every 2nd frame.
- A browser that draws WebGL on the processor gets the flat screens everywhere, the picker included (`hasGl`; `?gl` forces 3D in tests).
- Phone avatars: pre-rendered layered WebP sprites from the same GLB (`apps/web/public/avatar/`), loaded per category on demand. Fonts: self-hosted woff2 with Vietnamese subset, `font-display: swap`.
- Music on the projector (docs/spec/sound.md): `host/music/` is a lazy chunk that comes with a room; the first load carries only `stage.tsx` and `carried.ts`. The host's own songs stay in IndexedDB of that browser.
- Settings stored per browser: projector text scale (auto-fit text with a max scale), motion level high/medium/low/off (prefers-reduced-motion → low), theme light/dark, phone sound (default muted, remembered).
- Zalo/in-app: no fullscreen dependence, no Service Worker dependence, survive storage wipes (token also in URL hash), keep memory low (decode only the current question's image; revoke object URLs).

## Repo layout
```
packages/core/src/{quiz/, protocol.ts, modes/<id>/, modes/index.ts, scoring.ts, text-normalize.ts}
worker/src/{index.ts, room/, quiz/, usage.ts}
apps/web/{index.html (player), host.html, src/{play/, host/, editor/, ui/, net/, text/vi.json}}
tests: core *.test.ts next to code; worker integration tests with @cloudflare/vitest-pool-workers; e2e in apps/web/e2e (Playwright)
```
