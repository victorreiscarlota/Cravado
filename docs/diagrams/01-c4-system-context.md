# C4 Level 1 — System Context Diagram

Shows **Cravado** (`ocravado.com.br`) as a single system surrounded by its human actors and external third-party platforms.

```mermaid
flowchart TD
  Guest["Guest Player\n(Browser, no account required)"]
  SignedIn["Signed-In Player\n(Clerk account + cross-device stats & ranking)"]
  Maintainer["Maintainer / Developer\n(GitHub, Vercel, CLI scripts)"]
  Crawler["Search & Ad Crawlers\n(Googlebot, AdSense, Social previews)"]

  Cravado["Cravado Platform\n(ocravado.com.br)\nDaily perception mini-games in pt-BR\nNext.js 16 + React 19 on Vercel"]

  Clerk["Clerk\n(Authentication, User Profiles,\nunsafeMetadata Cloud Sync)"]
  Upstash["Upstash Redis\n(Rankings, Raro Cache/Pins,\nHyperLogLog, Rate Limiting)"]
  Wikidata["Wikidata Query Service\n(query.wikidata.org/sparql)\nOpen-ended Raro answers"]
  AdSense["Google AdSense\n(Responsive Display Ads)"]
  Analytics["Vercel Analytics\n(Cookieless Web Traffic)"]

  Guest -->|"Plays all 10 games, stores progress locally"| Cravado
  SignedIn -->|"Plays games, syncs profile/stats, competes on /ranking"| Cravado
  Maintainer -->|"Deploys PRs, refreshes Raro snapshot, triages misses"| Cravado
  Crawler -->|"Reads /robots.txt, /sitemap.xml, /ads.txt, OG metadata"| Cravado

  SignedIn -.->|"Sign-in modal & profile avatar/name"| Clerk
  Guest -.->|"Loads display ads (production only)"| AdSense
  SignedIn -.->|"Loads display ads (production only)"| AdSense
  Guest -.->|"Sends page view beacons"| Analytics
  SignedIn -.->|"Sends page view beacons"| Analytics

  Cravado -->|"Verifies auth(), batch-fetches opted-in profiles"| Clerk
  Cravado -->|"Executes Lua scripts, sorted sets, HLL, rate limits"| Upstash
  Cravado -->|"Fetches SPARQL datasets asynchronously via after()"| Wikidata
  Maintainer -.->|"Runs raro-snapshot.mjs"| Wikidata
  Maintainer -.->|"Runs raro-misses.mjs & test:redis"| Upstash
```

## Key Context Boundaries

- **Zero-account core**: Guests get all 10 daily and practice games without touching Clerk.
- **Zero-secrets fallback**: Without Clerk, Upstash Redis, or AdSense env vars (local dev, CI, previews), Cravado runs completely self-contained using `localStorage` and the bundled Raro snapshot ([ADR-0009](../decisions/0009-progressive-enhancement-and-zero-secrets-ci.md)).
- **Privacy boundary**: Raw answers are only sent to the server for deterministic re-scoring (never stored); IP addresses are hashed with SHA-256 in ephemeral 1-minute rate-limit windows ([ADR-0006](../decisions/0006-anonymous-by-default-ranking-with-opt-in-identity.md), [ADR-0011](../decisions/0011-privacy-preserving-analytics-and-adsense-placement.md)).

Related: [C4 Containers](./02-c4-containers.md) · [Architecture Overview](../architecture.md)
