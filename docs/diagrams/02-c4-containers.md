# C4 Level 2 — Container Diagram

Breaks Cravado down into its deployable runtime containers across the **Browser**, **Vercel Edge/Serverless Runtime**, and **External Data Stores**.

```mermaid
flowchart LR
  subgraph Browser["Browser Container (Phone 320px+ / Desktop)"]
    UI["React 19 UI & GameShell\n(10 interactive games, 18 CSS themes,\nViewTransition navigation)"]
    Audio["Procedural Audio & Haptics\n(Web Audio API + navigator.vibrate)"]
    BrowserStore["Browser Storage\n(localStorage cravado:v2, theme, sound, anon;\nsessionStorage intro)"]
    Syncers["Headless Syncers\n(ClerkCloudSync + RankingSync)"]
  end

  subgraph VercelEdge["Vercel Edge & CDN Container"]
    CDN["Edge Cache\n(/static, prerendered HTML,\n/api/raro/set s-maxage=86400,\n/api/players s-maxage=60)"]
    Proxy["Request Proxy (proxy.ts)\nConditional clerkMiddleware"]
  end

  subgraph VercelServer["Next.js 16 Serverless Container (App Router)"]
    StaticPages["Prerendered App Pages\n(/, /tom../raro, /perfil, /sobre, /privacidade)"]
    RankingSSR["Dynamic Server Component\n(/ranking with Suspense + connection()\n+ 'use cache' lookupPlayers)"]
    APIRoutes["API Route Handlers\n(/api/ranking/*, /api/raro/*,\n/api/players, /ads.txt)"]
    SharedRules["Isomorphic Rules & PRNG\n(lib/rules/*, lib/daily.ts, lib/raro/schedule.ts)"]
    ServerData["Server-Only Data Layer\n(lib/ranking.ts, lib/raro/source.ts,\nlib/raro/snapshot.json 385KB)"]
    AfterWorker["Post-Response Tasks\n(Next.js after() — 45s budget)"]
  end

  subgraph External["External Services"]
    Redis["Upstash Redis\n(HTTP REST API)"]
    Clerk["Clerk\n(Auth + unsafeMetadata)"]
    Wikidata["Wikidata SPARQL\n(query.wikidata.org)"]
  end

  UI <--> BrowserStore
  UI --> Audio
  BrowserStore --> Syncers
  UI -.->|"Shared pure code"| SharedRules

  UI -->|"HTTPS"| CDN
  Syncers -->|"POST /api/ranking/submit"| Proxy
  Syncers -->|"user.updateMetadata()"| Clerk
  CDN -->|"Cache MISS"| Proxy

  Proxy --> StaticPages
  Proxy --> RankingSSR
  Proxy --> APIRoutes

  APIRoutes --> SharedRules
  APIRoutes --> ServerData
  RankingSSR --> ServerData
  RankingSSR -->|"Cached 5m"| Clerk
  APIRoutes -->|"auth()"| Clerk
  APIRoutes --> AfterWorker

  ServerData -->|"Lua / ZSET / HLL / RL"| Redis
  AfterWorker -->|"SPARQL POST"| Wikidata
  AfterWorker -->|"Write raro:v & raro:set"| Redis
```

## Container Notes

- **Isomorphic boundary**: `lib/rules/*`, `lib/daily.ts`, and `lib/raro/schedule.ts` run identically in both the Browser Container and Serverless Container ([ADR-0003](../decisions/0003-deterministic-date-seeded-daily-challenges.md)).
- **Server-only barrier**: `lib/ranking.ts` and `lib/raro/source.ts` import `"server-only"`, ensuring Redis keys, Lua scripts, and the 385 KB `snapshot.json` never enter client JavaScript bundles ([ADR-0007](../decisions/0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md)).

Related: [Frontend Components](./03-c4-components-frontend.md) · [Backend Components](./04-c4-components-backend.md) · [Deployment Topology](./05-deployment-infrastructure.md)
