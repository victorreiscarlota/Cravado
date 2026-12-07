---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Next.js 16 App Router with Cache Components and Request Proxy

## Context and Problem Statement

Cravado combines heavily interactive client-side perception games (Web Audio, SVG/Canvas pointer input, `localStorage`) with SEO-critical Portuguese landing/game pages, metadata routes (`/robots.txt`, `/sitemap.xml`, `/opengraph-image`, `/ads.txt`), dynamic server-rendered leaderboards (`/ranking`), and serverless API routes (`/api/ranking/*`, `/api/raro/*`, `/api/players`). With Next.js 16's Cache Components model (`cacheComponents: true`), static prerendering rejects unguarded dynamic time/request access during build, while `/ranking` still needs per-request Redis reads and micro-cached Clerk user lookups.

How should we structure rendering, caching, and request interception across pages and APIs on Vercel?

## Decision Drivers

* Fast initial page loads and full SEO crawlability for all 10 game pages, `/`, `/sobre`, `/privacidade`, and `/ranking`.
* Clean separation between static prerendered page shells and per-request dynamic data without leaking build-time dates into HTML.
* Minimal Clerk API quota usage on `/ranking` without serving stale leaderboard scores.
* Support for post-response background work (Wikidata SPARQL refreshes) without slowing down player-facing API responses.
* First-class deployment on Vercel with zero custom server maintenance.

## Considered Options

* **Next.js 16 App Router with `cacheComponents: true`, `partialPrefetching: true`, `proxy.ts`, `"use cache"`, and `after()`**
* **Pure Client-Side SPA (Vite + React Router) + separate API backend**
* **Next.js Pages Router with `getServerSideProps` on every page**

## Decision Outcome

Chosen option: **Next.js 16 App Router with `cacheComponents: true`, `partialPrefetching: true`, `proxy.ts`, `"use cache"`, and `after()`**, because it gives static-speed prerendered shells for all game pages, per-request dynamic streaming for `/ranking`, built-in micro-caching (`"use cache"` + `cacheLife("minutes")`) for Clerk lookups, and non-blocking `after()` tasks for Raro Wikidata refreshes—all in one TypeScript codebase.

```mermaid
flowchart LR
  Req["Incoming HTTP Request"] --> Proxy["proxy.ts\n(clerkMiddleware if AUTH_ENABLED)"]
  Proxy --> Static["Prerendered Shells\n(/, /tom../raro, /perfil, /sobre, /privacidade)"]
  Proxy --> Ranking["/ranking\n(<Suspense> + await connection())"]
  Proxy --> API["app/api/** Route Handlers"]
  Ranking -->|"Fresh per request"| Redis["Upstash Redis (readBoard)"]
  Ranking -->|"\"use cache\" + cacheLife('minutes')"| Clerk["Clerk getUserList"]
  API -->|"Next.js after()"| BG["Background Wikidata Refresh"]
```

### Consequences

* Good, because game pages and marketing/legal pages prerender into fast static HTML with automatic OpenGraph metadata, `sitemap.xml`, and `robots.txt`.
* Good, because `lib/clock.ts` (`useToday()`, `useNowSeconds()` via `useSyncExternalStore`) returns `null` during SSR/prerender, guaranteeing dates are never baked into static HTML at build time.
* Good, because `app/ranking/page.tsx` streams a fallback shell immediately via `<Suspense>`, runs `await connection()` for live Redis ranks, and caches Clerk profile lookups with `"use cache"` + `cacheLife("minutes")`.
* Good, because `app/api/raro/set/route.ts` responds immediately from Redis/CDN and uses `after()` from `next/server` to refresh stale Wikidata sets asynchronously.
* Bad, because Next.js 16 Cache Components introduce breaking conventions relative to older Next.js versions (e.g., `proxy.ts` replacing `middleware.ts`, strict build-time checks against calling `new Date()` in Server Components without `connection()`).

### Confirmation

* `next.config.ts` explicitly enables `cacheComponents: true`, `partialPrefetching: true`, and `turbopack: { root: __dirname }`.
* `proxy.ts` wraps `clerkMiddleware()` conditionally behind `AUTH_ENABLED`.
* `pnpm build` (run in CI `e2e` job) fails immediately if any prerendered page accesses dynamic request/clock APIs improperly.
* `tests/e2e/pages.spec.ts` verifies HTTP `200` on all 15 routes plus `/robots.txt`, `/sitemap.xml`, `/ads.txt`, and `/icon.svg`.

## Pros and Cons of the Options

### Next.js 16 App Router with Cache Components & `proxy.ts`

* Good, because isomorphic modules (`lib/rules/*`, `lib/daily.ts`) are shared directly between Client Components and Server Route Handlers with strict `"server-only"` guards for privileged modules.
* Good, because `after()` eliminates the need for external cron infrastructure to refresh Wikidata sets.
* Good, because `next typegen` provides typed `PageProps<"/ranking">` route params checked by `tsc --noEmit`.
* Bad, because upgrades require reading `node_modules/next/dist/docs/` to track evolving Cache Components APIs.

### Pure Client-Side SPA (Vite + React Router) + separate API backend

* Good, because client builds are simple and completely decoupled from SSR constraints.
* Bad, because SEO, dynamic OpenGraph images, `/ads.txt`, and SSR `/ranking` streaming require extra infrastructure or prerender tooling, and sharing code across two deployables increases maintenance overhead.

### Next.js Pages Router with `getServerSideProps`

* Good, because the mental model is older and widely known.
* Bad, because SSR on every game page adds unnecessary latency and function invocations, and lacks React Server Components, `"use cache"`, and `partialPrefetching`.

## More Information

* [`next.config.ts`](../../next.config.ts)
* [`proxy.ts`](../../proxy.ts)
* [`app/layout.tsx`](../../app/layout.tsx)
* [`app/ranking/page.tsx`](../../app/ranking/page.tsx)
* [`lib/clock.ts`](../../lib/clock.ts)
* Related: [ADR-0007](./0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md), [ADR-0009](./0009-progressive-enhancement-and-zero-secrets-ci.md)
