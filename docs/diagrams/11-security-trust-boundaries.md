# Security Architecture & Trust Boundaries

Visualizes untrusted inputs, trust zones, authentication/rate-limit controls, server-only isolation, and data minimization guarantees.

```mermaid
flowchart LR
  subgraph Untrusted["Untrusted Zone (Player Browser)"]
    ClientJS["Client JS / React UI\n(localStorage cravado:v2,\nClerk unsafeMetadata)"]
    Attacker["Potentially Tampered HTTP Requests\n(forged scores, spam hits/misses,\nold dates, bad payloads)"]
  end

  subgraph Edge["Edge & Middleware Boundary (Vercel)"]
    HTTPS["TLS / HTTPS Termination"]
    Proxy["proxy.ts\n(Clerk session verification via clerkMiddleware)"]
  end

  subgraph Trusted["Trusted Server Zone (Next.js Route Handlers & RSC)"]
    AuthGate["Clerk auth()\n(Verified userId — 401 if missing)"]
    RateGate["Upstash Ratelimit\n- rk:rl: 30/1m per userId\n- pl:rl: 10/1m per SHA-256 IP\n- raro:rl & raro:rl:hit: 40/1m per SHA-256 IP"]
    InputVal["Strict Parsers & Guards\n- lib/rules/* parse()\n- 1h midnight grace window (410)\n- Raro id verified in daySet()\n- Raro miss rejected if known\n- PLAYER_ID regex"]
    ReScore["Deterministic Server Scoring\n(scoreDaily() — ignores client score)"]
    ServerOnly["'server-only' Isolation Barrier\n- KV_REST_API_TOKEN\n- CLERK_SECRET_KEY\n- Lua RECORD script\n- 385KB snapshot.json"]
  end

  subgraph DataZone["External Data & Auth Zone"]
    Redis["Upstash Redis\n(Atomic Lua ZADD NX,\nno raw IPs, no raw answers)"]
    ClerkSrv["Clerk API\n(Only opted-in rk:optin IDs queried)"]
    Wikidata["Wikidata SPARQL\n(Server-side only, 45s timeout,\n>=15 & >=50% outage guard)"]
  end

  ClientJS --> HTTPS
  Attacker --> HTTPS
  HTTPS --> Proxy --> AuthGate & RateGate
  AuthGate --> RateGate --> InputVal --> ReScore --> ServerOnly
  ServerOnly --> Redis & ClerkSrv & Wikidata
```

## Security & Privacy Controls Checklist

| Threat / Risk | Mitigation Implemented | Enforcement Location |
| --- | --- | --- |
| Score spoofing on `/ranking` | Client scores are never accepted; server rebuilds targets & runs `scoreDaily()` on raw answers | `app/api/ranking/submit/route.ts`, `lib/rules/` |
| Replay / double-counting daily runs | Atomic Redis Lua `ZADD NX` aborts on duplicate `(userId, game, diff, day)` | `lib/ranking.ts` (`RECORD`) |
| Backdated daily submissions | Rejects any `day` outside today or 1-hour post-midnight Brasília grace (`410 too-late`) | `app/api/ranking/submit/route.ts` |
| Flooding anonymous endpoints | Sliding-window rate limiting keyed on truncated SHA-256 of `x-forwarded-for` (no raw IP stored) | `lib/sender.ts`, `app/api/players`, `app/api/raro/{hit,miss}` |
| Poisoning Raro rarity or miss lists | `/api/raro/hit` verifies `id` exists in today's `daySet`; `/api/raro/miss` rejects recognized answers and caps sorted set at top `1000` | `app/api/raro/hit/route.ts`, `app/api/raro/miss/route.ts` |
| Wikidata outage corrupting live sets | `refresh()` rejects responses with `< 15` entries or `< 50%` of previous size; existing Redis version or `snapshot.json` stays active | `lib/raro/source.ts` |
| Leaking Redis/Clerk secrets or snapshot into browser | `"server-only"` imports on `lib/ranking.ts` & `lib/raro/source.ts`; `.env.local` gitignored and never printed | `lib/ranking.ts`, `lib/raro/source.ts`, `.gitignore` |
| Exposing PII on public leaderboards | Signed-in players appear as `"Jogador NNNN"` (no photo) unless explicitly in `rk:optin` | `lib/ranking.ts`, `app/ranking/page.tsx` |

Related: [ADR-0005](../decisions/0005-server-verified-ranking-with-upstash-redis-lua.md) · [ADR-0006](../decisions/0006-anonymous-by-default-ranking-with-opt-in-identity.md) · [ADR-0011](../decisions/0011-privacy-preserving-analytics-and-adsense-placement.md)
