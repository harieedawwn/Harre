Status: CLAIMED 2026-12-19T17:29:11Z
Needs: P01
Touches: apps/web/** (except src/text/vi.json values), wrangler.jsonc (assets), package.json, .github/**
Model: Sonnet 5.5 · medium — clear spec, checkable by e2e; deliberately plain UI (real design comes in P04)
Chain: no
Deploy: yes (first deploy) · Screenshots: ≤ 4, one contact sheet
Read: docs/spec/architecture.md#Frontend, docs/spec/protocol.md
## Do
1. Vite + React 19 + TS, two entries: `index.html` (player at `/`) and `host.html` (`/host`). Shared `src/net/socket.ts` (reconnect with backoff, keepalive "p"/"q", clock sync, token in localStorage + sessionStorage + URL hash, visibilitychange rejoin), `src/text/t.ts` (typed key lookup into vi.json with {placeholders}).
2. Player: code entry (or code from `/#123456`, digits only), name, lobby, question (choice pads, multi with confirm, text input, info), locked, look-up, personal result, podium/award line. Optimistic lock < 50 ms. "Open in browser" hint when UA is Zalo/FBAN/FBAV.
3. Host: create room with the built-in sample quiz, lobby with big QR (small QR lib) + code + join URL, then every classic phase with plain, readable layout, settings panel stub (text scale, motion level, theme, sound) persisted in localStorage, lock room, kick.
4. Math: KaTeX + mhchem lazy chunk, loaded only when the quiz contains `$`; prefetched in lobby.
5. App icon: vectorise assets/brand/source/face-front.png to `apps/web/public/icon.svg` (vtracer or potrace per colour layer, ≤ 12 KB, clean paths), plus favicon.ico, apple-touch-icon 180, maskable 512 PNG, web manifest.
6. `npm run size` script enforcing the gzip budgets in architecture.md.
7. Playwright e2e (`apps/web/e2e`, use tools/qa-fixture.ts; Chromium from `$CHROME_PATH`, plus WebKit iPhone emulation if installable): host + 3 phones (one 360×640 with 4× CPU throttle, one WebKit) play the sample to the podium; one phone reloads mid-game and resumes. No console errors.
8. Deploy: build output wired for Cloudflare Workers Builds (build `npm ci && npm run build`, deploy `npx wrangler deploy`). In the report, give the user the exact dashboard steps to connect the repo (they have a Cloudflare account) and set the worker name `harre`.
## Done when
- [ ] e2e green; size budgets pass
- [ ] contact sheet: host lobby, host question, phone pads, phone locked (one sheet)
- [ ] report contains the Cloudflare connect steps and, once the user connects, the live URL
## Log
