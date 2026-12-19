# Research notes (read once, don't re-research)

## 2026-12-19 · Gemini DR "creative toolkit" + Grok X sweep
Source quality: Gemini cites many SEO/aggregator blogs; star counts and some version numbers look inflated → treat numbers as [UNVERIFIED] until checked on the official repo/npm. Grok: thin, mostly confirms the community combo.

Adopt
- Split by screen: projector = rich (GSAP, View Transitions, lazy-loaded Three/R3F chunks); phone = plain HTML/CSS (`linear()` springs), no WASM, no 3D.
- Repo skills (vet SKILL.md + licence before committing): `greensock/gsap-skills` (official, MIT; fixes LLM GSAP bugs: useGSAP cleanup, autoAlpha), `emilkowalski/skills` (MIT; motion timing rules). `cloudai-x/threejs-skills` only in the 3D phase.
- Mascot: SVG layers + GSAP state machine first (git-diffable, AI-editable, no WASM). Phone gets static inline SVG.
- docs/MOTION.md (~25 lines, written by manager): enter ease (0.23,1,0.32,1), never ease-in on entrance, never scale(0) (start 0.9–0.95 + fade), press scale 0.97, UI ≤300 ms, exits 40–60% shorter, stagger 30–80 ms max 6 items, ≤3 things moving at once; Fluent ladder 100/150/200/300/400/500 ms; spatial spring with overshoot only for hero moments; hitstop 50–100 ms on big reveals (≥250 ms cooldown); screen shake = trauma² with smooth noise; phone tap feedback local and <50 ms (optimistic lock before server ACK); reduced-motion honoured.
- Game patterns: Jackbox phone = 3 primitives (buttons, text, draw); Quiz.com-style "low performance" host toggle (old school laptops); Kahoot hidden leaderboard before finale / only top-5 named; late-game twist (Mario Party bonus stars, Blooket chests) = user's card idea; Gimkit "shared stake on projector" (rising lava) for team modes.
- Verification: Playwright CLI scripts + contact sheets (cheaper than MCP per Microsoft), verify phase as evaluator (Anthropic harness pattern).

Skip (reason)
- Impeccable, Taste Skill, ui-ux-pro-max: overlap and collide with our own art-direction rules; Impeccable reportedly installs persistent edit hooks and fetches a binary; Taste targets landing pages.
- Rive (WASM 0.4–1 MB, GUI editor workflow), Lottie (big JSON, playback only), Spline (heavy, closed), Theatre.js (stale since 2024).
- Context7 MCP by default (context cost); pin library versions + official skills instead. Revisit if API drift bites.
- PixiJS: only if a mode needs heavy 2D particles/arcade; decide per mode.

Pending: ChatGPT DR backend limits (DO vs Supabase vs Firebase), Gemini acc 2 interview JSON.

## 2026-12-19 · ChatGPT DR backend (raw: docs/spec/raw/backend-research-2026-12-19.md) + manager checks
- Report errs: says DOs have no region hint (wrong: `locationHint: "apac"` exists); mixes "Spark" with Supabase; Liveblocks/Pusher numbers unreliable.
- Kept: Firebase RTDB Spark 100 simultaneous connections; Firestore 50k reads/20k writes per day; Supabase free 200 connections / 2M msgs; Supabase Pro $25.
- Verified on Cloudflare docs: see docs/spec/architecture.md (DO free limits, 20:1 WS billing, hibernation not billed).
- Decision: Cloudflare only (Workers + DO + static assets). No R2 (needs payment method), no D1 for now (QuizDO SQLite holds quizzes + images).
