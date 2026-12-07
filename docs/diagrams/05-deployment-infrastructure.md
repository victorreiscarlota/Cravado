# Deployment & Infrastructure Topology Diagram

Illustrates Cravado's runtime environments (Production, Preview, CI, Local Dev), DNS/CDN edge caching, serverless compute, and external SaaS services.

```mermaid
flowchart TD
  Users["Global / Brazilian Players\n(HTTPS)"]
  DNS["Custom Domain DNS\n(ocravado.com.br)"]

  subgraph ProdEnv["Production Environment (Vercel — master branch)"]
    ProdCDN["Vercel Edge Network & CDN\n- Static assets & prerendered shells\n- /api/raro/set (s-maxage=86400)\n- /api/players (s-maxage=60, SWR 300)"]
    ProdFn["Vercel Serverless Functions (Next.js 16)\n- proxy.ts (clerkMiddleware)\n- /ranking SSR + 'use cache' (minutes)\n- /api/* Route Handlers\n- In-memory Map cache (days, versions)\n- Next.js after() background worker (45s budget)"]
  end

  subgraph PrevEnv["Preview Environments (Vercel — develop & PR branches)"]
    PrevEdge["Private *.vercel.app Preview\n- NEXT_PUBLIC_VERCEL_ENV=preview\n- Simulated player counter curve\n- AdSense disabled by default"]
  end

  subgraph CIEnv["GitHub Actions CI (ubuntu-latest, Zero Secrets)"]
    CIServer["next start -p 3100\n- AUTH_ENABLED=false\n- redis()=null (bundled Raro snapshot)\n- Playwright Chrome (phone + desktop)"]
  end

  subgraph LocalEnv["Developer Machine"]
    LocalDev["pnpm dev (Turbopack, localhost:3000)\n- Works with zero .env.local\n- Optional .env.local for test:redis & raro-misses.mjs"]
  end

  subgraph SaaS["Managed External Services"]
    Upstash["Upstash Redis (REST / HTTPS)\nRankings, Raro Pins/Versions,\nHits/Misses, HLL, Rate Limits"]
    ClerkProd["Clerk\nAuth, Profiles, unsafeMetadata"]
    Wikidata["Wikidata SPARQL\nquery.wikidata.org/sparql"]
    AdSense["Google AdSense\n(ocravado.com.br only)"]
    VAnalytics["Vercel Analytics"]
  end

  Users --> DNS --> ProdCDN --> ProdFn
  ProdFn --> Upstash
  ProdFn --> ClerkProd
  ProdFn -->|"after() refresh"| Wikidata
  Users -.-> AdSense
  Users -.-> VAnalytics

  PrevEdge -.->|"Optional preview env vars"| ClerkProd
  PrevEdge -.->|"Optional preview KV"| Upstash
  LocalDev -.->|"Optional scripts/raro-snapshot.mjs"| Wikidata
  LocalDev -.->|"Optional pnpm test:redis / raro-misses.mjs"| Upstash
```

## Environment Configuration Matrix

| Variable | Local Dev | CI | Vercel Preview | Production (`master`) |
| --- | --- | --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL` | `localhost:3000` | `localhost:3100` | Auto preview URL | `https://ocravado.com.br` |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` / `CLERK_SECRET_KEY` | Optional | Unset | Preview keys | Live keys |
| `KV_REST_API_URL` / `KV_REST_API_TOKEN` | Optional | Unset | Optional KV | Live Upstash Redis |
| `NEXT_PUBLIC_ADSENSE_CLIENT` + 3 slot IDs | Unset (dashed box) | Unset (off) | Unset (off) | Live AdSense publisher/slots |
| `NEXT_PUBLIC_VERCEL_ENV` | `undefined` (`development`) | `undefined` | `preview` | `production` |

Related: [CI/CD & Release Pipeline](./12-cicd-release-pipeline.md) · [ADR-0009](../decisions/0009-progressive-enhancement-and-zero-secrets-ci.md)
