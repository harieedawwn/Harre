# Realtime Engine Comparison

| Feature            | **Cloudflare Workers + DO** (Free)            | **Supabase Realtime** (Spark free)         | **Firebase Realtime DB + Firestore** (Spark free)                                                                                                                                              | **Other free (Ably / Pusher / Liveblocks)**   |
|--------------------|----------------------------------------------|-------------------------------------------|------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|-----------------------------------------------|
| **Concurrent connections**  | Unlimited websockets per DO (no fixed cap) – limited by 100 DO classes.  WebSocket handshake counts as one request.  | 200 peak clients.          | RTDB: 100 simultaneous. Firestore: no fixed limit, listeners count toward update quotas.                                                                                                | Ably: 500 MAUs (unique clients/month). Pusher free ~100 conns. Liveblocks free: unlimited sessions (self-managed).  |
| **Messages / Events**      | DO Free: 100k *requests*/day (each WS handshake counts; incoming WS msgs billed 20:1). Workers: 100k HTTP requests/day (WS messages not billed per note).  | 2 million messages/month (256 KB max each).               | RTDB: no explicit message quota (1GB download/month). Firestore: 50k real-time updates/day, 20k writes/day, 50k reads/day.         | Ably free includes basic channel events (no published limit). Pusher free: ~200k messages/day. Liveblocks free: limited operations (quota unclear). |
| **Compute/CPU**           | Workers: 10 ms CPU per invocation (Free). DO: 30 s per event (resets per message). | n/a (uses Postgres triggers).              | n/a (fully managed).                                                                                                                                                                           | n/a                                             |
| **Storage (free tier)**   | DO storage: 5 GB total. Workers KV: 1 GB. R2 Object Storage: 10 GB. (D1 SQL: 5 GB, see below.)            | DB: 500 MB. Storage: 1 GB file storage.     | Realtime DB: 1 GB. Firestore: 1 GiB. (For images, Firebase Storage: 5 GB.)                                        | Depends on vendor. Ably/Pusher: no built-in DB; use external DB. Liveblocks offers cloud sync (free small usage). |

- **Over-limit behavior**: Cloudflare (Free) returns errors when daily limits are exceeded. Supabase Spark simply disallows >200 connections. Firebase Spark stops new clients past 100 (RTDB) or returns errors when read/write quotas are exhausted. Ably and Pusher on free plans block or throttle excess usage (no overage billing). 

- **Free→Paid transitions**: 
  - *Cloudflare*: Upgrading to Workers Paid ($5/mo) removes DO quotas and raises HTTP requests from 100k/day to 1M/mo. D1 usage above free is billed ($0.001/million read, $1/million write).  
  - *Supabase*: Pro plan ($25/mo) increases to 500 connections and 5M messages. Additional connections $10 per 1000, messages $2.50 per extra million.  
  - *Firebase*: No flat plan beyond Spark – usage billing (Blaze) applies: e.g. Cloud Firestore $0.03 per 100k reads, $0.09/100k writes, Realtime DB $5/GB stored + $1/GB egress.  
  - *Ably*: Pro starts at $29/mo for 1K MAUs. Additional MAUs $29 per 1K for monthly active users.  
  - *Pusher*: Starter tier (∼$49/mo) lifts limits to ~500 connections and higher message cap.  

- **Cost for target scenarios**: 
  - *(a) 5 rooms (250 phones, 20 min/day)*:  
    - Cloudflare: usage ≈ few thousand messages, well under free quotas → $0.  
    - Supabase: 250 > 200 limits → requires Pro ($25/mo) for connections (250<500); message use (≪2M) fits free.  
    - Firebase: RTDB (250 > 100) forces Blaze. Firestore fits free tiers (tens of thousands operations < limits).  
    - Ably: 250 MAUs < 500, free covers scenario.  
    - Pusher: 250 connections > free (~100) → Starter plan (~$49).  
  - *(b) 50 rooms at once (2500 phones, one day)*:  
    - Cloudflare: ~2500 connections, incoming ≈250k messages. DO requests ~12.5k (with 20:1). Under 100k free requests, so still free ($0 plan suffices).  
    - Supabase: 2500>200 and >500, needs Pro + extra 2000 conns ($25 + $20 = ~$45/mo) to hit 2500 connections (5M msgs covers usage).  
    - Firebase: RTDB forced to Blaze (bill for storage/egress). Firestore 2500 listeners * 20 updates = 50k units, at free limit; Blaze for any overflow.  
    - Ably: 2500 MAUs >500, needs Pro (1000) + likely Business plan ($349) or enterprise for 2500.  
    - Pusher: 2500 conns far exceeds free; Enterprise-tier pricing (likely $299+/mo).  

|              | **Cloudflare (Free)** | **Supabase (Spark)** | **Firebase Spark**  |
|--------------|------------------------|----------------------|-------------------|
| **Latency / APAC** | Edge PoPs worldwide (HCMC, Singapore, HK etc). A DO auto-spawns in nearest edge to participants. No manual region hint (but CF network covers Vietnam). | Depends on project region (choose closest region, e.g. AWS Singapore or Tokyo). Supabase endpoints are global via Cloudflare, but DB in chosen region. | Firestore: multi-region, e.g. asia-southeast1 (Singapore) latency ~30–50 ms. Realtime DB: region selectable (e.g. asia-south-east) with similar latency. |
| **Known issues (“gotchas”)** | In-app webviews (Zalo, Facebook) may aggressively throttle or drop WebSocket/HTTP connections (especially on mobile). Mobile browsers may suspend or kill background tabs (pausing JS timers and WS). Use heartbeat pings and reconnect logic. Workers: Free CPU limit is only 10 ms per invocation – heavy logic should use Durable Objects. Must use WebSocket Hibernation to avoid constant billing. | Supabase Realtime is more reliable in normal browsers, but in-app webviews still apply. No built-in offline support, so similar reconnection logic needed. Latency compensation: measure client-server lag or use “server time” stamping. | Firebase: In-app webviews and backgrounding affect JS execution similarly. Firestore listeners may stop in background on iOS. Rate limits (per-second) apply beyond daily quotas. Use server-side authoritative timing to offset latency.  |

**Timing fairness (server-authoritative)**: A common pattern is to have the server dictate the answer window. For example, when a question is sent, the server notes its own clock and a cutoff time (e.g. “answers allowed until 15s from now”). Clients send their answers with local timestamps; the server compares them to its cutoff. Some systems also have the clients synchronize a clock offset on join (ping RTT) so the server can correct each answer time. In either case, the server applies the final ranking using server-time (to prevent faster networks from cheating). 

**Keeping correct answers off clients**: Typically, the client only receives the question and answer options, not the label of the correct choice. When time is up, the server (or host screen) broadcasts the correct answer or reveals it in a new update. Even if the client can see option IDs, it doesn’t know which one is correct until signaled. (In practice, apps just don’t include the correct answer field in the client payload.) This ensures players can’t cheat by inspecting the client code.  

# Data Storage (free tiers)

| Storage system       | Free Tier Limit                 |
|----------------------|---------------------------------|
| **Cloudflare D1** (SQLite)    | 5 GB total storage; 5M rows read/day, 100k rows written/day. (Upgrading removes these caps.)          |
| **Cloudflare R2** (Object)    | 10 GB storage (free). (No ingress/egress charges.)                              |
| **Cloudflare KV**  | 1 GB total key-value storage (free).                                   |
| **Supabase Postgres**    | 500 MB DB storage per project (free).                                   |
| **Supabase Storage**     | 1 GB file storage (binary objects) per project.                          |
| **Firebase Realtime DB** | 1 GB storage (Spark free).                                             |
| **Cloud Firestore**      | 1 GiB storage (Spark free).                                             |
| **Firebase Storage**     | 5 GB storage, 1 GB download/month (Spark free). |

Each limit above is official (Cloudflare docs for D1/R2/KV; Supabase docs for DB/Storage; Firebase docs for Firestore, RTDB). Anything un-cited is [UNVERIFIED].

**CÒN TIẾP**