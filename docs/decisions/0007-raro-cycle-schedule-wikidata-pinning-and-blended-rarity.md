---
status: accepted
date: 2026-12-07
decision-makers: Victor Reis Carlota
---

# Raro Non-Repeating Schedule, Wikidata Daily Pinning, and Blended Rarity

## Context and Problem Statement

Unlike the nine perceptual games (whose targets are pure numbers/geometry), **Raro** asks open-ended cultural and encyclopedic questions in Portuguese (e.g., Brazilian football clubs, moons, dinosaurs, operas, rivers, elements) and rewards rarer valid answers with `1.0` to `10.0` points. Early versions drew questions randomly from 5 static shelves (causing repeats across adjacent days and between Fácil and Difícil) and relied entirely on small hand-maintained arrays (missing valid real-world answers and relying on static manual rankings).

How should Raro scale to ~100 questions without day-to-day repeats, keep answer sets comprehensive and fresh via Wikidata, guarantee identical scoring for every player and the ranking server throughout a day, and evolve rarity based on what players actually answer?

## Decision Drivers

* **No repeats**: A question must not appear in both Fácil and Difícil on the same day, must not repeat before all other open questions have had a turn, and two prompts from the same `family` (e.g., two `"Um país de …"` prompts) must not share a day.
* **Comprehensive real-world answers without bloating the client bundle**: Large open sets (thousands of entries + aliases) must stay out of browser JavaScript bundles and never require Wikidata to be reachable during local dev or CI tests.
* **Intra-day scoring stability**: Every player on day $D$ and the ranking server verifying day $D$ must score against the *exact same* answer set and point values, even if a Wikidata refresh completes mid-day or new player hits arrive.
* **Fair, adaptive rarity**: New questions need sensible initial rarity scores immediately, gradually blending in actual player answer frequencies over time.
* **Non-spoiling autocomplete**: Suggestions must help with spelling without revealing which answers are rarer.
* **Backward compatibility**: Days before `2026-12-07` must continue scoring identically under legacy shelves and lists.

## Considered Options

* **Deterministic cyclic schedule (`lib/raro/schedule.ts`) + hybrid curated lists / Wikidata SPARQL + Redis daily pinning with `after()` refresh (`lib/raro/source.ts`) + log-fame / prior-day-hits rarity blend (`lib/raro/rarity.ts`)**
* **100% hand-curated static TypeScript lists bundled in client JS**
* **Live Wikidata SPARQL queries per user request with no pinning**

## Decision Outcome

Chosen option: **Deterministic cyclic schedule + hybrid curated/Wikidata sources + Redis daily pinning with `after()` refresh + blended rarity**, because it eliminates repeats deterministically, keeps the 385 KB fallback snapshot strictly server-side, insulates players from Wikidata latency/outages, guarantees identical day-long scoring, and lets rarity adapt organically from real gameplay.

```mermaid
flowchart TD
  Date["Brasília Date >= 2026-12-07"] --> Sched["questionsFor(day)\n10 distinct qs (5 facil, 5 dificil)\ncycle fairness + rest + family exclusion"]
  Sched --> API["GET /api/raro/set?d=day&c=q\n(CDN s-maxage=86400)"]
  API --> Pin{"raro:pin:{day}:{q}\nexists in Redis?"}
  Pin -->|Yes| Load["Load pinned version raro:set:{q}:{v}\nCompute dayRows(version, pin.hits)"]
  Pin -->|No| Create["Read currentVersion raro:v:{q}\nSnapshot earlierHits (all - today)\nSET raro:pin NX (3d TTL)"]
  Create --> Defer["Next.js after() -> freshen()\n1. Lock raro:lock:{q} & refresh stale Wikidata (>7d)\n2. Warm tomorrow's stale Wikidata qs (raro:warm:{day})"]
  Create --> Load
  Load --> Resp["Return RaroSetData\n(entries sorted common->rare, tenths 10..100)"]
```

### Consequences

* Good, because `lib/raro/schedule.ts` is client-safe and deterministic: browsers and server compute the same 10 questions/day with zero DB calls.
* Good, because `lib/raro/source.ts` (`server-only`) keeps `lib/raro/snapshot.json` (~385 KB) completely out of client JS bundles; clients only fetch the compact `RaroSetData` JSON for the 5 rounds they play (prefetched when starting a run).
* Good, because `SET ... NX` pinning guarantees concurrent first requests converge on a single `{ v, hits }` pin for the entire day, and `s-maxage=86400` serves subsequent players straight from Vercel's CDN.
* Good, because Wikidata refreshes happen asynchronously in `after()` (45s budget) for already-fetched stale versions (>7 days old), while a never-fetched cold question attempts a bounded live fetch (`COLD_FETCH_MS = 12s`, coordinating concurrent arrivals via `raro:lock:{q}`) *before* pinning so no day gets stuck on the truncated 150-entry fallback snapshot. Outages (`< 15` answers or `< 50%` of previous size) fall back cleanly to existing Redis versions or `snapshot.json` with an hourly retry backoff (`RETRY_MS`), plus next-day warm-up so tomorrow's first player immediately pins fresh Wikidata answers.
* Good, because `dayRows()` blends log-scaled fame (`prior`) with earlier-day player hits (`w = H / (H + 300)`)—subtracting same-day hits so points never drift mid-day.
* Good, because `suggest()` ranks matches by prefix/word/substring/typo and alphabetical/length order—never by rarity.
* Good, because unrecognized player inputs are logged anonymously to `raro:miss:{q}` (`POST /api/raro/miss`) for curation via `scripts/raro-misses.mjs`.
* Bad, because `CATEGORIES` IDs are part of the schedule's historical state: questions must **never** be deleted or renamed (retire with `until`, add with `since`).

### Confirmation

* `tests/unit/raro.test.ts` (207 tests) verifies schedule non-repetition, cycle fairness, family exclusion, legacy boundary (`SCHEDULE_FROM`), normalization, whole-word matching, typo tolerance, non-spoiling suggestions, and rarity blending.
* `tests/unit/raro-source.test.ts` (12 tests) verifies pinning, `NX` race handling, stale weekly refresh via `defer`, outage rejection (`MIN_ANSWERS` / half-size guard), lock contention, and `earlierHits` day-subtraction.
* `tests/unit/api-raro.test.ts` (15 tests) & `tests/unit/api-raro-miss.test.ts` (6 tests) verify `/api/raro/set`, `/api/raro/hit`, and `/api/raro/miss` validation, caching headers, and rate limits.
* `node scripts/raro-snapshot.mjs --check` validates all SPARQL queries against live Wikidata on demand.

## Pros and Cons of the Options

### Deterministic schedule + hybrid Wikidata/list + Redis pinning + blended rarity

* Good, because closed sets (countries, Bible books, bones, colors, dishes) stay crisp curated lists while open sets (dinosaurs, operas, moons, clubs, films) stay rich and up to date via Wikidata.
* Good, because zero player-facing latency from Wikidata; even a total Wikidata outage degrades seamlessly to existing Redis versions or `snapshot.json`.
* Good, because local dev and CI run 100% offline with bundled fallback data.
* Bad, because it introduces several coordinated Redis keys (`raro:v:*`, `raro:set:*`, `raro:pin:*`, `raro:hit:*`, `raro:lock:*`, `raro:warm:*`, `raro:miss:*`).

### 100% hand-curated static TypeScript lists bundled in client JS

* Good, because zero server API or Redis complexity.
* Bad, because shipping 100+ encyclopedic categories to the browser explodes JS bundle size, constantly misses valid answers, and cannot adapt rarity to real player behavior.

### Live Wikidata SPARQL queries per request without pinning

* Good, because answers are always current.
* Bad, because Wikidata SPARQL takes 0.5–10+ seconds and rate-limits aggressive clients, and mid-day edits would cause player vs. ranking-server score mismatches.

## More Information

* [`lib/raro/questions.ts`](../../lib/raro/questions.ts)
* [`lib/raro/schedule.ts`](../../lib/raro/schedule.ts)
* [`lib/raro/wikidata.ts`](../../lib/raro/wikidata.ts)
* [`lib/raro/source.ts`](../../lib/raro/source.ts)
* [`lib/raro/rarity.ts`](../../lib/raro/rarity.ts)
* [`lib/rules/raro.ts`](../../lib/rules/raro.ts)
* [`app/api/raro/set/route.ts`](../../app/api/raro/set/route.ts), [`hit/route.ts`](../../app/api/raro/hit/route.ts), [`miss/route.ts`](../../app/api/raro/miss/route.ts)
* [`scripts/raro-snapshot.mjs`](../../scripts/raro-snapshot.mjs), [`scripts/raro-misses.mjs`](../../scripts/raro-misses.mjs)
* Related: [ADR-0002](./0002-nextjs-app-router-and-cache-components.md), [ADR-0003](./0003-deterministic-date-seeded-daily-challenges.md)
