---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Client-First `localStorage` Persistence with Optional Clerk Metadata Cloud Sync

## Context and Problem Statement

Daily game players expect instant play with zero sign-up wall, immediate persistence of in-progress rounds (so reloading mid-game cannot re-roll a bad round), streaks, achievements, and personal bests—while returning players who sign in across phone and desktop expect their stats and profile customization to follow them.

How should player progress, streaks, and profile customization be persisted without forcing authentication or introducing a dedicated user-stats database?

## Decision Drivers

* Zero-friction guest play: players must play all 10 games immediately without creating an account.
* Anti-reload integrity: daily round scores and raw answers must persist after *every* round, not just at the end of a 5-round run.
* Cross-device continuity for signed-in players without managing a custom PostgreSQL user/stats database.
* Stay well within Clerk's `unsafeMetadata` size ceiling (~8 KB) even after years of daily play.
* Full LGPD transparency and one-click account deletion.

## Considered Options

* **Client-first `localStorage` (`cravado:v2`) + optional compact sync into Clerk `unsafeMetadata` (`cravado` v1 & `perfil`)**
* **Mandatory account login backed by a relational database (PostgreSQL / Prisma / Drizzle)**
* **Store full round-by-round history in Upstash Redis per user**

## Decision Outcome

Chosen option: **Client-first `localStorage` (`cravado:v2`) + optional compact sync into Clerk `unsafeMetadata`**, because it delivers instant guest play, zero extra database infrastructure, bounded metadata size (~1–2 KB), and seamless cross-device stat merging via pure CRDT-like merge functions (`lib/cloud.ts`).

### Consequences

* Good, because `lib/storage.ts` (`useStore()` built on `useSyncExternalStore` + `storage` events) works offline, syncs across browser tabs, and persists round-by-round progress immediately (`saveDailyRounds`).
* Good, because `lib/cloud.ts` compresses cloud state (`CloudStats v1`) to per-combo all-time aggregates (`n`, `sum`, `best`, `last` day index to prevent double-counting) plus a rolling 60-day compact `"day:tenths,..."` history, keeping Clerk metadata tiny forever.
* Good, because `components/Account.tsx` (`ClerkCloudSync`) debounces merges (`800ms`) and only calls `user.updateMetadata()` when `sameStats()` detects real divergence.
* Good, because deleting the Clerk account automatically deletes the synced summary and profile metadata (`unsafeMetadata.perfil`).
* Bad, because `unsafeMetadata` is client-writable (so it is strictly for personal stats/profile display—never trusted for the global `/ranking`, which uses server-verified Redis records per ADR-0005).
* Bad, because round-by-round history older than 60 days stays only on the device where it was played (while all-time totals, bests, streaks, and achievements remain synced).

### Confirmation

* `tests/unit/storage.test.ts` verifies `localStorage` persistence, daily completion, practice tracking, and streak computation (jsdom environment).
* `tests/unit/cloud.test.ts` verifies `readCloud`, `mergeStats` idempotency/monotonicity, 60-day rolling compaction, `sameStats`, and `profileView` (16 unit tests).
* `app/privacidade/page.tsx` explicitly documents `localStorage` and Clerk metadata retention and deletion.

## Pros and Cons of the Options

### Client-first `localStorage` + optional Clerk `unsafeMetadata` sync

* Good, because zero sign-up friction and zero extra database to provision, migrate, or pay for.
* Good, because `mergeStats()` cleanly reconciles offline/guest play made prior to signing in with existing cloud totals.
* Bad, because `unsafeMetadata` cannot be treated as authoritative for competitive leaderboards (handled separately by ADR-0005).

### Mandatory login + relational database

* Good, because full unlimited round-by-round history could be queried across devices.
* Bad, because a login wall destroys casual daily-game conversion and adds database hosting, migrations, backups, and PII governance overhead.

### Store full user history in Upstash Redis

* Good, because Redis is already in the stack for rankings.
* Bad, because Redis is optimized for hot leaderboards/caches rather than durable long-term per-user archival storage, and coupling guest/profile storage to Redis breaks zero-secrets local dev and adds data-deletion complexity when a Clerk user deletes their account.

## More Information

* [`lib/storage.ts`](../../lib/storage.ts)
* [`lib/cloud.ts`](../../lib/cloud.ts)
* [`lib/profile.ts`](../../lib/profile.ts)
* [`lib/achievements.ts`](../../lib/achievements.ts)
* [`components/Account.tsx`](../../components/Account.tsx)
* [`components/Profile.tsx`](../../components/Profile.tsx)
* Related: [ADR-0005](./0005-server-verified-ranking-with-upstash-redis-lua.md), [ADR-0009](./0009-progressive-enhancement-and-zero-secrets-ci.md)
