# C4 Level 3 — Backend & Server-Only Component Diagram

Maps Next.js 16 Route Handlers, dynamic Server Components, shared pure rules, and `"server-only"` data modules.

```mermaid
flowchart TD
  Proxy["proxy.ts\n(clerkMiddleware if AUTH_ENABLED)"]

  subgraph Routes["App Router Server Entrypoints"]
    RankingPage["app/ranking/page.tsx\n(Suspense + connection() +\n'use cache' lookupPlayers)"]
    SubmitAPI["POST /api/ranking/submit\n(Clerk auth + RL 30/1m +\n1h grace window)"]
    MeAPI["GET / POST /api/ranking/me\n(Clerk auth + rk:optin toggle)"]
    RaroSetAPI["GET /api/raro/set\n(d=today|yesterday, CDN 24h,\nNext.js after() hook)"]
    RaroHitAPI["POST /api/raro/hit\n(IP-hash RL 40/1m +\nverify id in daySet)"]
    RaroMissAPI["POST /api/raro/miss\n(IP-hash RL 40/1m +\nreject known answers)"]
    PlayersAPI["GET / POST /api/players\n(GET CDN 60s; POST IP-hash RL 10/1m)"]
    AdsTxt["GET /ads.txt\n(derived from ADS.client)"]
  end

  subgraph Domain["Shared Pure Domain Layer"]
    RulesIdx["lib/rules/index.ts\n(makeDailyTargets, scoreDaily)"]
    GameRules["lib/rules/{tom..raro}.ts\n(parse, makeTarget, score)"]
    Daily["lib/daily.ts\n(dateKey, hash32, mulberry32)"]
    Schedule["lib/raro/schedule.ts\n(questionsFor, SCHEDULE_FROM)"]
    Rarity["lib/raro/rarity.ts\n(cleanEntries, dayRows blend)"]
    Sender["lib/sender.ts\n(SHA-256 IP hash)"]
  end

  subgraph ServerOnly["Server-Only Persistence Layer ('server-only')"]
    RankingLib["lib/ranking.ts\n(redis(), Lua RECORD, readBoard,\nanonName, isOptedIn, setOptIn)"]
    RaroSource["lib/raro/source.ts\n(daySet, currentVersion, loadVersion,\nearlierHits, countHit, freshen, refresh)"]
    WikidataLib["lib/raro/wikidata.ts\n(WIKIDATA SPARQL queries, parseRows)"]
    Bundled["lib/raro/bundled.ts + snapshot.json\n(curated lists + 385KB fallback)"]
    MissesLib["lib/raro/misses.ts\n(missKey, missText, MISS_KEEP=1000)"]
  end

  subgraph External["External Services"]
    Redis["Upstash Redis"]
    Clerk["Clerk API"]
    WD["Wikidata SPARQL"]
  end

  Proxy --> RankingPage & SubmitAPI & MeAPI & RaroSetAPI & RaroHitAPI & RaroMissAPI & PlayersAPI & AdsTxt

  RankingPage --> RankingLib & Clerk
  SubmitAPI --> RulesIdx & RaroSource & RankingLib & Clerk
  MeAPI --> RankingLib & Clerk
  RaroSetAPI --> RaroSource & Daily
  RaroHitAPI --> RaroSource & Sender & RankingLib
  RaroMissAPI --> RaroSource & GameRules & MissesLib & Sender & RankingLib
  PlayersAPI --> RankingLib & Sender & Daily

  RulesIdx --> GameRules & Daily
  GameRules --> Schedule
  RaroSource --> RankingLib & Rarity & Schedule & WikidataLib & Bundled

  RankingLib --> Redis
  RaroSource --> Redis
  WikidataLib --> WD
```

## Key Server Invariants

- **Strict `"server-only"` isolation**: `lib/ranking.ts` and `lib/raro/source.ts` cannot be imported by Client Components (enforced at build time by Next.js, aliased to an empty module only in Vitest).
- **Double-checked input validation**: Every API route validates payloads before touching Redis—`/api/raro/hit` verifies the answer ID exists in today's `daySet`, `/api/raro/miss` verifies the text does *not* match today's `daySet`, and `/api/ranking/submit` re-parses and re-scores every answer through `lib/rules`.

Related: [Data & ER Storage](./07-data-er-storage.md) · [Raro Pipeline Sequence](./09-sequence-raro-pipeline.md) · [Security Boundaries](./11-security-trust-boundaries.md)
