# Architecture (decided 2026-12-19 by the manager)

## One vendor: Cloudflare (Free plan)
Why: Durable Objects give one server object per room with WebSocket Hibernation; free plan has no connection cap. Firebase RTDB free caps at 100 simultaneous connections (one class of 42 + another class = over); Supabase free caps at 200. Firebase/Vercel accounts exist but are not used. R2 is avoided because enabling it needs a payment method on the account.

Verified 2026-12-19 on developers.cloudflare.com/durable-objects/platform/pricing (Free plan):
- DO: 100,000 requests/day, 13,000 GB-s duration/day, SQLite 5M rows read/day, 100k rows written/day, 5 GB stored. Only SQLite-backed DOs. Limits reset 00:00 UTC (= 07:00 Vietnam). Over limit → errors.
- WebSocket: connect = 1 request; incoming messages billed 20:1; outgoing messages and protocol pings free. Idle hibernatable object is not billed for duration; pending I/O (timers, fetches) keeps it billed. 128 MB per object for billing.
- Workers Free: 100,000 requests/day, 10 ms CPU per invocation. Static asset requests are free and don't count when the Worker isn't invoked.
- Verified 2026-12-19 (P01) on developers.cloudflare.com/durable-objects/platform/limits: SQLite-backed DO key+value combined ≤ 8 MB; SQL string/BLOB/row ≤ 8 MB; 100 columns/table; SQL statement ≤ 100 KB; 1 GB storage per object on Free (10 GB Paid). D1 not used. Keep images ≤ 1 MB (one per row) anyway: smaller rows = cheaper reads and fast media packs.
- Storage writes: a room persists its state on every answer (1 row written each) → ~1,000 rows written per 42-player, 20-question game → ~100 games/day on the 100k rows/day Free limit. This, not requests, is the first ceiling; batch answers if it bites.

## Request budget per game (42 phones, 20 questions)
Worker: ~3 per phone (ws upgrade, media pack, join) + host ≈ 130. DO: 42 connects + ~1,100 incoming msgs/20 ≈ 100. → several hundred games/day fit. The real risks are chatty clients and image requests, so:
- Images reach phones as ONE media pack per game (`GET /m/<quizId>/<hash>`), never one request per image. Phones may hide images (host setting).
- Clients rate-limit themselves; the DO drops >10 msgs/s per socket.
- Keepalive uses `setWebSocketAutoResponse` ("p"→"q"): answered without waking the object. Clock sync messages only at join and once before each question.
- `worker/src/usage.ts`: count rooms created per UTC day in a singleton DO; above 70% of the estimated budget show a soft warning in the host; on DO limit errors show a friendly "hệ thống quá tải, thử lại sau 7 giờ sáng" screen (text from vi.json).

## Routing (one Worker, `wrangler.jsonc`)
- Static assets from `apps/web/dist`, `not_found_handling: single-page-application`, `run_worker_first: ["/api/*", "/ws/*", "/m/*"]`.
- `/` player join page (lightest). `/#123456` = join code from QR (strip anything that isn't a digit; Zalo appends `?zarsrc=` even after `#`). `/host` projector app, `/host/edit/<quizId>` editor, `/q/<quizId>` share link (preview + "play" + "copy to edit").
- `POST /api/rooms` → creates room code, returns `{code, hostKey}`. `GET /ws/<code>?role=host|play` → RoomDO. `POST/GET/PUT /api/quiz[/<id>]` → QuizDO (editKey in header for writes). `GET /m/<quizId>/<hash>` media pack, `Cache-Control: public, max-age=31536000, immutable`.

## Durable Objects
- `RoomDO` (name = `room:<code>`), `locationHint: "apac"`. Shell around core reducers; see protocol.md. Expires itself 2 h after last activity (alarm → `deleteAll`).
- `QuizDO` (name = `quiz:<id>`, id = 8-char nanoid). Stores quiz JSON + images (SQLite rows, WebP ≤ 1 MB each, compressed in the browser before upload) + editKey hash. Builds the media pack lazily and caches it in storage keyed by content hash.
- `UsageDO` singleton.
- Accounts: none in milestone 1. "My quizzes" = list of {id, editKey} in the host browser's localStorage + export/import. Milestone 2: optional Google sign-in (Google Identity Services ID token verified in the Worker with WebCrypto against Google JWKS; free) syncing that list to a `LibraryDO` per Google account.

## Frontend
- React 19 + Vite, TypeScript strict, CSS Modules + CSS custom-property tokens (docs/DESIGN.md). Router: tiny hand-rolled or wouter.
- Host: GSAP (free incl. plugins) for timelines; View Transitions where they fit; three/R3F only lazily for later 3D avatars.
- Phone: CSS transitions/WAAPI only. Optimistic tap feedback < 50 ms (lock the pad locally before the server ack).
- Math: KaTeX + mhchem, `trust: false`, loaded lazily only when a quiz contains `$`/`\ce{`; prefetch during lobby.
- Budgets (gzip, checked in verify): phone initial JS ≤ 90 KB, phone CSS ≤ 25 KB, host initial JS ≤ 250 KB. Fonts: self-hosted woff2 with Vietnamese subset, `font-display: swap`.
- Settings stored per browser: projector text scale (auto-fit text with a max scale), motion level high/medium/low/off (prefers-reduced-motion → low), theme light/dark, phone sound (default muted, remembered).
- Zalo/in-app: no fullscreen dependence, no Service Worker dependence, survive storage wipes (token also in URL hash), keep memory low (decode only the current question's image; revoke object URLs).

## Repo layout
```
packages/core/src/{quiz/, protocol.ts, modes/<id>/, modes/index.ts, scoring.ts, text-normalize.ts}
worker/src/{index.ts, room/, quiz/, usage.ts}
apps/web/{index.html (player), host.html, src/{play/, host/, editor/, ui/, net/, text/vi.json}}
tests: core *.test.ts next to code; worker integration tests with @cloudflare/vitest-pool-workers; e2e in apps/web/e2e (Playwright)
```
