---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Progressive Enhancement and Zero-Secrets Local/CI Execution

## Context and Problem Statement

Cravado integrates with four external services in production: Clerk (authentication & profile metadata), Upstash Redis (ranking, Raro pinning, HyperLogLog player counts, rate limiting), Wikidata SPARQL (open-ended Raro answer refreshes), and Google AdSense (display ads). Requiring live credentials for all of these in local development or GitHub Actions CI would create friction for contributors, expose secrets in fork pull requests, and cause flaky CI runs whenever an external endpoint hiccups.

How should external integrations behave when environment variables are absent so the entire app builds, runs, and passes unit and Playwright E2E tests with zero secrets?

## Decision Drivers

* `pnpm install && pnpm dev` and `pnpm build` must succeed immediately on a fresh clone with no `.env.local`.
* GitHub Actions CI (`ci.yml`) must run lint, typecheck, coverage-gated unit tests, production build, and full Playwright browser tests with zero repository secrets and zero live Wikidata network calls.
* Secrets in `.env.local` must never be printed, logged, or committed.
* Missing optional services must degrade gracefully in UI and API responses rather than throwing unhandled exceptions.

## Considered Options

* **Explicit capability flags and graceful fallbacks (`AUTH_ENABLED`, `redis() => null`, bundled Raro snapshot, disabled AdSense)**
* **Require `.env.local` and GitHub Actions secrets pointing to staging Clerk/Redis instances**
* **Docker Compose local stack (Redis + mock OIDC + mock Wikidata) required for dev and CI**

## Decision Outcome

Chosen option: **Explicit capability flags and graceful fallbacks**, because every layer checks its own capability cleanly (`AUTH_ENABLED`, `redis()`, `ADS.client`) and falls back to self-contained behavior, giving instant local setup and 100% deterministic CI.

### Consequences

* Good, because `lib/auth.ts` (`AUTH_ENABLED = Boolean(process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY)`) switches `<ClerkProvider>`, `proxy.ts` (`clerkMiddleware`), header sign-in buttons, `CloudSync`, and `RankingSync` on/off cleanly.
* Good, because `lib/ranking.ts` (`redis()`) returns `null` when `KV_REST_API_URL` or `KV_REST_API_TOKEN` is unset: ranking APIs return `503`, `/ranking` renders an informative state, `/api/players` returns `{ today: 0 }`, and `lib/raro/source.ts` falls back to `bundledData(question)` (`lib/raro/snapshot.json` + curated lists) without calling Wikidata.
* Good, because `components/AdSlot.tsx` loads zero AdSense scripts until `NEXT_PUBLIC_ADSENSE_CLIENT` is configured (rendering dashed dev placeholders only in `NODE_ENV === "development"`).
* Good, because real Redis integration tests (`tests/integration/ranking.redis.test.ts`) opt in explicitly (`pnpm test:redis` or `RUN_REDIS_TESTS=1`) while unit tests use `FakeRedis` (`tests/support/fakeRedis.ts`).
* Bad, because CI cannot exercise real Clerk auth flows or live Upstash Lua execution automatically (mitigated by `tests/integration/ranking.redis.test.ts` and post-deploy production checks).

### Confirmation

* `.github/workflows/ci.yml` executes `check` and `e2e` with **no** `secrets.*` referenced anywhere in the test jobs.
* `tests/e2e/ranking.spec.ts` checks `/api/ranking/me` and skips gracefully when `503` (unconfigured environment) while running in full against deployments with Clerk + Redis.
* `tests/unit/raro-source.test.ts` verifies bundled fallback when `redis()` is `null`.
* `CLAUDE.md` enforces: never print values from `.env.local`.

## Pros and Cons of the Options

### Explicit capability flags and graceful fallbacks

* Good, because zero onboarding setup and zero flaky external dependencies in CI.
* Good, because Vercel preview deployments work whether or not KV/Clerk/AdSense env vars are attached.
* Bad, because code must explicitly guard `if (!AUTH_ENABLED || !db)` at integration boundaries.

### Require staging secrets in `.env.local` and GitHub Actions

* Good, because CI tests real third-party services directly.
* Bad, because third-party outages break CI, forks cannot run tests, and secret management overhead increases.

### Docker Compose local stack

* Good, because Redis runs locally without cloud keys.
* Bad, because Upstash uses HTTP/REST (`@upstash/redis`), Clerk has no local Docker image, and requiring Docker slows down lightweight frontend/game iteration.

## More Information

* [`lib/auth.ts`](../../lib/auth.ts)
* [`proxy.ts`](../../proxy.ts)
* [`lib/ranking.ts`](../../lib/ranking.ts)
* [`lib/raro/source.ts`](../../lib/raro/source.ts)
* [`components/AdSlot.tsx`](../../components/AdSlot.tsx)
* [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml)
* Related: [ADR-0007](./0007-raro-cycle-schedule-wikidata-pinning-and-blended-rarity.md), [ADR-0012](./0012-two-branch-release-gate-and-testing-pyramid.md)
